// SEMARfarm Push Worker (Cloudflare).
// Snapshot of deployed version 24, captured 2026-12-16.
// Secret binding required: FIREBASE_SERVICE_ACCOUNT_JSON.
// Keep service-account JSON in Cloudflare Worker Secrets; never commit it here.
//
// SECURITY NOTE:
// This is a source backup, not a security-fixed release. The deployed behavior
// is preserved for audit/recovery. See SECURITY-NOTES.md before redeploying.

const PROJECT = "semarapp99";
const OWNER_UID = "GhqnPDV3irNvLraaUfY303zDZSi2";
const FARM = "semarfarm-main";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

const b64u = (value) =>
  Uint8Array.from(
    atob(
      value
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(value.length / 4) * 4, "="),
    ),
    (char) => char.charCodeAt(0),
  );

const b64uStr = (value) => new TextDecoder().decode(b64u(value));

const enc = (value) =>
  btoa(typeof value === "string" ? value : JSON.stringify(value))
    .replace(/\\+/g, "-")
    .replace(/\\//g, "_")
    .replace(/=+$/g, "");

async function verifyIdToken(authorization) {
  const match = /^Bearer (.+)$/.exec(authorization);
  if (!match) throw new Error("Tidak ada token login");

  const [headerPart, payloadPart, signaturePart] = match[1].split(".");
  if (!signaturePart) throw new Error("Token tidak valid");

  const header = JSON.parse(b64uStr(headerPart));
  const payload = JSON.parse(b64uStr(payloadPart));

  const jwksResponse = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com",
    { cf: { cacheTtl: 3600, cacheEverything: true } },
  );
  const jwks = await jwksResponse.json();
  const jwk = jwks.keys.find((key) => key.kid === header.kid);
  if (!jwk) throw new Error("Kunci token tidak dikenal");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );

  const verified = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    b64u(signaturePart),
    new TextEncoder().encode(headerPart + "." + payloadPart),
  );

  const now = Math.floor(Date.now() / 1000);
  if (
    !verified ||
    payload.aud !== PROJECT ||
    payload.iss !== "https://securetoken.google.com/" + PROJECT ||
    payload.exp < now ||
    !payload.sub
  ) {
    throw new Error("Token ditolak");
  }

  return payload.sub;
}

let serviceAccountTokenCache = { token: "", expiresAt: 0 };

async function getServiceAccountToken(env) {
  if (serviceAccountTokenCache.expiresAt > Date.now() + 60_000) {
    return serviceAccountTokenCache.token;
  }

  const serviceAccount = JSON.parse(
    env.FIREBASE_SERVICE_ACCOUNT_JSON || env.FIREBASE_SA,
  );
  const now = Math.floor(Date.now() / 1000);

  const unsignedJwt =
    enc({ alg: "RS256", typ: "JWT" }) +
    "." +
    enc({
      iss: serviceAccount.client_email,
      scope:
        "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    });

  const pem = serviceAccount.private_key
    .replace(/-----[^-]+-----/g, "")
    .replace(/\\s/g, "");

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (char) => char.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      privateKey,
      new TextEncoder().encode(unsignedJwt),
    ),
  );

  const signedJwt =
    unsignedJwt +
    "." +
    btoa(String.fromCharCode(...signature))
      .replace(/\\+/g, "-")
      .replace(/\\//g, "_")
      .replace(/=+$/g, "");

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:
      "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" +
      signedJwt,
  }).then((response) => response.json());

  if (!tokenResponse.access_token) {
    throw new Error("Gagal token service account");
  }

  serviceAccountTokenCache = {
    token: tokenResponse.access_token,
    expiresAt: Date.now() + (tokenResponse.expires_in || 3600) * 1000,
  };

  return serviceAccountTokenCache.token;
}

const FIRESTORE_PUSH_TOKENS_URL =
  `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/farms/${FARM}/pushTokens`;

async function listTokens(accessToken) {
  const response = await fetch(
    FIRESTORE_PUSH_TOKENS_URL + "?pageSize=300",
    { headers: { Authorization: "Bearer " + accessToken } },
  ).then((result) => result.json());

  return (response.documents || [])
    .map((document) => ({
      id: document.name.split("/").pop(),
      token: document.fields?.token?.stringValue,
      uid: document.fields?.uid?.stringValue,
    }))
    .filter((entry) => entry.token);
}

function clip(value, maxLength) {
  return String(value || "").slice(0, maxLength);
}

async function deliver(env, recipientFilter, message) {
  const accessToken = await getServiceAccountToken(env);
  const allTokens = await listTokens(accessToken);
  const targets = allTokens.filter(recipientFilter);

  let sent = 0;
  let removed = 0;

  await Promise.all(
    targets.map(async (target) => {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + accessToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: target.token,
              data: message,
              webpush: {
                headers: { Urgency: "high", TTL: "86400" },
              },
            },
          }),
        },
      );

      if (response.ok) {
        sent += 1;
      } else if (response.status === 404) {
        removed += 1;
        await fetch(
          FIRESTORE_PUSH_TOKENS_URL + "/" + encodeURIComponent(target.id),
          {
            method: "DELETE",
            headers: { Authorization: "Bearer " + accessToken },
          },
        );
      }
    }),
  );

  return { sent, removed, targets: targets.length };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS });
    }

    if (request.method !== "POST") {
      return json({ ok: true, service: "semarfarm-push" });
    }

    let uid;
    try {
      uid = await verifyIdToken(request.headers.get("Authorization") || "");
    } catch (error) {
      return json({ error: error.message }, 401);
    }

    try {
      const body = await request.json();
      const path = new URL(request.url).pathname;

      if (path === "/notify-log") {
        return json(
          await deliver(
            env,
            (token) => token.uid === OWNER_UID && token.uid !== uid,
            {
              title: clip(body.title, 80),
              body: clip(body.body, 200),
              tag: "log-" + Date.now(),
              url: "/",
            },
          ),
        );
      }

      if (path === "/notify-chat") {
        return json(
          await deliver(env, (token) => token.uid !== uid, {
            title: clip(body.title, 40),
            body: clip(body.body, 200),
            tag: "chat-" + Date.now(),
            url: "/",
          }),
        );
      }

      if (path === "/remind") {
        if (uid !== OWNER_UID) return json({ error: "Hanya owner" }, 403);

        const text = clip(body.text, 200);
        if (!text) return json({ error: "Pesan kosong" }, 400);

        return json(
          await deliver(
            env,
            (token) => token.uid !== OWNER_UID,
            {
              title: "Pengingat dari Owner",
              body: text,
              tag: "remind-" + Date.now(),
              url: "/",
            },
          ),
        );
      }

      return json({ error: "Tidak ditemukan" }, 404);
    } catch (error) {
      return json({ error: String(error.message || error) }, 500);
    }
  },
};
