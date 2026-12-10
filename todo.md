
## Sprint 22 — Production infrastructure and operational resilience

- [x] Inspect latest GitHub main, current hosting architecture, deployment manifests, runtime configuration, database, provider, worker, scheduler, and storage boundaries; confirm no external production credentials or deployment integrations are available in this sandbox.
- [x] Add secret-safe `/health/live` and `/health/ready` probes; readiness checks redacted configuration and database reachability without returning secrets.
- [x] Make actual `NODE_ENV=production` startup fail closed for memory rate limiting, missing explicit HTTPS CORS origins, payment mocks, incomplete configured M-Pesa settings, and non-HTTPS callbacks.
- [x] Prevent unrestricted public storage access to `private/` namespaces and traversal-shaped storage keys while preserving public catalog media delivery.
- [x] Add focused Sprint 22 regression coverage and document deployment, database, M-Pesa, refund, worker, scheduler, backup/restore, monitoring, alerting, secret-management, and storage findings in `docs/SokoMart-sprint-22-production-infrastructure-audit.md`.
- [x] Verify focused tests 7/7, full suite 25/25 files and 124/124 tests, typecheck, production build, liveness HTTP 200, readiness HTTP 503 under incomplete sandbox configuration, and production startup refusal under unsafe configuration.
- [ ] Complete external verification with the chosen hosting provider: production domain/TLS/ingress, database SSL/pooling/failover, multi-instance rate limits and workers, scheduler registration, backup restoration/RPO/RTO, monitoring/alerting, secret manager/rotation, Safaricom sandbox/production, and authoritative refund provider.

## Sprint 23 — Final end-to-end acceptance and controlled launch readiness

- [x] Audit GitHub `main`, Sprint 22 controls, migrations, health endpoints, provider boundaries, worker code, test coverage, and deployment artifacts.
- [x] Run the full application test suite, typecheck, production build, production dependency audit, migration validation, finance reconciliation, health checks, SEO checks, auth endpoint check, and 40-request storefront probe.
- [x] Verify safe production startup refusal, callback authentication denial, CORS denial for an unconfigured origin, stack-free unknown tRPC errors, and health-response redaction.
- [x] Fix the verified unknown-tRPC stack-trace exposure and add regression coverage.
- [x] Write the evidence-based final acceptance report with workflow classifications, release gates, controlled rollout, rollback, and incident-response procedures.
- [ ] Complete external provider and infrastructure gates listed in the Sprint 22 section before public launch.
