# Implementation checklist

- [x] Read requested scope and existing planning documents; newer universal scope takes precedence.
- [x] Inspect SlabSutra integration references without modifying or copying credentials.
- [x] Persistent SQLite storage, schema migration, server sessions, OTP challenge lifecycle and sandbox isolation.
- [x] Protected original document storage, quarantine path, authenticated downloads and export.
- [x] Integrate complete domain workflows, seed network and three role interfaces.
- [x] Run API security, matching, booking, finance, OTP and AI validation tests.
- [x] Run build and inspect browser journeys on desktop and mobile.
- [x] Finish setup, provider, operations, deployment and verification documentation.

Decisions: separate React/Vite frontend, Express backend, and database layer; persistent Node SQLite storage because no cloud service or running PostgreSQL instance is configured. SQLite supports a single API process with a durable local volume and serialized business transactions. The app does not claim a PostgreSQL/RLS deployment. JSON extension records store category-specific data; indexed scope/kind/matter/owner columns preserve access boundaries. Professional decisions and financial statuses are distinct. New demo sessions create synthetic isolated records and never invoke provider payments. New live onboarding uses actual WhatsApp OTP only. No messages, charges or payouts are authorized for this build.
