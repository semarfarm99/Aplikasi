// SEMARfarm Push Worker — secured revision
// Required secret: FIREBASE_SERVICE_ACCOUNT_JSON (service account JSON).
const PROJECT = "semarapp99";
const OWNER_UID = "GhqnPDV3irNvLraaUfY303zDZSi2";
const FARM = "semarfarm-main";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", ...CORS }
});
const b64u = value => Uint8Array.from(
  atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")),
  c => c.charCodeAt(0)
);
const b64uStr = value => new TextDecoder().decode(b64u(value));
const enc = value => btoa(typeof value === "string" ? value : JSON.stringify(value))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

async function verifyIdToken(header) {
  const match = /^Bearer (.+)$/.exec(header || "");
  if (!match) throw new Error("Tidak ada token login");
  const parts = match[1].split(".");
  if (parts.length !== 3) throw new Error("Token tidak valid");
  const [encodedHeader, encodedPayload, signature] = parts;
  const head = JSON.parse(b64uStr(encodedHeader));
  const payload = JSON.parse(b64uStr(encodedPayload));
  if (head.alg !== "RS256" || typeof head.kid !== "string") throw new Error("Algoritma token tidak valid");

  const response = await fetch("https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com", {
    cf: { cacheTtl: 3600, cacheEverything: true }
  });
  if (!response.ok) throw new Error("Tidak dapat memeriksa kunci login");
  const jwks = await response.json();
  const jwk = jwks.keys?.find(key => key.kid === head.kid);
  if (!jwk) throw new Error("Kunci token tidak dikenal");
  const key = await crypto.subtle.importKey("jwk", jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(signature),
    new TextEncoder().encode(encodedHeader + "." + encodedPayload));
  const now = Math.floor(Date.now() / 1000);
  if (!valid || payload.aud !== PROJECT ||
      payload.iss !== "https://securetoken.google.com/" + PROJECT ||
      !Number.isFinite(payload.exp) || payload.exp <= now ||
      !Number.isFinite(payload.iat) || payload.iat > now + 60 ||
      typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Token ditolak");
  }
  return payload.sub;
}

let serviceTokenCache = { token: "", expiresAt: 0 };
async function serviceToken(env) {
  if (serviceTokenCache.expiresAt > Date.now() + 60000) return serviceTokenCache.token;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error("Secret service account belum dikonfigurasi");
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!account.client_email || !account.private_key) throw new Error("Secret service account tidak valid");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = enc({ alg: "RS256", typ: "JWT" }) + "." + enc({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  });
  const pem = account.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8",
    Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",
    key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + btoa(String.fromCharCode(...signature))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + assertion
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Gagal memperoleh token service account");
  serviceTokenCache = { token: result.access_token, expiresAt: Date.now() + (result.expires_in || 3600) * 1000 };
  return serviceTokenCache.token;
}

const documentsUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const farmUrl = documentsUrl + "/farms/" + FARM;
async function firestoreGet(url, accessToken) {
  const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken } });
  if (response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error("Firestore gagal membaca data");
  return data;
}
async function requireActiveMember(uid, accessToken) {
  if (uid === OWNER_UID) return { role: "owner", status: "active", assignedBlock: null };
  const doc = await firestoreGet(farmUrl + "/members/" + encodeURIComponent(uid), accessToken);
  if (!doc) return null;
  const fields = doc.fields || {};
  const status = fields.status?.stringValue || "";
  const role = fields.role?.stringValue || "";
  const assignedBlock = fields.assignedBlock?.stringValue || "";
  if (status !== "active" || !["operator", "viewer"].includes(role) || !/^[A-Z]$/.test(assignedBlock)) return null;
  return { role, status, assignedBlock };
}
async function listTokens(accessToken) {
  const items = [];
  let pageToken = "";
  for (let page = 0; page < 10; page++) {
    const url = new URL(farmUrl + "/pushTokens");
    url.searchParams.set("pageSize", "300");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken } });
    const data = await response.json();
    if (!response.ok) throw new Error("Firestore gagal membaca token perangkat");
    for (const doc of data.documents || []) {
      const fields = doc.fields || {};
      const token = fields.token?.stringValue;
      const uid = fields.uid?.stringValue;
      if (token && uid) items.push({ id: doc.name.split("/").pop(), token, uid });
    }
    pageToken = data.nextPageToken || "";
    if (!pageToken) return items;
  }
  if (pageToken) throw new Error("Jumlah token perangkat melewati batas aman pemrosesan");
  return items;
}
async function deleteToken(accessToken, id) {
  const url = farmUrl + "/pushTokens/" + encodeURIComponent(id);
  await fetch(url, { method: "DELETE", headers: { Authorization: "Bearer " + accessToken } });
}
async function deliver(env, predicate, message) {
  const accessToken = await serviceToken(env);
  const all = await listTokens(accessToken);
  const targets = all.filter(predicate);
  let sent = 0, removed = 0, failed = 0;
  const outcomes = await Promise.all(targets.map(async device => {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ message: {
        token: device.token, data: message,
        webpush: { headers: { Urgency: "high", TTL: "86400" } }
      } })
    });
    let payload = {};
    try { payload = await response.json(); } catch (_) {}
    if (response.ok) return "sent";
    const fcmError = payload.error || {};
    const details = Array.isArray(fcmError.details) ? fcmError.details : [];
    const unregistered = details.some(item => item.errorCode === "UNREGISTERED");
    if (unregistered) {
      await deleteToken(accessToken, device.id);
      return "removed";
    }
    return "failed";
  }));
  for (const outcome of outcomes) {
    if (outcome === "sent") sent++;
    else if (outcome === "removed") removed++;
    else failed++;
  }
  return { sent, removed, failed, targets: targets.length };
}
const clip = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validObject = value => value && typeof value === "object" && !Array.isArray(value);
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "POST") return json({ ok: true, service: "semarfarm-push" });
    const origin = request.headers.get("Origin");
    if (origin && !/^https:\/\/(semarfarm\.vercel\.app|[a-z0-9-]+-semarfarm[^.]*\.vercel\.app|[a-z0-9-]+\.vercel\.app)$/i.test(origin)) {
      return json({ error: "Origin tidak diizinkan" }, 403);
    }
    let uid;
    try { uid = await verifyIdToken(request.headers.get("Authorization")); }
    catch (error) { return json({ error: error.message }, 401); }

    try {
      const url = new URL(request.url);
      if (!["/notify-log", "/notify-chat", "/remind"].includes(url.pathname)) {
        return json({ error: "Tidak ditemukan" }, 404);
      }
      const accessToken = await serviceToken(env);
      const member = await requireActiveMember(uid, accessToken);
      if (!member) return json({ error: "Akun belum disetujui atau tidak aktif" }, 403);

      const raw = await request.text();
      if (raw.length > 4096) return json({ error: "Payload terlalu besar" }, 413);
      let body;
      try { body = JSON.parse(raw); } catch (_) { return json({ error: "JSON tidak valid" }, 400); }
      if (!validObject(body)) return json({ error: "Payload tidak valid" }, 400);

      if (url.pathname === "/notify-log") {
        if (!["owner", "operator"].includes(member.role)) return json({ error: "Viewer tidak dapat mengirim notifikasi catatan" }, 403);
        const title = clip(body.title, 80), messageBody = clip(body.body, 200);
        if (!title || !messageBody) return json({ error: "Judul dan isi notifikasi wajib diisi" }, 400);
        return json(await deliver(env, device => device.uid === OWNER_UID && uid !== OWNER_UID, {
          title, body: messageBody, tag: "log-" + Date.now(), url: "/"
        }));
      }
      if (url.pathname === "/notify-chat") {
        if (!clip(body.title, 40) || !clip(body.body, 200)) return json({ error: "Nama dan isi chat wajib diisi" }, 400);
        return json(await deliver(env, device => device.uid !== uid, {
          title: clip(body.title, 40), body: clip(body.body, 200),
          tag: "chat-" + Date.now(), url: "/"
        }));
      }
      if (url.pathname === "/remind") {
        if (member.role !== "owner" || uid !== OWNER_UID) return json({ error: "Hanya owner" }, 403);
        const messageBody = clip(body.text, 200);
        if (!messageBody) return json({ error: "Pesan kosong" }, 400);
        return json(await deliver(env, device => device.uid !== OWNER_UID, {
          title: "Pengingat dari Owner", body: messageBody,
          tag: "remind-" + Date.now(), url: "/"
        }));
      }
      return json({ error: "Tidak ditemukan" }, 404);
    } catch (error) {
      console.error(JSON.stringify({ message: "push request failed", error: String(error?.message || error) }));
      return json({ error: "Terjadi kesalahan pada layanan notifikasi" }, 500);
    }
  }
};
