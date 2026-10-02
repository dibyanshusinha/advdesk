# AdvDesk

A persistent matter workspace for clients, independent advocates, and operations. This JavaScript monorepo keeps the frontend, backend, and database layer in separate top-level areas.

## Run locally

Node.js 24.13+ and npm are required.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173 and choose **Explore demo**. Each visitor receives a private database sandbox with fictional people and matters. The perspective selector lets you act as different synthetic participants. Use only sample information.

```sh
npm test           # API, permissions, financial, auth, and provider fixtures
npm run test:e2e   # Desktop and mobile browser workflows; app must be running
npm run build      # Theme-token check and optimized frontend in build/frontend/
npm start          # Serves the built frontend and API on port 3001
```

Copy `env/.env.example` to `.env` in the repository root to configure services. Database migrations run on server startup. The SQLite file and private uploads persist in `database/data/`; restarting the app does not reset accounts or matters. Do not expose that directory through a web server. Node currently labels its SQLite API experimental; pin the tested Node 24 runtime.

## Project layout

```text
backend/    Express app, feature modules, providers, jobs, and backend tests
database/   SQLite adapter, versioned migrations, and private runtime data
frontend/   React app, styles, static assets, and Vite configuration
build/      Build scripts, test artifacts, and generated frontend output
docs/       Technical documentation and product/execution plans
docker/     Dockerfile
env/        Example environment configuration
```

`package.json` and `package-lock.json` stay at the root to manage dependencies and provide the common development/build commands. See the [documentation index](docs/README.md) and [architecture](docs/architecture.md) for module boundaries and data flow.

## What is implemented

- Public entry, WhatsApp phone confirmation, adaptive universal intake, and saved private matters.
- Three authorized workspaces; client selection of a stored eligible advocate, one pending invitation, decline/expiry/rematch, conflict clearance, and versioned scope/quote acceptance.
- Matter-specific documents, original versions, assessments, tasks, configurable workflows, shared updates, private notes, proceedings, bookings, closure, and client-record ZIP export.
- Resumable profiles, manual identity/professional review, restricted operations queues and settings, support requests, and privileged live TOTP MFA.
- PhonePe V2 adapter, frozen server amounts, checkout state, reconciliation, refund reservations and status, invoices, disputes, and separate settlement records. Synthetic transactions never call PhonePe.
- Local PDF text extraction and image OCR adapters with source pages, plus optional source-validated AI intake suggestions; manual workflow stays available when unconfigured, refused, or invalid.

## Demo versus live

The default is a local demonstration, not a live service. Demo identities, professional approvals, documents, payments, and outcomes are fictional and labeled. Each sandbox expires after 24 hours; the worker removes expired records/files. Reset affects only your sandbox.

Real WhatsApp login creates separate `live` records. With no approved advocates, matching returns a truthful unavailable state. No demo profile can receive a live assignment. Development does not provide a live-user OTP shortcut.

See [provider setup](docs/providers.md), [operations and deployment](docs/operations.md), [demo walkthroughs](docs/demo-walkthrough.md), [verification](docs/verification.md), and the [API contract](docs/api-contract.md). Provider keys were not found in the checked AdvDesk/SlabSutra configuration. Live messages, provider checkout, and refunds have not been exercised against an external account; local tests use explicit fixtures.

## Docker

Build from the repository root so Docker can access all three application areas:

```sh
docker build -f docker/Dockerfile -t advdesk .
```

Mount a persistent volume at `/app/database/data` and inject production environment values through your deployment platform. The app runs as one SQLite-backed server; see [operations](docs/operations.md) for deployment limits and storage guidance.
