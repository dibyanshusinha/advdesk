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

A browser-only build of the same chat is published to <https://dibyanshusinha.github.io/advdesk/> whenever `main` changes. It needs no server: it uses the same prompt and turn logic (`reply-prompt.md`, `turn.js`), calls the model straight from the browser and keeps conversations there. You authorise a browser with one login key (**Access key** on the page), which decrypts the API key published with the page.

One-time setup:

1. Choose a login key. Any key works, but a long one is much safer: use one from your password manager, or run `npm run login-key`.
2. In the repository's **Settings → Secrets and variables → Actions**, add two repository secrets: `ADVDESK_PAGES_LOGIN_KEY` (that key) and `ADVDESK_PAGES_API_KEY` (a Gemini API key made for this page only).
3. In **Settings → Pages**, set **Source** to **GitHub Actions**.
4. Merge to `main`, or run the **Publish to GitHub Pages** workflow.

For another model, add the repository variables `ADVDESK_PAGES_MODEL` and, for Claude, `ADVDESK_PAGES_PROVIDER=claude`. After changing a secret or variable, run the workflow again.

- **Public:** the page, its code, the prompt and the encrypted API key. Anyone can download that and guess login keys against it without limit, so the encryption is only as strong as the login key.
- **Private:** the API key and login key. The API key is decrypted in memory and sent only to the model provider; the page's content security policy blocks every other site. "Keep this browser authorised" stores a decryption key that scripts cannot read out.
- **Not protected:** anyone who can use an authorised browser can chat and could extract the API key. Conversations are stored unencrypted in the browser, and **Unauthorise this browser** does not delete them; starting a new conversation does.
- **If the login key leaks or an authorised device is lost:** replace the API key as well as the login key, because old encrypted copies may have been saved. Set a spend cap on the Gemini project to limit the damage.

`npm run build:pages` builds the page into `frontend/dist-pages/`; `npm run seal:pages` adds the encrypted key from environment variables with the same names.

### In a private GitHub codespace

GitHub Codespaces can run the whole app behind your GitHub sign-in.

1. Open [Create codespace](https://codespaces.new/dibyanshusinha/advdesk), pick the branch, and fill in `ANTHROPIC_API_KEY` under the recommended secrets. For another provider, fill in the four `ADVDESK_` values instead. Never put a key in the repository.
2. Wait for the terminal to print `AdvDesk: https://…-3002.app.github.dev`, then open that address.

Keep port 3002 **private** in the Ports tab: AdvDesk has no login of its own, so a public port would let anyone who has the address use it and spend your model credits. The address works only while the codespace runs; it stops when idle, and opening it again from [your codespaces](https://github.com/codespaces) restarts the app. Conversations stay in the codespace until they expire or you delete it.

Type or speak, edit a statement, retry a failed reply, or resume the active chat after reload. A reply that was still being prepared when you reloaded is collected automatically. Each message uses one model call with the recent conversation, or a second one when the first draft breaks an interview rule (see `reply-review.js`). The model writes short private case notes before each reply, which are removed and not stored; very long conversations stay stored in full, and only the most recent part (`ADVDESK_MODEL_CONTEXT_CHARS`) is sent to the model. Change assistant behaviour in [`reply-prompt.md`](backend/features/conversation/reply-prompt.md).

### Matter for your advocate

**Prepare matter for your advocate**, under the message box, writes the whole conversation up as a brief: summary, what is urgent, people, events, evidence, points for the advocate and what is still to confirm. Check and correct it, then share it, copy it, or save it as a PDF with the shared photos. It includes facts that hurt your case as well as those that help, so send it only to your advocate. **What to send** starts with a short version, without names, photos or facts that could hurt you; choose the full matter once you trust the advocate. The brief stays in the browser tab and is removed when you start a new conversation. Its rules are in [`matter-prompt.md`](backend/features/conversation/matter-prompt.md).

**Choose an advocate**, under the finished brief, opens the advocate directory with the kind of case, the city and a short anonymous summary you can change. Nothing else from the matter goes there.

## Advocate directory

Clients and advocates use one site, at <http://127.0.0.1:3002>, with the same header on every page. Behind it, the directory has its own server and database, which `npm run dev` also starts. It has three sides:

- **Clients** reach it only from a prepared matter. They see the advocates who fit, send requests, and choose one who accepts; only then are contact details exchanged.
- **Advocates** sign up and answer requests through **Log in**, at <http://127.0.0.1:3002/advocates/>.
- **You** approve advocates, set boosts, follow requests and search everyone at <http://127.0.0.1:3003/admin/>, with an admin key.

Setup, free hosting and its rules are in [the directory guide](docs/architecture/advocate-directory.md).

## Code map

Follow the [guided reading order](docs/architecture/repository.md#reading-the-code). Modules have purpose comments and inline explanations at recovery and persistence boundaries.

- `frontend/src/pages/`: home, conversation and matter screens.
- `frontend/src/features/workspace/`: browser state, requests, edits and recovery.
- `frontend/src/features/voice/`: browser speech recognition and playback. The person picks English or Hindi, and can mix in words of the other; the choice sets what the app listens for, how replies are written and how they are spoken.
- `frontend/public/voice/`: AdvDesk's own voice, made on the person's device with no speech service. It is ported from Dibyanshu's Voice Studio (Pocket TTS). The first use downloads about 125 MB from Hugging Face, and about 200 MB more for Hindi; a reply waits for it, and nothing is ever read in the browser's own voice. Credits are in `NOTICES.txt` there.
- `frontend/src/browser/`: stand-in for the server in the GitHub Pages build.
- `backend/features/conversation/`: session API, conversation turn, matter brief, prompt and model adapters.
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
npm run test:e2e:directory # Advocate signup, approval and requests
npm run test:e2e:pages # The GitHub Pages build, with mocked model replies
npm run check:llm # Optional live model call with fictional text
npm run check:llm -- --replay # Print replies to a fictional interview, turn by turn
```

API tests need local sockets. Browser checks use Chrome on port 3019, mocked replies and an in-memory database. They do not assess live legal/conversational quality. GitHub Actions runs build, lint and unit/API tests on every push and pull request.

## Stored data

The app remains single-user: it listens on loopback only, reached from this computer or through your own private codespace port. Working text and history survive server restarts in `db/data/intake.sqlite`. A conversation is deleted 30 days after its last message by default (configurable 1–90 days), or immediately when you start a new conversation. The active browser chat is retained in session storage. Browser speech services and the model provider may process conversation/audio remotely according to their own settings.

The server only accepts assistant replies it generated itself (or, when continuing an expired conversation in a fresh session, replies imported from the browser copy, which are recorded as imported). Transcript history keeps the original text and every version before an edit or deletion.

Existing database paths and environment names remain supported. Old intake results are no longer replayed. Previously stored matters and uploaded files are left on disk; the current app has no routes to upload, inspect or export them. Never publicly serve `db/` or commit private data or secrets.
