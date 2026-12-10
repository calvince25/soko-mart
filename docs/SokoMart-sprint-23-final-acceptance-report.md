# SokoMart Sprint 23 final acceptance report

**Audit date:** 10 December 2026  
**Repository:** `calvince25/soko-mart`  
**Audited branch:** GitHub `main`  
**Audited commit:** `6ff2b1a67175706a7f279f02d1b2fe4e2e684667`  
**Decision:** **NO-GO** for unrestricted production and real-money launch

## Decision

SokoMart’s application controls pass the available sandbox acceptance checks. The release remains **NO-GO** because production hosting, database recovery, multi-instance operation, scheduler registration, monitoring, secret rotation, Safaricom sandbox transactions, B2C payout transactions, and an authoritative refund provider were not available for verification.

The preview is not production evidence. The safe next step is an infrastructure-owner review followed by controlled sandbox verification. No public launch or real-money operation should begin before the external release gates in this report are satisfied.

## Repository and implementation audit

GitHub `main` was fetched and verified at commit `6ff2b1a`. The working tree was clean at the start of the audit. Sprint 22 health probes, fail-closed runtime validation, private/traversal storage-key protection, shared-rate-limit boundary, and infrastructure audit are present.

The repository uses an Express server, Vite middleware in development, static assets in production, tRPC procedures, Drizzle with MySQL/TiDB, and migration files under `drizzle/`. The repository has no Dockerfile, production deployment manifest, scheduler registration, backup definition, monitoring integration, or alert configuration.

The latest application defect found during acceptance was an internal stack trace in unknown tRPC error responses. The tRPC formatter now removes `data.stack`, and a regression test covers the behavior. The unconfigured-origin CORS preflight returned `204` without `Access-Control-Allow-Origin`, which is the intended denial behavior.

## Evidence summary

| Area | Classification | Evidence |
|---|---|---|
| Repository baseline | VERIFIED | GitHub `main` fetched at `6ff2b1a`; clean working tree at audit start |
| Customer, seller, and admin application boundaries | VERIFIED at application-test level | 25 test files cover authentication, ownership, RBAC, catalog, cart, checkout, orders, fulfilment, warehouse, delivery, reviews, support, returns, finance, beneficiaries, and payouts |
| Full automated suite | VERIFIED | `pnpm test`: 25/25 files and 126/126 tests passed |
| TypeScript | VERIFIED | `pnpm check` passed |
| Production build | VERIFIED | `pnpm build` passed; existing large-client-chunk warning remains |
| Production dependency audit | VERIFIED | `pnpm audit --prod`: no known vulnerabilities |
| Migration consistency | VERIFIED | `pnpm drizzle-kit check`: “Everything's fine” |
| Finance reconciliation | VERIFIED in the connected sandbox database | All five invariant counts were zero |
| Liveness | VERIFIED | `GET /health/live`: HTTP 200; body `{"ok":true,"service":"soko-mart"}` |
| Readiness | VERIFIED as fail-closed sandbox behavior | `GET /health/ready`: HTTP 503 because shared rate-limit store and explicit HTTPS origins are absent |
| Health secret safety | VERIFIED | Health responses contained no checked secret names or values |
| Storefront and SEO endpoints | VERIFIED | `/`, `/robots.txt`, `/sitemap.xml`, and `/api/oauth/me`: HTTP 200 |
| Controlled storefront load | VERIFIED | 40/40 controlled requests returned HTTP 200 |
| Callback authentication boundary | VERIFIED | Payment and payout callbacks without their secrets returned HTTP 401 |
| Unknown tRPC error safety | VERIFIED | HTTP 404 JSON response contains no stack, filesystem path, or `node_modules` detail |
| CORS denial | VERIFIED | Unconfigured-origin preflight returned HTTP 204 without an allow-origin header |
| Production startup validation | VERIFIED | `pnpm start` under incomplete production configuration exited non-zero with safe reason names |
| Actual customer-provider transaction | BLOCKED BY EXTERNAL DEPENDENCY | No Safaricom sandbox credentials or provider account was available |
| Actual B2C payout | BLOCKED BY EXTERNAL DEPENDENCY | No authorized Safaricom B2C sandbox capability was available |
| Authoritative refund execution | BLOCKED BY EXTERNAL DEPENDENCY | No refund provider, credentials, or contract was supplied |
| Production hosting and TLS | BLOCKED BY EXTERNAL DEPENDENCY | No production host, domain, certificate, or ingress account was connected |
| Database backup and isolated restore | BLOCKED BY EXTERNAL DEPENDENCY | No production backup artifact or isolated restore database was available |
| Scheduler and worker registration | IMPLEMENTED BUT UNVERIFIED | Authenticated finance-worker route and worker logic exist; no scheduler registration is connected |
| Monitoring and alert delivery | BLOCKED BY EXTERNAL DEPENDENCY | No monitoring or alert destination is connected |
| Secret-manager rotation | BLOCKED BY EXTERNAL DEPENDENCY | No production secret manager or live credential rotation was available |

## End-to-end marketplace acceptance

The repository contains application-level tests for the critical customer, seller, logistics, finance, and administrative boundaries. These tests use controlled fixtures and do not create real charges or payouts.

| Workflow | Expected control | Actual evidence | Status |
|---|---|---|---|
| Registration, login, and session management | Authentication is required and invalid sessions are rejected | Account, logout, session, and RBAC tests passed | VERIFIED at application-test level |
| Customer profile and addresses | Ownership-safe profile updates and transactional default address rules | Account tests passed, including address snapshots and default replacement | VERIFIED at application-test level |
| Product discovery and details | Public catalog exposes only intended fields | Catalog persistence and public-field tests passed | VERIFIED at application-test level |
| Cart and wishlist | Authenticated ownership, duplicate prevention, live price and seller checks | Commerce tests passed | VERIFIED at application-test level |
| Checkout and pricing | Server totals, seller grouping, address snapshot, idempotency | Checkout tests passed | VERIFIED at application-test level |
| M-Pesa payment initiation | Server-created pending attempt, ownership, amount validation, idempotency | Payment tests passed; provider call was not made | IMPLEMENTED BUT UNVERIFIED with external provider |
| Payment callback | Secret authentication, status validation, duplicate safety, inventory release | Payment service tests and live unauthenticated callback checks passed | VERIFIED for application boundary; provider callback unverified |
| Order creation and confirmation | Successful payment creates one immutable parent order and seller orders | Order tests passed | VERIFIED at application-test level |
| Seller notification | Notification events and safe delivery behavior | Notification tests passed | VERIFIED at application-test level |
| Seller acceptance and fulfilment | Guarded status transitions and immutable history | Fulfilment and order tests passed | VERIFIED at application-test level |
| Warehouse intake and sorting | Location scope, quantity checks, idempotent handoff, traceability | Warehouse tests passed | VERIFIED at application-test level |
| Courier assignment and tracking | Permission, assignment, OTP, and proof controls | Delivery tests passed | VERIFIED at application-test level |
| Delivery and order completion | One-time OTP, proof references, compare-and-set completion | Delivery and fulfilment tests passed | VERIFIED at application-test level |
| Customer reviews | Eligibility, rating bounds, moderation protection | Review tests passed | VERIFIED at application-test level |
| Customer support and disputes | Context ownership, permissions, evidence validation, escalation | Support tests passed | VERIFIED at application-test level |
| Returns and refund lifecycle | Quantity validation, guarded states, separated refund permissions | Returns tests passed | VERIFIED at application-test level |
| Refund provider execution | Authoritative provider success and reconciliation | Provider is intentionally unconfigured; no provider request was sent | BLOCKED BY EXTERNAL DEPENDENCY |

A browser-driven journey with isolated accounts was not performed against a production-like deployment. The application test suite is evidence of server-side behavior and permission boundaries, not evidence of live provider, email, scheduler, or deployment operation.

## Seller and administrative acceptance

Seller onboarding, approval, store visibility, product ownership, moderation, inventory, seller orders, settlements, payout beneficiaries, payout lifecycle safety, and payout permissions are covered by the seller, catalog, inventory, order, finance, beneficiary, fulfilment, and payout tests. The tests verify ownership and permission boundaries and do not claim that an external seller or payout provider accepted a transaction.

The finance domain preserves immutable ledger recognition, seller settlement snapshots, payout holds, beneficiary masking and encryption, server-controlled payout transitions, idempotency, and reconciliation. The B2C provider boundary remains safely unconfigured in this environment.

Administrative access is protected by explicit permissions and role checks. The tests cover product moderation, fulfilment, warehouse operations, support operations, refund permissions, finance permissions, payout permissions, audit surfaces, and the removal of the legacy all-permissions shortcut.

## Payment, payout, refund, and finance acceptance

### M-Pesa STK Push

The provider adapter validates integer-KES amounts, keeps provider references, sends requests only when complete server-side configuration exists, parses callback status and amount, and supports status querying at the application boundary. Callback routes use timing-safe secret comparison and rate limiting. Duplicate callback behavior is covered by payment tests.

No Safaricom sandbox credentials were available. No STK request was sent. The integration is **IMPLEMENTED BUT UNVERIFIED** and remains a release gate.

### M-Pesa B2C payout

Beneficiary ownership, masked public representation, encrypted destinations, server-controlled lifecycle transitions, whole-KES validation, payout pause behavior, callback authentication, worker claims, retry bounds, and reconciliation logic are implemented and covered by tests.

No authorized Safaricom B2C sandbox capability was available. No payout was submitted. Provider execution is **BLOCKED BY EXTERNAL DEPENDENCY**.

### Refunds

Refund authorization, amount calculation, idempotency, processing boundaries, pending behavior, authoritative-success recognition, and immutable finance reversal are implemented. The provider-neutral implementation remains intentionally unconfigured. It does not fabricate successful refunds.

No authoritative refund provider, endpoint contract, credentials, callback or polling contract, or sandbox was supplied. Refund execution is **BLOCKED BY EXTERNAL DEPENDENCY** and is a release blocker.

### Finance invariants

`pnpm db:reconcile` completed with all five counts at zero:

- Unbalanced transactions: 0.
- Successful payments missing ledger recognition: 0.
- Successful refunds missing ledger recognition: 0.
- Confirmed payouts with incomplete settlements: 0.
- Duplicate finance idempotency keys: 0.

No immutable financial history was changed to obtain these results.

## Infrastructure acceptance

`GET /health/live` returned HTTP 200 with only a service-level success body. `GET /health/ready` returned HTTP 503 because the sandbox lacks a shared atomic rate-limit store and explicit HTTPS storefront origins. The readiness body returned boolean checks and safe configuration reason names without secret values.

A production-mode start attempt exited with status 1 and reported only:

- `RATE_LIMIT_STORE must use a shared atomic store`.
- `ALLOWED_ORIGINS must explicitly list HTTPS storefront origins`.

The following production facts were not available for verification: domain and DNS, TLS certificate, ingress policy, database SSL and pooling, failover, multiple instances, cross-instance sessions, shared rate limiting under concurrency, worker registration, scheduler execution, callback accessibility from Safaricom, storage credentials, and rollback deployment revision.

The repository has an authenticated finance-worker endpoint and a worker implementation with stale-claim recovery, compare-and-set claims, bounded retries, terminal failure, payout submission, and reconciliation. A registered production scheduler and a running worker process were not available, so worker operation is **IMPLEMENTED BUT UNVERIFIED**.

## Backup, recovery, monitoring, and secrets

No production backup artifact, retention policy, encrypted backup store, isolated restore database, RPO, or RTO was available. Backup and restore are **BLOCKED BY EXTERNAL DEPENDENCY**.

The application emits request IDs and structured operational events. No production monitoring, database monitoring, worker alerting, payment alerting, payout alerting, refund alerting, backup alerting, or alert delivery destination is connected. Monitoring is **BLOCKED BY EXTERNAL DEPENDENCY**.

No secrets were found in tracked environment or credential files. Health responses and the verified unknown-tRPC response did not expose checked secrets or internal stack traces. Production secret-manager setup, access review, and rotation remain **BLOCKED BY EXTERNAL DEPENDENCY**.

CORS, secure callback boundaries, rate limiting, RBAC, cookie/session controls, private storage-key denial, and request-size/security headers are implemented and covered by tests or live boundary checks. An actual production ingress test remains outstanding.

## Performance and regression results

The full suite passed with 25 test files and 126 tests. TypeScript validation and the production build passed. The production client still emits the existing large-client-chunk warning: the main JavaScript bundle is approximately 737 kB before gzip. This is a performance follow-up, not a failed acceptance check, because the build completes and no new architecture change is justified solely to remove the warning.

The controlled storefront probe returned HTTP 200 for 40 of 40 requests. The preview rendered the existing SokoMart interface after the Vite bridge fix; no storefront redesign was introduced during Sprint 23.

## Release-gate matrix

| Release requirement | Evidence | Classification |
|---|---|---|
| Production hosting | No production host connected | BLOCKED BY EXTERNAL DEPENDENCY |
| Domain and TLS | No production domain or certificate connected | BLOCKED BY EXTERNAL DEPENDENCY |
| Database connectivity | Sandbox reconciliation and application tests passed | VERIFIED for sandbox; production connectivity unverified |
| Database recovery | No isolated production restore performed | BLOCKED BY EXTERNAL DEPENDENCY |
| Multiple instances | No multi-instance deployment available | BLOCKED BY EXTERNAL DEPENDENCY |
| Shared rate limits | MySQL store and tests exist; no two-instance run performed | IMPLEMENTED BUT UNVERIFIED |
| Workers | Worker code and authenticated route exist | IMPLEMENTED BUT UNVERIFIED |
| Scheduler | No scheduler registration connected | BLOCKED BY EXTERNAL DEPENDENCY |
| STK Push | Provider boundary and tests exist; no sandbox transaction | BLOCKED BY EXTERNAL DEPENDENCY |
| B2C payouts | Payout safety and provider boundary exist; no sandbox payout | BLOCKED BY EXTERNAL DEPENDENCY |
| Refunds | Safe unconfigured provider boundary | BLOCKED BY EXTERNAL DEPENDENCY |
| Monitoring and alert delivery | No provider integration connected | BLOCKED BY EXTERNAL DEPENDENCY |
| Secret rotation | No production secret manager connected | BLOCKED BY EXTERNAL DEPENDENCY |
| Financial integrity | All five reconciliation counts are zero | VERIFIED in sandbox |
| Security boundaries | Tests and live redaction/CORS/callback checks passed | VERIFIED at application boundary |

## Controlled rollout plan

### Phase A — Internal validation

Use separate internal accounts and an approved Safaricom sandbox. Register a single scheduler against the authenticated finance-worker endpoint. Run controlled product, inventory, checkout, fulfilment, delivery, return, payout, and refund scenarios. Capture request IDs, provider references, callback evidence, audit events, worker claims, and reconciliation output.

### Phase B — Limited pilot

Allow a small group of approved sellers and customers. Limit order volume and payout exposure. Run daily finance reconciliation. Monitor readiness, 5xx rates, latency, callback failures, stuck payment and refund states, worker retry exhaustion, backup age, and unauthorized access attempts.

### Phase C — Wider release

Proceed only after production hosting, TLS, database recovery, multi-instance behavior, scheduler execution, STK Push, B2C payout, refund provider execution, monitoring, and secret rotation have evidence attached to the release record.

## Rollback and incident response

Rollback requires deploying the last known-good application revision, disabling payment and payout initiation at the provider boundary, preserving callback routes for reconciliation, and checking finance invariants before and after the rollback. Do not delete payment, payout, refund, ledger, audit, or callback records.

For payment incidents, stop new initiation, preserve provider references, reconcile uncertain states, and communicate only confirmed statuses. For delivery incidents, preserve shipment events and OTP attempt records, then route the case to support. For refund incidents, keep the refund in processing until the provider reports an authoritative state. For data incidents, isolate the restored copy, validate migrations, run `pnpm db:reconcile`, and record RPO, RTO, and elapsed recovery time.

## Outstanding gates before public launch

The following items must be completed with evidence:

1. Choose and connect production hosting, domain, TLS, ingress, rollback, and secure environment configuration.
2. Verify production database SSL, pooling, failover, backups, isolated restore, RPO, and RTO.
3. Run concurrent multi-instance rate-limit, session, worker-claim, and scheduler tests.
4. Register and monitor the finance worker scheduler.
5. Complete Safaricom sandbox STK Push and, if approved, B2C sandbox verification.
6. Select and verify an authoritative refund provider.
7. Connect monitoring and alert delivery for application, database, workers, payments, payouts, refunds, backups, and finance reconciliation.
8. Configure a production secret manager and complete a controlled rotation exercise.

## Final recommendation

**NO-GO: one or more critical application or operational requirements remain unsafe or unverified.**

The application-level acceptance evidence is ready for infrastructure-owner review. Public launch and real-money operation must wait until the outstanding external release gates are completed and attached to this acceptance record.
