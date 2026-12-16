# SEMARfarm Push Worker — security audit

Audit date: 2026-12-16  
Worker: `semarfarm-push`  
Production version: **25 (100% traffic confirmed)**  
Production endpoint: `https://semarfarm-push.tambakudang999.workers.dev`

## Current production status

The hardened Worker source in this repository matches the source deployed as Cloudflare version 25. Cloudflare deployment metadata confirmed version 25 receives 100% of production traffic. The Firebase service-account secret binding is present; the secret value was not read, copied, or committed.

The production GET health check returned HTTP 200:
`{"ok":true,"service":"semarfarm-push"}`

The user separately confirmed that a notification was received on a device. This validates at least one end-to-end notification path, but it is not a complete role/authorization or delivery-failure test matrix.

## Controls in version 25

- Verifies Firebase ID token RS256 signature and checks `kid`, `aud`, `iss`, `exp`, `iat`, optional `nbf`, and `sub`.
- Requires an active approved membership for non-owner callers; validates role and assigned block.
- Restricts `/notify-log` to owner/operator and `/remind` to owner.
- Rechecks recipient membership before sending chat notifications.
- Validates JSON content type, object shape, required fields, and request body size.
- Paginates Firestore push-token reads (up to 10 pages of 300).
- Deduplicates device tokens and limits concurrent Firestore/FCM operations to 20.
- Deletes a token only when FCM explicitly reports `UNREGISTERED`.
- Returns generic internal errors rather than raw upstream details.

## Remaining hardening work

1. **Rate limiting is not implemented.** The concurrency cap limits simultaneous work but is not a per-user or per-endpoint rate limit. Add a durable limiter (for example, a Cloudflare Durable Object or an appropriately configured edge rate-limiting rule) before treating abuse protection as complete.
2. **CORS is still wildcard (`*`).** Confirm all legitimate origins (production web, installed PWA, Android WebView, and any preview environment), then replace wildcard CORS with an exact allowlist. CORS is not authentication.
3. **Firestore Security Rules and service-account IAM grants were not audited.** The repository does not contain a `firestore.rules` file. Verify rules in Firebase before making claims about data isolation or member write permissions.
4. Authenticated endpoint tests for owner/operator/viewer, inactive members, malformed payloads, pagination boundaries, FCM failures, and multiple devices remain incomplete.
5. Review Cloudflare invocation-log retention and metadata collection against the application's privacy requirements.

## Historical version 24 findings (resolved in version 25 source)

The prior production snapshot had missing role checks on notification endpoints, overly broad chat recipient selection, unbounded FCM fan-out, first-page-only token retrieval, weak token/request validation, and deletion of tokens for any HTTP 404. These findings describe version 24 and must not be described as current version 25 behavior.

## Cloudflare operational and privacy observations

- Worker is enabled on workers.dev.
- Version 25 has the `FIREBASE_SERVICE_ACCOUNT_JSON` secret binding. The secret value was not accessed.
- Observability/invocation logs were enabled at the time of deployment inspection; traces were disabled.
- The source does not intentionally log chat message bodies or authorization headers. Invocation metadata may still include request metadata such as source IP, user agent, path, origin, and status.

## Scope limitations

This audit did not inspect live Firestore documents, Firebase Security Rules, service-account IAM policy, or Cloudflare rate-limiting configuration. No claim of complete production security should be made until those checks and the remaining endpoint test matrix are completed.
