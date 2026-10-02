# AdvDesk provider implementation and activation

The local demonstration uses persistent simulated financial records. It does not send WhatsApp messages or call PhonePe. Real onboarding has no debug-code, SMS, email-login, or successful-delivery fallback. Provider HTTP calls remain disabled unless the corresponding explicit environment flags are enabled.

## Read-only SlabSutra review

Inspected `/Users/dibyanshusinha/github/slabsutra/backend/clients/whatsapp.py`, `otp_store.py`, both income-tax/business-tax `routers/auth.py`, payment `phonepe.py`, `client.py`, `settings.py`, `app/config.py`, and the specified OTP and webhook tests. Located frontend/backend order references through source search. No SlabSutra source or configuration was changed, and no secrets were printed or copied.

Patterns retained: Meta template POST, normalized phone identity, expiring challenge records, PhonePe OAuth token cache, server-created merchant order ID and backend status check. The old client already uses checkout V2, while its webhook uses a different legacy base64/X-VERIFY format. The old webhook tests even permit missing verification secrets. AdvDesk intentionally has independent V2 fixtures and fails closed.

Differences: AdvDesk authentication template has one body code parameter and the matching copy-code button; it never supplies the old hardcoded SlabSutra body parameter. AdvDesk template names must begin `advdesk_`, and approved sender/account scope must be confirmed. OTP generation, shared database storage, keyed hashes, atomic consumption and session association live in `backend/features/auth/`. The old pseudorandom generator, debug response, in-memory fallback, no-op SMS fallback, optional callback verification, signature logging, tax entitlements and tax callback routes are not reused.

Configuration-name inspection on 2026-09-13 found no PhonePe/WhatsApp/AdvDesk variables in the process environment or the checked AdvDesk `.env`/`.env.local` and SlabSutra `.env`/`.env.local`/`backend/.env`/`backend/.env.local` locations. SlabSutra `backend/.env` existed but contained no matching variable names. This does not claim the founder has no credentials elsewhere. No configured merchant API/account scope was available to verify against the provider.

The reference names were `INDIA_PHONEPE_CLIENT_ID`, `INDIA_PHONEPE_CLIENT_SECRET`, `INDIA_PHONEPE_CLIENT_VERSION`, `INDIA_PHONEPE_BASE_URL`, `INDIA_PHONEPE_TOKEN_URL`, `INDIA_PHONEPE_WEBHOOK_SALT_INDEX`, `INDIA_PHONEPE_WEBHOOK_HMAC_SECRET`, and `WHATSAPP_*`. None is read by the AdvDesk adapters.

## Official API references reviewed

- [PhonePe OAuth authorization](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/authorization).
- [PhonePe V2 initiate payment](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/create-payment/initiate-payment).
- [PhonePe order status](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/order-status).
- [PhonePe refund and refund status](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/refund).
- [PhonePe V2 webhook handling](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/webhook) and [Node SDK callback reference](https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/api-reference-node-js/webhook-handling).
- [PhonePe official documentation registry](https://github.com/PhonePe/phonepe-pg-docs-mcp).
- [Meta's official Postman authentication-template request](https://www.postman.com/meta/whatsapp-business-platform/request/6vkv46u/create-authentication-template-w-otp-copy-code-button).
- [Meta copy-code authentication documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/copy-code-button-authentication-templates): direct retrieval was rate-limited/unavailable during implementation. The approved template's final component schema and active Graph version must be checked in the account before authorized delivery testing. The adapter follows the single-code body/copy-code URL-button pattern; it does not assume the reference's two-argument template remains valid.

PhonePe's current documentation offers SHA and a separate HMAC mechanism. This implementation explicitly selects dashboard authentication type **SHA**, whose Authorization header is hexadecimal SHA256 of `username:password`. It compares in constant time. Missing/invalid credentials, absent headers and legacy X-VERIFY are rejected. HMAC dashboard mode is not interchangeable and is not enabled by this adapter.

## WhatsApp setup

Supply these through the deployment secret manager or local untracked environment, never through chat or client JavaScript:

| Variable | Purpose |
| --- | --- |
| `ADVDESK_WHATSAPP_TOKEN` | Authorized server-side Meta access token |
| `ADVDESK_WHATSAPP_PHONE_NUMBER_ID` | Approved AdvDesk sender phone-number ID |
| `ADVDESK_WHATSAPP_API_VERSION` | Explicit supported Graph API version, for example the version verified for your app |
| `ADVDESK_WHATSAPP_OTP_TEMPLATE` | Approved `advdesk_…` authentication template with copy-code button |
| `ADVDESK_WHATSAPP_LANGUAGE` | Exact approved template language |
| `ADVDESK_WHATSAPP_ACCOUNT_SCOPE_CONFIRMED` | `true` only after business/sender/brand scope is confirmed |
| `ADVDESK_WHATSAPP_SEND_ENABLED` | Explicit authorization to enable delivery (`true`) |
| `ADVDESK_WHATSAPP_SERVICE_TEMPLATE` | Optional approved `advdesk_…` utility template for service updates |
| `ADVDESK_WHATSAPP_NOTIFICATIONS_ENABLED` | Separate `true` activation for opted-in transactional notification delivery |

The service template uses static copy such as “You have an update in AdvDesk. Sign in to view it.” and one URL button whose configured URL is `PUBLIC_URL/{{1}}`; the supplied suffix is `app`. No client narrative, matter name, legal advice, private note, attachment, identity number, or OTP is inserted. Authentication consent alone does not opt a person into service or marketing messages.

`runNotificationJobs()` processes durable live jobs and rechecks account state, consent and matter access. Demo jobs remain `DEMO_OUTBOX`. Meta acceptance is recorded as `ACCEPTED_BY_PROVIDER`, not delivered/read/authenticated. Definite provider rejection retries with bounded backoff; ambiguous timeout or interrupted send requires review, avoiding blind duplicate delivery. Delivery receipts are not implemented and are not represented as confirmed delivery.

## PhonePe environments and merchant structure

| Environment | Records | Network behavior |
| --- | --- | --- |
| `simulation` | Isolated visitor sandbox only | No external provider requests; explicit simulation controls |
| `sandbox` | Non-demo accounts in the `live` data partition, development server | Actual PhonePe UAT endpoints when authorized and configured; no real money |
| `live` | Non-demo accounts in the `live` data partition | Production provider after account and commercial activation |

`APP_MODE=live` and `NODE_ENV=development` can be used for UAT onboarding against test provider credentials. Production rejects simulation/demo authentication and PhonePe sandbox traffic. Do not mix UAT and live merchant records in a deployment; use separate persistent storage and credentials for each deployment.

Required PhonePe names: `ADVDESK_PHONEPE_ENV` (`sandbox` or `live`), `ADVDESK_PHONEPE_CLIENT_ID`, `ADVDESK_PHONEPE_CLIENT_SECRET`, `ADVDESK_PHONEPE_CLIENT_VERSION`, `ADVDESK_PHONEPE_WEBHOOK_USERNAME`, `ADVDESK_PHONEPE_WEBHOOK_PASSWORD`, `ADVDESK_PHONEPE_ACCOUNT_SCOPE_CONFIRMED=true`, and `ADVDESK_PHONEPE_NETWORK_ENABLED=true`.

Live collection additionally requires `ADVDESK_LIVE_COLLECTION_ENABLED=true`; live refund submission additionally requires `ADVDESK_LIVE_REFUNDS_ENABLED=true`. These activation flags are separate from credential availability. Health responses reveal only status and missing variable names.

Before non-demo checkout, explicitly configure `ADVDESK_COLLECTION_MODEL` as `platform_only` or `approved_merchant_collection`, and set `ADVDESK_COLLECTION_MODEL_APPROVED=true` after commercial review. `platform_only` refuses non-platform line items. The approved merchant model allows the frozen quote's contractual suppliers/payees, subject to the founder's approved operating arrangement. The selected model is persisted on the payment and creation is audited. No marketplace transfers, escrow, linked-account payout service, or automatic split capability is inferred from ordinary checkout credentials. Separate direct-to-advocate transfers can be reported for operations follow-up; a report is not proof of capture in the PhonePe ledger.

API hosts are pinned in the server adapter. Sandbox OAuth is `/apis/pg-sandbox/v1/oauth/token`; live OAuth is `/apis/identity-manager/v1/oauth/token`. Payments use `/checkout/v2/pay`, order status `/checkout/v2/order/{merchantOrderId}/status`, refunds `/payments/v2/refund`, and refund status `/payments/v2/refund/{merchantRefundId}/status`, under the environment's documented base. Subsequent requests carry `O-Bearer` tokens. A partner/aggregator merchant integration requiring `X-MERCHANT-ID` is not configured; use this adapter for the direct merchant account explicitly scoped to AdvDesk.

## Callback setup and financial recovery

1. Deploy HTTPS at the configured `PUBLIC_URL` and register `/api/webhooks/phonepe` in the correct PhonePe environment.
2. Select **SHA** authentication and configure the same independent username/password in PhonePe and the server secret manager.
3. Subscribe to `checkout.order.completed`, `checkout.order.failed`, `pg.refund.completed`, and `pg.refund.failed`.
4. Enable provider network access only for the confirmed test/live merchant. Authorize a test recipient and UAT transaction explicitly before conducting the acceptance exercise.

The callback authenticates before decoding, uses `event` and root `payload.state`, validates known order/refund reference, environment, amount and optional currency, then stores a redacted deduplicated durable event and acknowledges with 202. It never trusts a browser redirect or directly mutates capture from callback data. The worker checks current authenticated provider status, validates frozen financial details and applies transactional effects. Full payloads, authentication hashes and bank/UPI/card details are not logged or persisted.

Payment capture creates one invoice-paid state and one allocation per quoted fee item. Delayed failure cannot reverse capture. A late capture after a retry raises `MULTIPLE_CAPTURE_REVIEW_REQUIRED`, preserving the real ledger for refund investigation. Checkout timeouts remain uncertain/pending and retain the original merchant ID; they never automatically create a second order.

Payment reconciliation is available on demand and through leased persistent jobs. Provider failures back off, and exhausted retries enter `NEEDS_REVIEW`. Missing records cancel jobs; advocate access revocation does not prevent reconciliation of already collected funds. Restart does not lose the order, refund ID, webhook deduplication, or remaining refund balance.

Refunds reserve the captured balance at request time, require authorized operations approval, and remain pending until status confirmation. The durable merchant refund ID is created before submission. An ambiguous submission becomes `UNKNOWN` and only status reconciliation is retried; approving again cannot create a duplicate refund. If the provider never received the request, operations must resolve the unknown state against provider records before changing the reservation; do not create another request as a workaround.

Completed partial refunds adjust allocations in integer paise. Completed full refunds reduce the outstanding allocation to zero. Captured money remains separate from confirmed advocate settlement. Operations may record a verified external transfer with its reference/reason, but this action sends no money. Pending refunds and open disputes block paid-settlement confirmation. Refunds after a recorded payout raise `RECOVERY_REQUIRED` rather than rewriting the payout as never made.

## Repeatable local financial walkthrough

Open a new private demo, select a matter with accepted scope and an unpaid quote, and open checkout. Choose simulated failure. Retry the quote to obtain a new attempt, then simulate capture. Confirm the receipt and pending allocations. Request a partial refund as client; switch to the authorized Operations persona, approve it, and simulate completed refund. Reconcile again and verify the client receipt, refund amount and outstanding advocate/platform allocations agree. Record a fictional settlement reference and reason separately. Another sandbox cannot access any of these rows, and none of these controls can act on real/UAT records.

## Verification and remaining external dependencies

`backend/tests/provider.test.js` exercises V2 authentication, legacy/missing-signature rejection, amount and currency mismatch, authorization/revocation, quote freezing, retries, duplicate/out-of-order capture, balance reservations, partial/full refund accounting, reported-versus-verified payment, simulation/live isolation, documented HTTP paths, webhook deduplication and ambiguous refund submission. All provider responses in these tests are local fixtures. Run `node --test backend/tests/provider.test.js` with permission for local HTTP test listeners.

No WhatsApp OTP/utility message, PhonePe token request, provider UAT checkout, provider callback delivery, test refund, live charge, refund, or payout was executed against an external account. Missing account-scoped credentials, approved AdvDesk sender/templates, a confirmed merchant API/environment and collection structure, HTTPS callback deployment, and authorized provider acceptance tests remain explicit activation dependencies. Provider payout and identity-verification integrations are not fabricated.
