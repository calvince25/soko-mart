# SokoMart Sprint 22 Production Infrastructure Audit

**Audit date:** 7 December 2026  
**Repository:** `calvince25/soko-mart`  
**Baseline:** Sprint 21 commit `ef245d704b8a94308e9ae20b70b555142607213d`  
**Verdict:** **Application-level readiness improved; unrestricted production remains no-go because the actual hosting, provider, scheduler, backup, monitoring, and secret-manager environments are not connected to this sandbox.**

## Scope and evidence method

The Sprint 22 attachment ends abruptly at line 487 during its file/media-storage section and contains no further acceptance criteria. This audit therefore covers all complete requirements available in the attachment: deployment architecture inspection, runtime configuration, database and worker boundaries, M-Pesa/refund readiness, scheduled work, backup/DR, monitoring, secret handling, and file/media access. It distinguishes source-level and sandbox evidence from external infrastructure evidence that cannot be claimed.

The latest GitHub `main` ref was confirmed at Sprint 21 commit `ef245d704b8a94308e9ae20b70b555142607213d`. The repository contains no Dockerfile, deployment manifest, scheduler registration, backup definition, monitoring integration, or alert configuration. The current execution environment is a Manus WebDev sandbox with a managed Express/Vite process and a project preview URL; it is not evidence of the eventual production hosting provider, replicas, domain, TLS certificate, backup system, or monitoring account.

## Verified Sprint 22 application hardening

### Runtime configuration and health probes

Production startup now fails closed when `NODE_ENV=production` and runtime configuration is unsafe. The redacted validation checks required core configuration, a non-memory shared rate-limit store, explicit HTTPS CORS origins, complete configured M-Pesa payment/payout settings, HTTPS callback URLs, and disabled payment mocks. Error messages contain variable names and safe reasons only; secret values are never returned.

Two HTTP probes are available:

- `GET /health/live` returns a minimal process liveness response without configuration or secret data.
- `GET /health/ready` returns HTTP 200 only when redacted configuration checks pass and the database answers `select 1`; otherwise it returns HTTP 503 with boolean check results and safe missing/unsafe reason names.

Sandbox evidence: `/health/live` returned HTTP 200. `/health/ready` correctly returned HTTP 503 because the sandbox does not have production `RATE_LIMIT_STORE` and explicit HTTPS origin configuration. An actual production startup test with `NODE_ENV=production` exited non-zero with the same safe configuration reasons. This is a desired fail-closed result, not a production deployment verification.

### File and media storage boundary

Product media uses the public `catalog/seller/<sellerId>/` namespace and seller verification documents are required by the seller service to use `private/seller/<sellerId>/`. The public storage proxy now rejects `private/` keys and traversal-shaped keys with a generic 404 before contacting the storage backend. Public catalog media remains served through the existing signed redirect flow. A separate authenticated private-document retrieval endpoint is not present and must be designed only if the production workflow requires it; private objects must not be exposed by copying them into public namespaces.

### Existing payments, finance, and worker boundaries

Customer STK Push and seller B2C remain provider-neutral, callback-secret authenticated, idempotent, and reconciliation-first. The refund provider remains intentionally unconfigured and returns processing rather than fabricated success. Immutable finance recognition and reconciliation remain unchanged.

The repository exposes one deployment-managed finance worker route, `/api/scheduled/finance-worker`, authenticated by the platform cron identity. `runFinanceWorkerOnce` performs stale-claim recovery, compare-and-set job claiming, bounded retry/terminal failure handling, payout submission or reconciliation, and idempotent downstream actions. No persistent worker process or scheduler registration is present in the repository. Payment reconciliation and refund reconciliation are currently authorized application procedures rather than independently registered scheduler jobs.

## External infrastructure findings

### Hosting, ingress, and deployment

No production host, custom domain, TLS certificate, reverse proxy, replica count, connection pool limits, persistent worker runtime, or deployment rollback target is available in the sandbox. The deployment owner must choose and record the hosting provider, build command `pnpm build`, start command `pnpm start`, `PORT`, HTTPS termination, proxy header policy, secure cookie policy, explicit `ALLOWED_ORIGINS`, request-size limits, health probe paths, rollback revision, and environment secret bindings.

### Database and multi-instance operation

The application uses MySQL/TiDB through Drizzle/MySQL2 and includes migration `0023_overconfident_hitman.sql` for shared rate-limit buckets. Application-level transactions, idempotency, and MySQL row-locking code are present. A real production SSL mode, connection pool configuration, max connections, failover topology, replica behavior, and multi-instance concurrent request test were not available. The deployment owner must run the Sprint 21 two-replica rate-limit plan and capture row-lock, duplicate-job, worker-claim, session, and database-outage evidence.

### Safaricom STK Push and B2C

No sandbox or production Safaricom credentials were available, and no controlled provider request was sent. Required payment and payout variables, endpoints, callback secrets, HTTPS accessibility, replay tests, timeout tests, settlement confirmation, and real provider reconciliation remain unverified. Do not use real customer money for development. The account owner must supply separate sandbox and production credentials through a secret manager and complete the runbook's controlled sandbox sequence before any production enablement.

### Refund provider

No intended refund provider, endpoint contract, credentials, sandbox, callback/polling semantics, partial/full refund support, or reconciliation contract was supplied. No adapter was invented. The provider-neutral boundary remains safely unconfigured and must not mark submission successful. A provider adapter can only be implemented after authoritative documentation and credentials are supplied.

### Workers and scheduled jobs

No scheduler account or registration is connected. The owner must register exactly one finance-worker schedule or use a provider-supported single-flight mechanism, define frequency and timeout, provide the cron identity, and alert on non-zero worker errors, stale claims, retry exhaustion, and reconciliation-required records. If the chosen host cannot provide durable workers or schedules, use an external scheduler calling the authenticated endpoint rather than assuming the WebDev preview process is persistent.

### Backup and disaster recovery

No backup provider, retention policy, encrypted backup artifact, isolated restore database, RPO, or RTO was available. The restoration procedure in the Sprint 21 runbook remains the required process. Recovery is unverified until a real backup is restored into an isolated database, `pnpm db:reconcile` returns all five invariant counts at zero, migrations and application connectivity are checked, and elapsed restore time is recorded.

### Monitoring and alerting

No monitoring or alerting integration is connected. The application emits request IDs and structured operational events, but this is not proof that logs, metrics, traces, alerts, certificate monitoring, database monitoring, or financial reconciliation alerts are retained by a production provider. Configure alerts for HTTP 5xx/latency, readiness failures, database errors, shared-store 503s, callback authentication failures, stuck payment/payout/refund states, worker retries, reconciliation non-zero results, backup age, and unauthorized financial activity. Keep all credentials, tokens, raw beneficiary destinations, OTPs, and full provider payloads out of alert content.

### Secret management and rotation

No production secret manager is connected and no live credential was rotated. Required variables are enumerated in the Sprint 21 runbook. The deployment owner must create separate sandbox/production namespaces, restrict access by role, enable audit logs, rotate by versioned cutover and rollback, and revoke old values only after a controlled health check. Never commit secrets, expose them in frontend bundles, return them in API responses, or print them in logs.

## Final validation

After Sprint 22 code changes:

- Focused infrastructure suite: **7/7 tests passing**.
- Full suite: **25/25 test files, 124/124 tests passing**.
- `pnpm check`: passing.
- `pnpm build`: passing with the existing large-client-chunk warning.
- Production startup refusal under unsafe configuration: verified with non-zero exit and safe reasons only.
- Liveness probe: HTTP 200.
- Readiness probe: HTTP 503 for the intentionally incomplete sandbox configuration.
- Private/traversal storage-key guard: covered by regression tests.
- External provider, host, scheduler, backup/restore, monitoring, multi-instance, and secret-manager verification: **not performed and not claimed**.

## Release decision

SokoMart can proceed to an infrastructure-owner review and controlled sandbox setup. It is not approved for unrestricted production or real-money operation until the external checks above are completed with evidence. No marketplace redesign, duplicate infrastructure, mock provider, guessed refund endpoint, or real-money test was introduced.
