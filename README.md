# AdvDesk conversations

A local voice and text legal-support chat app. Replies come from Claude through the Anthropic API by default, or from any OpenAI-compatible model (OpenAI, a local Ollama or LM Studio, OpenRouter, a company gateway). The current version focuses on chat: no uploads, document examination, intake-completion checks, review screens, conclusions, matter library or exports.

## Run

Use Node.js 24.13+ and npm.

1. Copy `env/.env.example` to `env/.env`.
2. Give the server Claude credentials: run `ant auth login` once (browser sign-in to a Claude Console account), or set `ANTHROPIC_API_KEY` in `env/.env`. To use another model instead, set `ADVDESK_MODEL_PROVIDER=openai-compatible`, `ADVDESK_OPENAI_BASE_URL` and `ADVDESK_MODEL` (see [`env/README.md`](env/README.md)).
3. Start it:

```sh
npm ci
npm run dev
```

Open [AdvDesk](http://127.0.0.1:3002). `npm start` builds and serves the production app. Development provides Vite hot reload and watched Express on the same loopback origin. `npm run check:llm` sends one fictional message to confirm the model connection.

### Always on, from GitHub Pages

A browser-only build of the same chat is published to <https://dibyanshusinha.github.io/advdesk/> whenever `main` changes. It needs no server: it uses the same prompt and turn logic (`reply-prompt.md`, `turn.js`), calls Gemini or Claude straight from the browser with a key you enter on the page, and keeps conversations in that browser.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

- **Public:** the page, its code and the prompt. Anyone can open it, but they get no replies without their own key and cannot see your conversations.
- **Private to your browser:** your key and your conversations. The key goes only to the provider you pick; the page's content security policy blocks every other address.
- **Not protected:** anyone who can use your unlocked browser can use the key, and other pages published under the same `github.io` account share the same browser storage. Use a separate key with a spending limit, and delete it if a device is lost.

Never pass a key to this build, not even from GitHub secrets: whatever goes into a public page can be read. `npm run build:pages` builds it into `frontend/dist-pages/`.

### In a private GitHub codespace

GitHub Codespaces can run the whole app behind your GitHub sign-in.

1. Open [Create codespace](https://codespaces.new/dibyanshusinha/advdesk), pick the branch, and fill in `ANTHROPIC_API_KEY` under the recommended secrets. For another provider, fill in the four `ADVDESK_` values instead. Never put a key in the repository.
2. Wait for the terminal to print `AdvDesk: https://…-3002.app.github.dev`, then open that address.

Keep port 3002 **private** in the Ports tab: AdvDesk has no login of its own, so a public port would let anyone who has the address use it and spend your model credits. The address works only while the codespace runs; it stops when idle, and opening it again from [your codespaces](https://github.com/codespaces) restarts the app. Conversations stay in the codespace until they expire or you delete it.

Type or speak, edit a statement, retry a failed reply, or resume the active chat after reload. A reply that was still being prepared when you reloaded is collected automatically. Each message uses one model call with the recent conversation; very long conversations stay stored in full, and only the most recent part (`ADVDESK_MODEL_CONTEXT_CHARS`) is sent to the model. Change assistant behaviour in [`reply-prompt.md`](backend/features/conversation/reply-prompt.md).

## Code map

Follow the [guided reading order](docs/architecture/repository.md#reading-the-code). Modules have purpose comments and inline explanations at recovery and persistence boundaries.

- `frontend/src/pages/`: home and conversation screens.
- `frontend/src/features/workspace/`: browser state, requests, edits and recovery.
- `frontend/src/features/voice/`: browser speech recognition and playback.
- `frontend/src/browser/`: stand-in for the server in the GitHub Pages build.
- `backend/features/conversation/`: session API, conversation turn, prompt and model adapters.
- `db/intake-sessions.js`: conversation persistence and transcript history.
- `backend/tests/`, `db/tests/`, `frontend/tests/`: isolated regressions.
- `env/`: configuration templates and ignored local settings.
- `docs/plans/`: historical product/design references, not the current feature set.

## Checks

```sh
npm run build
npm run lint      # ESLint for all code plus a Prettier check
npm test
npm run test:e2e
npm run test:e2e:dev
npm run test:e2e:pages # The GitHub Pages build, with mocked model replies
npm run check:llm # Optional live model call with fictional text
```

API tests need local sockets. Browser checks use Chrome on port 3019, mocked replies and an in-memory database. They do not assess live legal/conversational quality. GitHub Actions runs build, lint and unit/API tests on every push and pull request.

## Stored data

The app remains single-user: it listens on loopback only, reached from this computer or through your own private codespace port. Working text and history survive server restarts in `db/data/intake.sqlite`. A conversation is deleted 30 days after its last message by default (configurable 1–90 days), or immediately when you start a new conversation. The active browser chat is retained in session storage. Browser speech services and the model provider may process conversation/audio remotely according to their own settings.

The server only accepts assistant replies it generated itself (or, when continuing an expired conversation in a fresh session, replies imported from the browser copy, which are recorded as imported). Transcript history keeps the original text and every version before an edit or deletion.

Existing database paths and environment names remain supported. Old intake results are no longer replayed. Previously stored matters and uploaded files are left on disk; the current app has no routes to upload, inspect or export them. Never publicly serve `db/` or commit private data or secrets.
