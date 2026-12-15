# SEMARfarm Push Worker — security audit

Audit date: 2026-12-16  
Worker: `semarfarm-push`  
Production snapshot: version 24 (100% traffic at inspection)  
Candidate source: `backup/semarfarm-push-worker`

## Executive finding

The production Worker is not running the hardened candidate. Production version 24 verifies a Firebase token signature, but does not verify active membership or roles before `/notify-log` and `/notify-chat`. The chat endpoint can target every other registered device token. Do not treat the GitHub candidate as deployed.

## Production findings

1. **Critical — authorization missing:** `/notify-log` and `/notify-chat` accept any valid Firebase ID token. The production source does not check the Firestore member record.
2. **High — broad recipient selection:** `/notify-chat` targets every token except the caller's UID, including tokens that may belong to inactive or unapproved accounts.
3. **High — reminder owner check only:** `/remind` checks the owner UID, but does not first require a current active membership record.
4. **High — unbounded fan-out:** all matching FCM sends are launched concurrently with `Promise.all`.
5. **High — incomplete token retrieval:** production reads only the first 300 Firestore push-token documents.
6. **Medium — weak token validation:** production does not require `kid`/RS256 and has incomplete claim checks; token parsing is not fully defensive.
7. **Medium — weak request validation:** production accepts `req.json()` without checking content type, bounded body size, object shape, or required fields consistently.
8. **Medium — FCM error handling:** production deletes tokens for any HTTP 404, rather than only a confirmed `UNREGISTERED` response.
9. **Medium — permissive CORS:** production allows all origins. CORS is not authentication, but an explicit allowlist would reduce browser-origin exposure.
10. **Not yet implemented — rate limits:** neither production nor the current candidate enforces durable per-UID/per-endpoint quotas.

## Candidate remediation committed to GitHub

The candidate `worker.js` now:
- Verifies Firebase ID token RS256 signature and checks `kid`, `aud`, `iss`, `exp`, `iat`, optional `nbf`, and `sub`.
- Requires the caller to be the owner or an active approved member with an allowed role and assigned block.
- Restricts `/notify-log` to owner/operator and `/remind` to owner.
- Rechecks each recipient's active membership before delivering chat/reminder notifications.
- Validates JSON content type, object shape, required fields, and body size while reading the request stream with a byte cap.
- Paginates Firestore push-token reads (up to 10 pages of 300) and validates token/UID fields.
- Deduplicates device tokens and limits concurrent Firestore/FCM operations to 20.
- Removes a token only when FCM explicitly reports `UNREGISTERED`.
- Returns generic internal errors rather than raw upstream details.

## Deployment and smoke-test status (2026-12-16)\n\n- Hardened candidate deployed to Cloudflare Worker version 25: `e93989c9-01fb-40d2-b3f5-a57a6d2fd790`.\n- Deployment ID: `6a8a0296-04a6-4570-bd23-c7317ec3b330`.\n- Cloudflare reports 100% production traffic on version 25.\n- The `FIREBASE_SERVICE_ACCOUNT_JSON` secret binding is present on version 25; the secret value was not accessed.\n- Production workers.dev GET health smoke test returned HTTP 200 and `ok: true`. The version-specific preview GET health smoke test also returned HTTP 200.\n- Authenticated POST, role-denial, malformed-body, rate-limit, Firestore recipient filtering, and real FCM delivery tests were not run in this environment. No test notification was sent.\n\n## Remaining hardening and verification work

1. Add durable rate limiting / per-UID quotas. The current concurrency cap is not a rate limit.
2. Confirm the production frontend origin and replace wildcard CORS with an exact allowlist if compatible with all intended app environments.
3. Review Firebase service-account IAM grants and Firestore Security Rules. They were not available in this audit.
4. Confirm the owner/member schema and assigned-block semantics against live Firestore data.
5. Test login, owner/operator/viewer permissions, inactive members, multiple devices, pagination, FCM failures, and reminder delivery in a non-production preview.
6. Deploy only after the candidate passes the above checks; keep version 24 available for rollback.

## Cloudflare operational and privacy observations

- The Worker is enabled on workers.dev.
- Observability and invocation logs are enabled with 100% head sampling and persistence; traces are disabled.
- Invocation logs may contain request metadata such as source IP, user agent, path, origin, and status. The source does not intentionally log chat message bodies or authorization headers.
- The Firebase service-account secret binding exists. Its value was not read, copied, or committed.

## Scope limitations

Firestore Security Rules, service-account IAM permissions, actual member records, and live FCM delivery were not verified. No test notification was sent. Production code and settings were not changed by this audit.
