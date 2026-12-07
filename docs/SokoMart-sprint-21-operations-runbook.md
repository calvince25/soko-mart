# SokoMart Sprint 21 Operations and Integration Readiness Runbook

**Status:** implementation-ready, externally unverified
**Date:** 1 December 2026
**Release posture:** no-go for unrestricted real-money production until the external checks in this document are completed

## 1. Safaricom Daraja readiness

SokoMart keeps customer STK Push and seller B2C payout flows behind provider-neutral boundaries. No provider success is inferred from submission, and no real customer money should be used for development testing.

### Sandbox-first checklist

The account owner must provide separate Safaricom sandbox and production values through the deployment secret manager, never through source control, logs, or database rows:

- `MPESA_ENVIRONMENT` (`sandbox` for initial verification, then `production` only after sandbox sign-off).
- Customer payment: `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, `MPESA_CALLBACK_SECRET`.
- B2C payout, only when approved for use: `MPESA_PAYOUT_ENABLED=true`, `MPESA_PAYOUT_INITIATOR_NAME`, `MPESA_PAYOUT_SECURITY_CREDENTIAL`, `MPESA_PAYOUT_RESULT_URL`, `MPESA_PAYOUT_QUEUE_TIMEOUT_URL`, `MPESA_PAYOUT_CALLBACK_SECRET`, `MPESA_PAYOUT_ENCRYPTION_KEY`, and optional `MPESA_PAYOUT_TIMEOUT_MS`.

Verify the configured environment-specific base URL and the following documented paths against the Safaricom account documentation before enabling traffic: OAuth `GET /oauth/v1/generate?grant_type=client_credentials`; STK Push `POST /mpesa/stkpush/v1/processrequest`; B2C `POST /mpesa/b2c/v3/paymentrequest`; and transaction status `POST /mpesa/transactionstatus/v1/query`. Do not invent refund endpoints from these payment/payout endpoints.

The controlled verification sequence is: validate redacted configuration diagnostics; confirm HTTPS callback accessibility from the provider; submit one sandbox STK request with a test account; verify amount, currency, order reference, callback-secret authentication, duplicate callback idempotency, replay rejection, and status reconciliation; exercise sandbox B2C only if the account is enabled; verify timeout and queued-result behavior; then record provider request IDs and database evidence. Production requires a separate approval, a tightly bounded KES test, and a rollback/disable decision. No live Safaricom verification was performed in this repository.

## 2. Refund-provider boundary

Refunds remain intentionally unconfigured. `getRefundProvider()` returns a safe provider whose submit/query behavior remains `processing`; successful finance reversal occurs only after an authoritative successful provider status. Before implementation, the account owner must supply authoritative provider documentation, credentials, supported refund lifecycle/status model, idempotency semantics, callback or polling contract, timeout/error taxonomy, settlement/reconciliation behavior, and a sandbox account. Until then, do not add guessed endpoints or mark a refund successful after submission.

## 3. Deployment and ingress checklist

The deployment must provide HTTPS, a stable public hostname, and a process manager/container health check for the Express server. Set `NODE_ENV=production` and `APP_ENV=production`. Configure `TRUST_PROXY=true` only when the ingress proxy overwrites and sanitizes forwarding headers; otherwise leave it false so client-supplied `X-Forwarded-For` is not trusted. Configure `RATE_LIMIT_STORE=mysql` (or a reviewed shared atomic store) for every replica. Memory rate limiting is not a production configuration.

Set an explicit `ALLOWED_ORIGINS`/allowed-origin configuration for the storefront. Credentialed CORS now denies every origin unless it is explicitly listed; an empty allowlist must not be treated as a wildcard. Confirm secure, HttpOnly, SameSite-appropriate cookies, callback routes reachable only over HTTPS, CORS preflight behavior, request correlation IDs, and body-size limits at the ingress.

The finance worker endpoint is deployment-managed and requires its cron secret. Register exactly one scheduler or use a safe multi-instance invocation model; verify atomic lease/claim behavior, stale recovery, retry bounds, and alerting on repeated reconciliation failures. No scheduler registration is proven by this repository.

## 4. Distributed rate-limit test plan

Against two or more application replicas sharing the same MySQL database, run concurrent requests for one logical key and verify that the aggregate count never exceeds the configured limit. Confirm separate operation names do not share buckets, window expiry resets correctly, forwarded identity is used only with trusted proxy configuration, and a database outage returns HTTP 503 rather than silently falling back to memory. Repeat during replica restart and connection-pool exhaustion. Capture timestamps, request IDs, replica IDs, database errors, and bucket rows. This test has not been run against a multi-replica deployment.

## 5. Backup and disaster recovery

The deployment owner must set target placeholders before launch: **RPO: ____ minutes** and **RTO: ____ minutes**. Backups must cover the MySQL/TiDB database, migration history, deployment configuration metadata, and encrypted secret references; raw secrets must remain in the secret manager. Define retention, encryption, access review, and backup-failure alerts.

Restoration procedure: provision an isolated database; restore the selected backup; verify migration/schema compatibility; run `pnpm db:reconcile`; check zero unbalanced transactions, zero missing successful payment/refund recognition, zero incomplete confirmed-payout settlements, and zero duplicate finance idempotency keys; start an isolated application; exercise authentication, storefront reads, callback rejection/authentication, worker dry-run behavior, and audit access; then document the elapsed restore time and evidence. Recovery is **unverified** until an actual restore succeeds. No restore was performed in this sandbox.

## 6. Monitoring and alerting

Monitor HTTP 5xx, latency, authentication failures, rate-limit denials, shared-store 503s, callback authentication failures, duplicate/replay callbacks, provider timeout/error rates, payment/payout records stuck in processing, refund reconciliation age, worker lease/retry failures, database connection errors, backup age/failure, disk/memory saturation, and certificate expiry. Alert on financial reconciliation non-zero results, unbalanced transactions, missing recognition, duplicate idempotency keys, confirmed payouts with incomplete settlement, and unauthorized callback attempts.

Logs must include request IDs and safe event names but must exclude consumer secrets, passkeys, security credentials, encryption keys, callback secrets, access tokens, raw beneficiary destinations, OTPs, and payment credentials. Use structured redacted diagnostics for readiness checks; never expose secret values or full provider payloads.

## 7. Secret and access management

Store secrets only in the deployment secret manager with least-privilege access, separate sandbox/production namespaces, audit logging, and owner/finance/deployment role separation. Rotation procedure: create the replacement credential in the provider, add it to the secret manager under a new version, deploy with dual-read/controlled cutover only where the provider supports it, validate sandbox or a bounded production health check, revoke the old credential, and record the change. Do not rotate live credentials as part of this repository change. Callback secrets and payout encryption keys require coordinated provider and application changes; a failed rotation must disable the affected flow rather than downgrade to unauthenticated behavior.

## 8. Dependency advisory closure

The nested `lodash-es@4.17.21` path was resolved by upgrading `streamdown` from 1.4.0 to 2.8.1. The application has one existing use, `<Streamdown>{message.content}</Streamdown>` in `AIChatBox`, and required no API change. The resulting lockfile no longer contains Mermaid/Langium/Chevrotain or the nested lodash path; `mdast-util-to-hast` resolves to 13.2.2 within the upstream-declared `^13.0.0` ranges, and `tailwind-merge` is aligned to 3.7.2 for Streamdown's declared `^3.7.0` requirement. The full suite, typecheck, production build, dependency graph review, and `pnpm audit --prod` all pass; the audit reports no known vulnerabilities. No broad or arbitrary lodash override was retained.

## 9. Evidence captured in Sprint 21

- CORS now requires an explicitly configured origin and has a focused regression test.
- Safaricom and refund-provider readiness remain documented without claiming live provider verification.
- Backup restoration, monitoring/alerting, scheduler registration, multi-replica rate limiting, secret rotation, and dependency remediation remain external verification items.
