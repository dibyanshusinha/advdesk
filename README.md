# AdvDesk conversations

A local voice and text conversation app powered by OmniRoute. The current version focuses on chat: no uploads, document examination, intake-completion checks, review screens, conclusions, matter library or exports.

## Run

Use Node.js 24.13+ and npm. Copy `env/.env.example` to `env/.env` and set `ADVDESK_OMNIROUTE_MODEL` to a model/combo ID available in your OmniRoute gateway. Configure its URL/key if needed; keep keys on the backend.

```sh
npm ci
npm run dev
```

Open [AdvDesk](http://127.0.0.1:3002). `npm start` builds and serves the production app. Development provides Vite hot reload and watched Express on the same loopback origin.

Type or speak, edit a statement, retry a failed reply, or resume the active chat after reload. Each message uses one model call with the conversation history. Change assistant behaviour in [`reply-prompt.md`](backend/features/conversation/reply-prompt.md).

## Code map

Follow the [guided reading order](docs/architecture/repository.md#reading-the-code). Modules have purpose comments and inline explanations at recovery and persistence boundaries.

- `frontend/src/pages/`: home and conversation screens.
- `frontend/src/features/workspace/`: browser state, requests, edits and recovery.
- `frontend/src/features/voice/`: browser speech recognition and playback.
- `backend/features/conversation/`: session API, conversation turn, prompt and gateway adapter.
- `db/intake-sessions.js`: conversation persistence and transcript history.
- `backend/tests/`, `db/tests/`, `frontend/tests/`: isolated regressions.
- `env/`: configuration templates and ignored local settings.
- `docs/plans/`: historical product/design references, not the current feature set.

## Checks

```sh
npm run build
npm run lint
npm test
npm run test:e2e
npm run test:e2e:dev
npm run check:llm  # Optional live provider call with fictional text
```

API tests need local sockets. Browser checks use Chrome on port 3019, mocked replies and an in-memory database. They do not assess live legal/conversational quality.

## Stored data

The app remains local-only. Working text/history survives server restarts in `db/data/intake.sqlite`, with 30-day session retention by default (configurable 1–90 days). The active browser chat is retained in session storage. Browser speech services and OmniRoute upstream providers may process conversation/audio remotely according to their own settings.

Existing database paths and environment names remain supported. Old intake results are no longer replayed. Previously stored matters and uploaded files are left on disk; the current app has no routes to upload, inspect or export them. Never publicly serve `db/` or commit private data or secrets.
