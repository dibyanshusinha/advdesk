# Architecture

## Project boundaries

AdvDesk is a JavaScript monorepo with three separate application areas: a React frontend, an Express backend, and a SQLite database layer. The current backend runs as one API process and SQLite stores data locally; the code boundaries keep those areas easy to understand and allow deployment choices to change independently. The root `package.json` is the development and build command hub. Source code, runtime data, deployment configuration, and project support material have distinct homes.

```text
backend/                  Express application and server-side tests
  app/                    Express composition
  config/                 Runtime configuration and validation
  features/               Auth, domain workflows, documents, AI, payments, operations
  fixtures/               Synthetic server-side sample assets
  jobs/                   Maintenance and queued processing
  middleware/             Request security and error responses
  providers/              WhatsApp and PhonePe adapters
  routes/                 API and built-frontend route registration
  tests/                  API, authorization, domain, and provider tests
database/                 SQLite adapter, schema migrations, private runtime data
  data/                   Ignored local database and uploaded files
  migrations/             Versioned SQL schema
frontend/                 React application and Vite configuration
  public/                 Static files copied as-is
  src/                    App shell, pages, features, shared UI, styles
build/                    Developer scripts, artifacts, generated frontend
  artifacts/              Screenshots and synthetic test fixtures
  frontend/               Generated Vite output; ignored by Git
  scripts/                Build checks and local browser/admin utilities
docs/                     Architecture, API contract, operations, and product notes
  plans/                  Product and execution plans, plus a labeled reference ledger
docker/                   Container build definition
env/                      Example environment configuration
```

The root contains repository metadata and entry points (`package.json`, `package-lock.json`, `README.md`, `.gitignore`, and `.dockerignore`) plus the seven directories above. The root package manifest intentionally remains the single place for dependency installation and common commands.

## Frontend

`frontend/index.html` and `frontend/src/main.jsx` start the browser application. `frontend/src/app/` owns the application shell, session state, navigation, and page composition. Route pages are under `frontend/src/app/pages/`. User-facing capabilities are grouped in `frontend/src/features/`; reusable API/CSRF handling, formatting, theme setup, and UI primitives live in `frontend/src/shared/`. Styles are split into `frontend/src/styles/` and imported through `frontend/src/styles.css`.

Frontend code talks to the backend through `/api` and does not import server or database modules. During development Vite proxies `/api` to Express. In a production build, Vite writes static files to `build/frontend/`, and Express serves that output.

## Backend

`backend/index.js` starts the service. `backend/app/create-app.js` composes Express middleware and route groups. `backend/routes/` binds API routes and serves the built frontend. `backend/features/` contains feature behavior and domain operations. Authentication, payments, documents, AI, and operations are separate features; the shared matter domain is split into focused modules under `backend/features/domain/`.

`backend/middleware/` handles request security and error responses. `backend/providers/` adapts external messaging and payment services. `backend/jobs/` runs maintenance and persisted work. `backend/config/` validates environment settings. Tests live beside the backend boundary in `backend/tests/`; synthetic server fixtures live in `backend/fixtures/`.

Feature modules own their use cases and route registration. Keep provider-specific request/response handling in provider adapters. The backend depends on the database interface in `database/`; frontend code never reaches into either backend or database modules.

## Database and files

`database/index.js` exposes the persistence interface and `database/sqlite.js` implements it with Node 24's `node:sqlite`. `database/migrations/001_core.sql` defines indexed record metadata and uniqueness constraints. Add schema changes as new numbered migration files and keep SQL application at database startup. Business mutations use synchronous `BEGIN IMMEDIATE` transactions.

By default the SQLite file and private uploaded originals live under `database/data/`. This directory is ignored by Git and must not be served as static content. Set `DATA_DIR` to move both the database and private files together. Existing local data was kept when it was moved from the previous root `data/` location.

This deployment is a single-node SQLite application. Do not place its database on a network filesystem or run multiple replicas with separate files. Multi-host operation requires a deliberate database and file-storage migration. Back up with SQLite's backup API or a stopped/checkpointed snapshot; an arbitrary copy of an active WAL database is not a safe backup.

## Build, configuration, and deployment

Run `npm run dev` for the Vite frontend and watched Express backend. `npm run build` checks the shared theme tokens and builds the frontend into `build/frontend/`. `npm start` runs the backend and serves the build when it exists. Tests use isolated temporary SQLite directories through `DATA_DIR`.

Copy `env/.env.example` to the repository-root `.env` for local configuration. `dotenv/config` loads that standard root `.env` file. Never commit actual credentials. Docker's build definition is `docker/Dockerfile`; build from the repository root with `docker build -f docker/Dockerfile -t advdesk .` so the frontend, backend, and database migration are available in the build context. Mount persistent storage at `/app/database/data` in a container deployment.

## Access and authentication

Every request resolves a random opaque cookie against its SHA-256 server-side digest, expiry, and revocation state. Sessions last 12 hours. `HttpOnly`, same-site strict cookies and CSRF tokens protect writes; secure cookies and HTTPS are required in production. Origins are checked; the reverse-proxy setting is opt-in. Every database lookup validates immutable sandbox and matter ownership. IDs alone never grant access.

A client sees owned matters. An invited advocate sees only a limited prepared brief. Full matter content requires the selected advocate's acceptance, explicit conflict clearance, active assignment, and client acceptance of the proposed engagement. Other advocates receive neither notifications nor access. Completed engagements retain authorized record access while active assignment remains; revocation blocks future reads and authenticated downloads immediately. No long-lived bearer download URLs are issued. Files are served as attachments with no-store headers and restrictive content policy. Previously downloaded files cannot be recalled.

Operations sees assigned matters and assigned verification/support tasks. A deployment administrator may enable queue claiming; that privilege permits a minimal queue and explicitly reasoned, audited claim. It does not automatically open all matters. Advocate notes are available to their author only; operations notes remain separate. Exports select shared client-accessible kinds and published assessments, exclude notes/identity evidence and private routing reasons, and include only downloadable original files.

## Authentication and verification

WhatsApp phone authentication uses random six-digit challenges, keyed hashes, a five-minute expiry, at most five verification attempts, atomic consumption, supersession on resend, phone/IP aggregate limits and persisted state. A send acknowledgment does not authenticate; only proof of the code does. No live code is returned in responses or logs. An independent stable `OTP_PEPPER` is mandatory in production. Development's process-local pepper invalidates outstanding live login challenges on restart; set a stable secret for provider testing.

Client/advocate identities have immutable user IDs. Applying as an advocate reuses the account, with professional eligibility separately gated. Future email identities must be linked through authenticated proof; there is no email login button. Phone changes/recovery are human review requests and never automatically merge or transfer account data. Operations accounts use an additional TOTP factor, persisted replay protection and one-hour step-up validity. MFA enrollment is a deployment administration step, never a demo role shortcut.

Identity checks and professional checks are separate. The implemented initial route records evidence references and source-backed manual review decisions. It does not claim a government lookup API, validate allegations or require Aadhaar. Supporting identity records stay outside ordinary matter data, AI inputs and exports. Professional matching requires identity and applicable professional approvals, active practice determination, current capacity and applicable service/coverage requirements. A changed or revoked professional approval excludes new matching and creates continuity work for active engagements.

## Files and AI

Uploads accept PDF/JPEG/PNG, max 15 MB and 50 versions per matter. PDF parsing rejects damaged/encrypted files and detected active/embedded content. Image signatures are checked; malware scanning remains separate. Originals are written outside public assets, by random path, with 0600 permissions. Live uploads remain quarantined until ClamAV reports success. Demo uploads are clearly unscanned; generated sample documents are synthetic. A scan failure never implies a safe document.

The optional [Responses API structured-output adapter](https://developers.openai.com/api/docs/guides/structured-outputs) sends a whitelisted intake narrative/objective/category context after separate consent, only with explicit provider/data-handling activation. It never sends private notes or identity evidence and does not automatically process uploaded files. Strict structured output is validated again against exact source excerpts and dates. Unsupported output/refusal/outage preserves the manual workflow. Suggestions never publish an assessment or take professional actions. Local PDF text extraction and image OCR run as authorized background jobs using Poppler/Tesseract, preserving original page references. A missing extractor or unreadable/scanned PDF produces an explicit manual-review state. Extracted text remains unverified and is not automatically sent to AI.

## Jobs and accounting

Invitations have durable deadlines and expiry jobs, with lazy expiry on reads as recovery. Payment jobs persist leases and backoff, verify provider status, and stop exceptional failures for operations. Notification jobs persist in-app delivery first, use minimum-detail approved WhatsApp templates only with opt-in, and isolate demo outboxes. Ambiguous sends are not blindly repeated.

Quotes freeze integer INR amounts and itemized suppliers. Provider order IDs carry AdvDesk/environment namespaces. Redirects never prove payment. Callbacks authenticate under the selected V2 scheme and queue server-side status reconciliation; duplicate and delayed callbacks do not duplicate financial effects. Refund reservations count pending requests against the refundable balance. Ambiguous refund submission retains the same identifier for status recovery. Capture, refund, dispute and manually verified settlement remain distinct. No live splitting, escrow or payout API is assumed.
