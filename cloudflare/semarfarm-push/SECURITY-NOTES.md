# Security audit notes — deployed snapshot

Audit date: 2026-12-16  
Worker: `semarfarm-push`  
Snapshot: deployed version 24

## Confirmed behavior

- Validates Firebase ID token signature using Google's Secure Token public keys.
- Checks `aud`, `iss`, `exp`, and `sub`.
- Uses a Cloudflare secret binding named `FIREBASE_SERVICE_ACCOUNT_JSON`.
- Creates a service-account JWT for Firebase Messaging and Firestore.
- Reads Firestore push token documents and sends FCM HTTP v1 data messages.
- Exposes `/notify-log`, `/notify-chat`, and `/remind`.

## High-priority findings

1. `/notify-chat` is available to any user with a valid Firebase ID token and targets every token whose UID differs from the caller.
2. `/notify-log` is available to any user with a valid Firebase ID token; no owner or role check is applied to the caller.
3. The Worker checks Firebase token validity but does not read the member document to require active membership or approved status.
4. No rate limiting or per-user notification quotas are present in this snapshot.
5. Push token retrieval uses `pageSize=300` without Firestore pagination.
6. FCM failure responses other than HTTP 404 are not collected or returned in the summary.
7. CORS allows all origins. CORS is not authentication, but an explicit origin allowlist is preferable.
8. Request body schema/type validation is incomplete.

## Operational and privacy observations

- Cloudflare observability and invocation logs were enabled with 100% head sampling at audit time.
- Log retention and event fields may include source IP, location metadata, user agent, request path, origin, and response status.
- Authorization header values appeared redacted in the sampled events inspected.

## Recommended remediation before redeployment

- Require active member status and approved role from Firestore for every endpoint.
- Restrict `/notify-log` and `/notify-chat` to explicit authorized roles and recipients.
- Enforce owner-only behavior for reminders.
- Add rate limits per UID and endpoint, and consider idempotency keys.
- Paginate Firestore token reads and validate token ownership/schema.
- Handle FCM error codes explicitly; remove only invalid/unregistered tokens and surface other failures.
- Validate method, content type, JSON shape, string lengths, and empty values.
- Restrict CORS to trusted application origins without treating it as a security boundary.
- Review Firebase service-account IAM permissions and minimize them.

## Scope limitations

This snapshot does not include the actual value of Cloudflare secrets. Firestore Security Rules and service-account IAM grants were not audited here. No test notification was sent and no Worker deployment/settings were changed.
