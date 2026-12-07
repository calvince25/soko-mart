# SokoMart Sprint 20 Production-Readiness Audit

**Audit date:** 17 November 2026  
**Verdict:** **No-go for unrestricted production or real-money controlled rollout.** The repository has a strong transactional foundation and many server-side ownership checks, but confirmed payment-webhook authenticity, logistics, authorization, support-context, catalog-moderation, and finance-control blockers remain.

## Scope and method

Seven independent reviewers inspected the actual source, Drizzle schema/migrations, routers, frontend surfaces, and focused tests against the Sprint 20 requirements in `pasted_content_2.txt`. Reviewers did not modify application files. The eighth operations reviewer did not complete because the audit workflow exhausted its subagent credit budget; deployment operations therefore remain an explicit unverified area rather than a pass. Findings below distinguish confirmed code defects from external-provider or deployment items that could not be live-tested.

## Executive summary

The application is not ready for an unrestricted launch. The highest-risk issue is that both customer M-Pesa and seller B2C payout callback routes accepted unauthenticated payloads and could transition financial state based on a provider reference alone. Additional confirmed blockers include a legacy `admin` role bypass that grants every permission, cross-warehouse handoff disclosure, an inoperable assigned-to-pickup delivery state transition, incomplete shipment/order synchronization, unsafe support context foreign keys, published catalog variant edits without renewed moderation, inconsistent damaged-stock semantics, incomplete refund execution/reconciliation, and payout controls that did not fully constrain execution. Focused tests passed in several domains, but many delivery, concurrency, provider, refund, and database-backed scenarios were not exercised against real infrastructure.

## Prioritized findings

### Critical

1. **Unauthenticated M-Pesa callbacks can change financial state.** `/api/payments/mpesa/callback` accepted parsed JSON without provider authentication and could mark payment successful, finalize inventory/order state, and trigger finance recognition. `/api/payouts/mpesa/callback` likewise could confirm a payout and complete a settlement. Amount, currency, reference, and replay checks are not equivalent to authenticity.

### High

2. **Legacy admin bypass defeats least privilege.** Permission middleware treats `users.role === 'admin'` as all permissions, bypassing explicit role grants and audit assignment controls.
3. **Warehouse handoff listing leaks cross-location seller/order/address data.** Eligible handoffs were loaded globally and filtered only by whether the caller had any non-empty warehouse scope.
4. **Delivery lifecycle is deadlocked.** Assignment moved a shipment to `assigned`, while pickup only accepted `pickup_pending`; no normal procedure bridged the states. Delivery completion also did not update parent order/seller-order state.
5. **Support ticket context IDs were trusted.** Customers could submit unrelated seller-order, shipment, return, or refund IDs, allowing cross-party ticket exposure through seller views.
6. **Published/approved catalog variants could be edited without renewed moderation.** Price, SKU, and variant name changes remained publicly eligible.
7. **Payout and finance controls were incomplete.** Payout amounts were silently floored to whole KES; payout pause was not enforced in all execution paths; refund/adjustment amounts were omitted from seller availability; failed payouts could leave settlements reserved; commission rule selection differed between ledger entries and snapshots.
8. **Refund execution was not production-capable.** The adapter remained unconfigured/processing with no authoritative provider callback, reconciliation worker, or terminal failure path; multi-item refund arithmetic paired rows by array order.
9. **Identity/account controls need deployment hardening.** The declared account limiter was not mounted and the in-memory limiter is not suitable for horizontal production deployment.

### Medium

- Delivery OTP issuance was not restricted to eligible shipments, was returned in the API response, and was not consumed after use; proof references were arbitrary strings rather than verified evidence.
- Courier activation did not require verification; warehouse staff had global delivery-operator behavior instead of location scope.
- Generic reservation idempotency, unique-key race handling, SLA policy enforcement, audit minimization, notification recovery, and evidence object ownership require additional hardening.
- Live Safaricom, notification, storage, courier, and refund-provider behavior was not verified.

## Remediation applied in this audit

The following confirmed risks were remediated in the current working tree:

- Added explicit shared-secret header checks for both M-Pesa callback routes, with separate customer-payment and payout callback secrets. Missing secrets now reject callbacks before any financial state change.
- Rejected payout amounts that are not positive whole-KES minor-unit values instead of silently flooring them.
- Enforced the payout emergency pause before payout creation and worker submission.
- Restricted non-admin eligible-handoff reads to an explicitly authorized warehouse selection, removing the prior unscoped global listing behavior.
- Changed assignment to enter the existing `pickup_pending` state and required couriers to be active and verified.
- Restricted customer delivery OTP issuance to `out_for_delivery` shipments.
- Added server-side support context validation for order, seller-order, shipment, return, and refund relationships before ticket creation.
- Removed the legacy all-permissions admin shortcut; permission-protected procedures now require explicit grants. Seller finance summaries and ledgers likewise require owner or finance-staff membership.
- Forced renewed catalog moderation after edits to approved/published variants, aligned cart availability with on-hand/reserved inventory semantics, consumed delivery OTP credentials after successful delivery, made delivery attempt updates compare-and-set safe, and calculated refund totals by joined return-item identity.
- Included refund and adjustment effects in seller availability, unified commission-rule selection for ledger and snapshot calculations, and added an idempotent immutable ledger reversal when a refund reaches the authoritative successful state.
- Required storage-style proof references for successful delivery attempts, enforced proof presence in the service layer, and retained one-time OTP consumption.
- Synchronized seller-order status to completed only when all shipments for that seller order are delivered, in the same guarded delivery transaction as parent-order synchronization.
- Added an authorized refund status-query/reconciliation procedure; unconfigured providers remain processing and cannot create a successful state, while authoritative success triggers the immutable ledger reversal.
- Added a deployment-facing rate-limit store contract, a transactional MySQL implementation selected by `RATE_LIMIT_STORE=mysql`, and migration `drizzle/0023_overconfident_hitman.sql`; defaulted client identity to the socket IP unless `TRUST_PROXY=true`, and fail closed with HTTP 503 if the configured shared store is unavailable. The migration is applied in the project database; deployment configuration and replica-level verification remain outstanding.

These changes were validated with 25 test files and 120 passing tests, a clean typecheck, and a clean production build. The callback secret mechanism must be configured at the trusted ingress/provider adapter; no live Safaricom callback claim is made.

## Sprint 20B closure evidence

Sprint 20B rechecked the production dependencies, Express 5/Zod 4 compatibility, finance integrity, public SEO surface, migration state, and final validation. The restored working tree now includes the production dependency upgrades (including Express 5.3.0, Drizzle ORM 0.45.4, tRPC 11.29.5, MySQL2 3.24.6, Zod 4.6.7, Axios 1.21.1, AWS SDK 3.1172.0, and direct patched `body-parser`/`proxy-addr` resolutions), the Express 5 named storage wildcard, and refinement-safe variant schemas for Zod 4.

The live database initially contained seven authoritative successful payment/order pairs without immutable `order.payment_recognized` finance transactions: order IDs `270001`, `390003`, `390005`, `390009`, `390011`, `390013`, and `510001`. A dedicated `finance.reconcile` permission and finance-role grant were added. The authorized `finance.reconcilePaidOrder` procedure calls the existing idempotent `recognizeOrderPayment` mechanism and records an audit event; it does not insert ledger rows ad hoc. The seven repairs created idempotency keys `order-payment:270001`, `order-payment:390003`, `order-payment:390005`, `order-payment:390009`, `order-payment:390011`, `order-payment:390013`, and `order-payment:510001`.

The final read-only reconciliation returned:

- Unbalanced finance transactions: **0**.
- Successful paid orders missing `order.payment_recognized`: **0**.
- Successful refunds missing `refund.recognized`: **0**.
- Confirmed seller payouts linked to non-completed settlements: **0**.
- Duplicate finance transaction idempotency keys: **0**.

Migration `drizzle/0023_overconfident_hitman.sql` remains present, and the live schema contains `rate_limit_buckets`. The read-only command `pnpm db:reconcile` is included for repeatable evidence collection.

Public SEO controls now include canonical, Open Graph, and WebSite JSON-LD metadata in `client/index.html`, `client/public/robots.txt` exclusions for private routes, and `client/public/sitemap.xml` for public storefront routes.

Final automated validation completed at **25 test files / 121 tests passing**, including the new finance authorization/input/API-surface tests; `pnpm check` passed; `pnpm build` passed with only the existing large-client-chunk warning; the foundation permission seed completed with 89 permissions; and the WebDev preview/dev server reported running with no TypeScript or LSP errors.

At the Sprint 20B baseline, `pnpm audit --prod` reported **35 advisories: 25 moderate, 9 low, and 1 high**, including nested `lodash-es@4.17.21` under `streamdown > mermaid > @mermaid-js/parser > langium > chevrotain`. That baseline was not claimed clean.

## Verified controls

The audit confirmed server-side ownership checks for customer accounts, cart/checkout/order reads, seller catalog and inventory operations, beneficiary access, payout eligibility, immutable ledger balancing, return eligibility, support permissions, notification user scoping, and warehouse package traceability. The prior Sprint 19 full suite reported 25 test files and 118 tests passing, but that result does not cover the confirmed gaps above or live provider behavior.

## Provider and deployment limitations

No Safaricom sandbox or production credentials were available. STK Push, Daraja B2C, callback delivery/authentication, transaction-status queries, provider limits, timeout semantics, and real-money reconciliation remain unverified. The required server-side payment configuration is `MPESA_ENVIRONMENT`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, and `MPESA_CALLBACK_SECRET`; the customer payment boundary uses Safaricom OAuth `GET /oauth/v1/generate?grant_type=client_credentials`, STK Push `POST /mpesa/stkpush/v1/processrequest`, and the configured callback URL. The payout boundary additionally requires `MPESA_PAYOUT_ENABLED=true`, `MPESA_PAYOUT_INITIATOR_NAME`, `MPESA_PAYOUT_SECURITY_CREDENTIAL`, `MPESA_PAYOUT_RESULT_URL`, `MPESA_PAYOUT_QUEUE_TIMEOUT_URL`, `MPESA_PAYOUT_CALLBACK_SECRET`, `MPESA_PAYOUT_ENCRYPTION_KEY`, and optionally `MPESA_PAYOUT_TIMEOUT_MS`; it uses `POST /mpesa/b2c/v3/paymentrequest` and `POST /mpesa/transactionstatus/v1/query`, with the configured ResultURL/QueueTimeOutURL. Live verification must use Safaricom sandbox credentials first, verify authenticated callbacks and duplicate/replay behavior, confirm timeout/reconciliation outcomes, and only then repeat with production credentials under a controlled KES transaction limit. Refunds are intentionally unconfigured: `getRefundProvider` currently returns processing for submit/query, so a real refund adapter, credentials, provider endpoint contract, callback/status evidence, and successful immutable reversal must be supplied before claiming refund readiness. The finance worker has a deployment-managed endpoint but no scheduler registration can be proven from this repository. The operations audit reviewer did not complete because the workflow exhausted its credit budget; migration replay, ingress proxy configuration, distributed rate limiting, secret rotation, monitoring, and alerting require a separate deployment review.

## Go/no-go recommendation

**No-go for unrestricted production.** A controlled internal preview may continue with M-Pesa providers disabled and callback secrets configured only for test adapters. Before real-money or broad customer launch, configure and live-test the authoritative refund provider, complete deployment-level replica/backup/restore/monitoring/scheduler verification, resolve the remaining nested `lodash-es` advisory path, and run the controlled provider and database-concurrency checks that cannot be proven from this sandbox. The seven missing payment recognitions and the implementation-level rate-limiter/audit findings are closed.


## Sprint 21 operations and integration readiness

Sprint 21 added the operations runbook at `docs/SokoMart-sprint-21-operations-runbook.md`. It records the exact Safaricom sandbox/production credential checklist and documented Daraja paths, callback and HTTPS requirements, MySQL multi-instance rate-limit test plan, backup RPO/RTO placeholders and restoration procedure, monitoring/alerting signals, secret rotation procedure, and the safe investigation path for the remaining nested `lodash-es@4.17.21` advisory. It deliberately does not claim live provider, scheduler, backup-restore, monitoring, secret-rotation, or multi-replica verification.

Credentialed CORS was hardened so an empty origin allowlist no longer implicitly reflects any browser origin. Origins receive CORS headers only when explicitly configured, preventing accidental wildcard credential access in deployment. A focused infrastructure regression covers the unconfigured-origin denial. The refund provider remains safely unconfigured and no provider adapter or guessed endpoint was introduced.

Sprint 21 verification evidence: the focused infrastructure suite passes **5/5 tests**, `git diff --check` passes, and the TypeScript watcher reports zero errors after the CORS change. Full-suite, typecheck, build, audit, database reconciliation, preview health, and controlled-load results must be recorded from the final release run; they are not inferred from this focused check.

The release remains **no-go for unrestricted production** until the account owner supplies provider credentials and a deployment team completes the controlled Safaricom/refund, scheduler, replica rate-limit, backup restoration, monitoring/alerting, and secret-management checks. The nested lodash advisory is closed by the tested Streamdown upgrade described below; no arbitrary lodash override was retained.

### Sprint 21 dependency and final verification closure

The application upgraded `streamdown` from `1.4.0` to `2.8.1`. Its only application use remains the existing `Streamdown` component wrapper in `client/src/components/AIChatBox.tsx`; no API changes were needed. The upgrade removes the Mermaid/Langium/Chevrotain transitive chain and nested lodash advisory. The lockfile resolves `mdast-util-to-hast@13.2.2` within the upstream-declared `^13.0.0` ranges, and aligns `tailwind-merge` to `3.7.2` for Streamdown's declared `^3.7.0` requirement. `pnpm audit --prod` now reports **No known vulnerabilities found**.

The final release validation completed at **25 test files / 122 tests passing**; `pnpm check` passed; `pnpm build` passed with only the existing large-client-chunk warning; `pnpm db:reconcile` returned zero for unbalanced transactions, missing successful payment recognition, missing successful refund recognition, inconsistent confirmed payouts, and duplicate idempotency keys; preview root, robots, sitemap, and auth API returned HTTP 200; and 40 controlled storefront root requests returned HTTP 200. The focused CORS regression confirms an unconfigured origin does not receive credentialed CORS access.
