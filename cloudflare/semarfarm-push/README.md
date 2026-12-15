# SEMARfarm Push Worker

This folder contains a source snapshot retrieved from the deployed Cloudflare Worker `semarfarm-push` on 2026-12-16.

## Snapshot details

- Deployed Worker: `semarfarm-push`
- Captured deployment version: 24
- Active version at capture: 100% traffic
- Main module: `worker.js`
- Cloudflare secret binding: `FIREBASE_SERVICE_ACCOUNT_JSON`
- Firebase project: `semarapp99`
- Firestore collection: `farms/semarfarm-main/pushTokens`

## Files

- `worker.js`: readable formatting of the retrieved deployed source.
- `SECURITY-NOTES.md`: audit findings and required remediation.

## Important

This is a backup for traceability and recovery. It is NOT a recommendation to redeploy the snapshot as-is. The deployed code has authorization weaknesses documented in `SECURITY-NOTES.md`.

Never store Firebase service-account JSON, private keys, OAuth tokens, or real FCM device tokens in this repository. Keep the service account as a Cloudflare Worker Secret.
