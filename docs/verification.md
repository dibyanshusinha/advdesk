# Verification record

This record distinguishes executed local verification from external-service claims.

## Executed

- `npm ci` / dependency installation: lockfile created; npm audit reported zero vulnerabilities at installation.
- `npm run build`: theme-token check and Vite production bundle passed.
- `npm test`: 43 tests passed; zero failures/skips in the verified local run. Tests use isolated temporary SQLite files. HTTP provider traffic is mocked and never uses real accounts.
- `npm run test:e2e`: real headless installed Chrome, desktop 1440×1000 and mobile 390×844, against the running API and Vite application. The recorded desktop flow chose A, declined, rematched to B, accepted conflict clearance and scope, failed/retried simulated checkout, captured, approved/confirmed a partial refund as operations, published an assessment as the assigned advocate, replied as the client, closed and downloaded a ZIP export. The mobile flow created an unfamiliar matter, resumed a saved draft after reload, uploaded an actual PDF, extracted text using the installed Poppler binary, inspected the automatically loaded shortlist, exercised the unconfigured-AI manual fallback and refreshed the persisted matter. No page JavaScript errors were observed in these runs.
- Desktop landing, client workspace and matter screenshots inspected. Mobile workspace checked for horizontal overflow; the next-action card was corrected. PDF sample rendered with Poppler and visually inspected. A PNG inspection sketch is explicitly fictional.

## Behavior covered by API tests

- WhatsApp invalid/expired/superseded/replayed OTPs, provider send failure, aggregate resend and attempt limits, atomic concurrent consumption, account reuse and sign-out/resume. Auth transport is a fixture, not external delivery.
- Session CSRF, session revocation, same-sandbox persona switching, cross-visitor isolation, visitor-only reset, private intake drafts, idempotent submissions, immutable record kinds and production shortcut rejection.
- Universal/overlapping/unknown intake, stored-profile matching, deterministic exclusions, no live supply, conflict requirements, chosen-only notification, single pending request, decline/expiry/rematch, stale acceptance and cross-matter capacity reservation.
- Separate scope/quote consent, fixed and milestone itemization, authorized assessment publication, stale review after corrected intake, private-note exclusion, workflow history/dependencies, consultation overlap, completion access and revocation.
- Identity/professional approval restrictions, explicit active practice check, separate authenticator MFA and replay rejection.
- Server-controlled integer payments, callback authentication fail-closed, wrong amounts/environments, retries, out-of-order state, duplicate capture, frozen quotes, collection-model approval, pending refund reservations, partial/full balances, ambiguous refund submission, leased reconciliation jobs, settlement consistency and minimal notification payloads.
- Persistent original documents, invalid PDF upload rejection, authorized download/export, source-validated AI output rejection, actual local PDF text extraction and document-scope checks.
- Synthetic network counts (15 advocates, 10 clients, 18 matters), actual sample files and consistent payment/refund/invoice/settlement balances.

## Not externally verified / operational dependencies

No live or provider-UAT WhatsApp message, PhonePe authorization/checkout/callback/refund, external identity check, government professional lookup, live transfer, payout or real AI request was executed. Scoped credentials/templates and provider acceptance tests remain required. See [provider setup](providers.md) for exact variables and source documentation.

The app was not publicly deployed. Docker image execution, public DNS/TLS, hosting, production load, offsite encrypted backups and restore rehearsals were not tested. PostgreSQL, cloud object storage and provider-hosted KYC are not implemented; the delivered runtime is one SQLite-backed server with private original files and manual evidence-reference verification. Multi-host scaling needs a database/storage migration.

ClamAV was not installed/configured in this environment. Live originals remain quarantined until a real successful scan. Demo uploads are labeled unscanned. Native PDF text extraction was tested; the image OCR adapter uses configured Tesseract, but broad OCR accuracy and scanned-PDF page conversion were not validated. Human review is still required.

The AI adapter validates structured intake suggestions and source excerpts and leaves the manual flow intact. No real model response was evaluated, no automatic legal advice is published, and uploaded documents are not automatically transmitted to an AI provider. Legal correctness, marketplace matching quality, professional coverage and regulatory compliance are not established by software tests.

## Artifacts and reproduction

`build/artifacts/` contains desktop/mobile screenshots, a rendered sample PDF check and the browser-generated client export. `build/scripts/browser-smoke.js`, `build/scripts/browser-journey.js` and `build/scripts/browser-intake.js` reproduce local browser checks. The browser scripts use installed Chrome and require the app at `http://127.0.0.1:5173`; the intake script uses `build/artifacts/sample-document.pdf` as its explicit synthetic upload fixture. The local extraction test needs Poppler at `PDFTOTEXT_PATH` or the tested Homebrew path. Provider and domain tests do not need network credentials.
