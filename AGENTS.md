# Repository Guidelines

## Project Structure & Module Organization

AdvDesk is a local, single-user voice and text legal-support chat built with Node.js and Express. Replies come from Claude through the Anthropic SDK by default, or from any OpenAI-compatible endpoint. The React frontend is bundled with Vite into `frontend/dist/` and served by Express.

- `backend/server.js`: server startup; `backend/app.js` composes middleware and routes.
- `backend/features/conversation/`: session API (`controller.js`), conversation turn and limits (`turn.js`, shared with the browser-only build, and its server wrapper `conversation.js`), reply policy (`reply-prompt.md`), draft check (`reply-review.js`), advocate brief (`matter-prompt.md`, `matter.js`; `matter-translation-prompt.md` and `matter-language.js` keep its English and Hindi versions the same), model settings and adapters (`model-config.js`, `model-provider.js`).
- `backend/tests/`: regression tests and fixtures.
- `db/intake-sessions.js`: SQLite session persistence, including photos shared in a conversation (deleted with it); `db/data/` holds private runtime data.
- `frontend/src/browser/`: replaces the server API in the public GitHub Pages build (`npm run build:pages`). It is public: secrets may reach it only through `frontend/scripts/seal-key.mjs`, which encrypts the API key with the login key. Keep `turn.js`, `reply-review.js`, `matter.js`, `model-provider.js`, `model-config.js` and `errors.js` loadable in a browser.
- `backend/scripts/`: build-time syntax check, development launcher and the optional live model check.
- `frontend/tests/`: browser checks; `db/tests/`: database regression tests.
- `docs/architecture/`: implementation specifications.
- `docs/plans/`: historical product plans; they do not describe the current app.
- `env/.env.example`: supported configuration settings.
- `backend/directory-app.js`, `backend/features/directory/`, `db/advocate-directory.js`, `db/case-requests.js`, `frontend/directory/`: the advocate directory, a separate public site with its own server and Postgres database. Never give it conversations or matters, only the details a client types to request an advocate. Never publish ratings or rankings of advocates. Read `docs/architecture/advocate-directory.md` first.
- `backend/routes/advocates.js` passes `/advocates/` on to the directory's server, except admin; `frontend/styles/site.css` and `frontend/src/components/SiteHeader.jsx` are shared by both sites.

## Build, Test, and Development Commands

Use Node.js 24.13+ and npm.

- `npm ci`: install locked dependencies.
- `npm run dev`: start the conversation app at `http://127.0.0.1:3002`, which also shows the advocate directory at `/advocates/`, and the directory's own server with its admin page at `http://127.0.0.1:3003/admin/`, with file watching. `npm run dev:conversation` and `npm run dev:directory` start one of them.
- `npm start`: run the conversation app without watching; `npm run start:directory` runs the directory.
- `npm run build`: validate server/module syntax and bundle React with Vite.
- `npm test`: run conversation and API regressions; requires local socket access.
- `npm run test:e2e`: run isolated browser regressions using Chrome on port 3019.
- `npm run test:e2e:site`: check the client and advocate sides together, on ports 3022 and 3023.
- `npm run lint`: ESLint for all code plus a Prettier check (CI runs it).
- `npm run format`: apply Prettier to backend, frontend source/tests and database modules.

## Coding Style & Naming Conventions

Use ES modules with explicit file extensions in relative imports. Follow existing two-space indentation, double quotes, and semicolons; use Prettier for supported files. Use camelCase for functions and variables, UPPER_SNAKE_CASE for constants, and descriptive kebab-case filenames. Keep conversation behavior in feature modules and persistence in `db/`.

## Testing Guidelines

Tests use `node:test`, strict assertions, and Supertest for API checks. Name regression files `backend/tests/conversation-*.test.js` or `directory*.test.js` and describe observable behavior in test names. Mock model responses: `backend/tests/model-test-environment.js` sets a dummy Claude key and tests inject a fake `fetch`, so no hosted API is called. Add regressions for changed behavior and run build and unit/API checks before submitting. Run browser checks for interface or intake-flow changes. No numeric coverage threshold is configured.

## Commit & Pull Request Guidelines

No formal commit convention is established. Use concise, imperative subjects describing the change. Pull requests should explain the problem, resulting behavior, validation performed, and relevant issues. Include screenshots for interface changes and call out configuration or persistence changes.

## Security & Configuration

Copy `env/.env.example` to `env/.env`; keep API keys on the backend. Never commit secrets, uploaded evidence, or runtime databases, and never publicly serve `db/`. Preserve the loopback host/origin checks (in a codespace they also admit its own forwarded address, whose port must stay private) and the rule that the server only accepts assistant replies it generated.
