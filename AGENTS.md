# Repository Guidelines

## Project Structure & Module Organization

AdvDesk is a local voice and text matter-intake preview built with Node.js and Express. The React frontend is bundled with Vite into `frontend/dist/` and served by Express.

- `backend/server.js`: server startup; `backend/app.js` composes middleware and routes.
- `backend/features/conversation/`: interview logic, provider adapters, evidence validation, and matter storage.
- `backend/tests/`: regression tests and fixtures.
- `db/intake-sessions.js`: SQLite session persistence; `db/data/` holds private runtime data.
- `backend/scripts/`: validation, development and interview evaluation tooling.
- `frontend/tests/`: browser checks; `db/tests/`: database regression tests.
- `docs/architecture/`: implementation specifications.
- `docs/plans/`: product plans, interface references, and preview documentation.
- `env/.env.example`: supported configuration settings.

## Build, Test, and Development Commands

Use Node.js 24.13+ and npm.

- `npm ci`: install locked dependencies.
- `npm run dev`: start the server with file watching at `http://127.0.0.1:3002`.
- `npm start`: run without watching; `npm run dev:conversation` is an alias.
- `npm run build`: validate server/module syntax and bundle React with Vite.
- `npm test`: run conversation and API regressions; requires local socket access.
- `npm run test:e2e`: run isolated browser regressions using Chrome on port 3019.
- `npm run format`: apply Prettier to backend, frontend source/tests and database modules.

## Coding Style & Naming Conventions

Use ES modules with explicit file extensions in relative imports. Follow existing two-space indentation, double quotes, and semicolons; use Prettier for supported files. Use camelCase for functions and variables, UPPER_SNAKE_CASE for constants, and descriptive kebab-case filenames. Keep conversation behavior in feature modules and persistence in `db/`.

## Testing Guidelines

Tests use `node:test`, strict assertions, and Supertest for API checks. Name regression files `backend/tests/conversation-*.test.js` and describe observable behavior in test names. Mock model responses; the test bootstrap selects Ollama to avoid hosted API usage. Add regressions for changed behavior and run build and unit/API checks before submitting. Run browser checks for interface or intake-flow changes. No numeric coverage threshold is configured.

## Commit & Pull Request Guidelines

History currently contains one descriptive initial commit; no formal commit convention is established. Use concise, imperative subjects describing the change. Pull requests should explain the problem, resulting behavior, validation performed, and relevant issues. Include screenshots for interface changes and call out configuration or persistence changes.

## Security & Configuration

Copy `env/.env.example` to `env/.env`; keep API keys on the backend. Never commit secrets, uploaded evidence, or runtime databases, and never publicly serve `db/`. Preserve loopback access restrictions and explicit user review before final saving.
