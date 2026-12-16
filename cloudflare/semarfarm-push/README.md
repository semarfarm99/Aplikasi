# SEMARfarm Push Worker

This folder contains a production source snapshot and a hardened candidate for the Cloudflare Worker `semarfarm-push`.

## Production snapshot

- Worker: `semarfarm-push`
- Production version inspected: 24
- Production traffic: 100% on version 24 at audit time
- Main module: `worker.js`
- Required secret binding: `FIREBASE_SERVICE_ACCOUNT_JSON`
- Firebase project: `semarapp99`
- Firestore farm: `farms/semarfarm-main`
- Push token collection: `farms/semarfarm-main/pushTokens`

## Files

- `worker.js`: hardened candidate source. It is not yet deployed.
- `SECURITY-NOTES.md`: production findings, candidate changes, and remaining work.

## Deployment warning

Do not assume the GitHub candidate is running in production. The active Worker was still version 24 during the audit. Keep that version available for rollback and do not replace production until rate limiting, origin policy, IAM/Firestore review, and preview tests are complete.

## Secrets

Never store Firebase service-account JSON, private keys, OAuth tokens, or real FCM device tokens in this repository. The service account must remain in the Cloudflare Worker Secret binding `FIREBASE_SERVICE_ACCOUNT_JSON`.
