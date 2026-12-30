# Conversation application architecture

AdvDesk currently provides typed and voice conversations only. It can write the conversation up as a matter brief for an advocate. Historical intake, evidence, review and saved-matter features have been removed from the running app.

## Reading the code

Follow one typed message in this order:

1. `frontend/src/main.jsx` mounts the app and workspace context. `app/App.jsx` composes home, conversation and chat dialogs.
2. `frontend/src/pages/ConversationPage.jsx` submits text to `add()` in `features/workspace/create-workspace.js`. Voice uses the same path through `features/voice/voice-controller.js`.
3. The workspace's `respond()` creates/resumes a server session and sends chat history through `shared/api.js`. It retains the request ID for safe retry.
4. `backend/server.js` starts Express. `backend/app.js` installs access checks, JSON parsing, conversation routes, frontend serving and error handling.
5. `backend/features/conversation/controller.js` checks request revisions, rejects assistant replies it did not generate, persists accepted text and calls `converse()`.
6. `conversation.js` picks the most recent turns that fit the context budget and sends them with `reply-prompt.md` through `model-provider.js`: Claude via the Anthropic SDK by default, or an OpenAI-compatible endpoint. The model writes private case notes and then the reply; `reply-review.js` removes the notes and checks the reply (stock opening, more than one question, markdown, length). A draft that fails is sent back once. Notes are neither stored nor returned.
7. The controller persists the reply and returns it. The browser displays it, optionally speaks it, and stays in the conversation screen.

## Ownership

| File/area | Responsibility |
| --- | --- |
| `reply-prompt.md` | How the assistant talks and helps. |
| `reply-review.js` | Separates case notes from the reply and checks the draft. |
| `matter-prompt.md`, `matter.js` | The matter brief for an advocate, written on request from the whole conversation. Returned by `POST /session/:id/matter` and not stored on the server. |
| `conversation.js` | Input bounds and one model response. |
| `controller.js` | HTTP sessions, revisions, retries, superseding, deletion and persistence. |
| `model-config.js`, `model-provider.js` | Backend-only provider, model and credentials; Claude and OpenAI-compatible adapters; failure classification. |
| `db/intake-sessions.js` | SQLite session state and original transcript revision history. |
| `create-workspace.js`, `session.js` | Browser state, recovery snapshots, edits and conflict handling. |
| `voice-controller.js` | Recognition, provisional/final speech, playback and cancellation. |
| `frontend/src/components/` | Chat, toolbar, dialogs and the voice canvas. |

A turn is one user or assistant message. A revision is the server's conversation version. Request IDs distinguish retrying the same text from submitting new text. These checks prevent duplicate replies and lost edits; they are not intake/fact verification.

## Recovery and data

Accepted user text is saved before inference. A reply keeps being prepared if the browser disconnects; a reload resends the same request ID and receives that reply. A new message from the same tab supersedes its last unanswered request (the server cancels it). Failed replies can retry the same request/revision. A stale tab must compare saved and local text before proceeding. Late responses cannot replace a different conversation. Expired sessions can continue from retained browser text in a fresh session; replies brought over that way are recorded as imported. Starting a new conversation deletes the previous one. Expiry is measured from the last message.

The existing SQLite path and `ADVDESK_INTAKE_DATABASE` / `ADVDESK_INTAKE_RETENTION_DAYS` names remain for compatibility. Transcript history stores the first version and the full transcript before each edit or deletion, not a copy per message. Existing files/matters are not deleted. The store can still read old upload bytes, but no upload, examination, review, save or export endpoint is mounted.

## Serving and configuration

Only `frontend/dist/` is publicly served in production; Vite middleware serves development assets. Loopback host/origin checks run before routes. Keep `db/`, source and `env/.env` private. Process environment overrides `env/.env`; Vite exposes only explicitly public `VITE_*` values.

Run build, lint, unit/API and browser checks from the root. Production and development browser checks both use port 3019 and run sequentially. Live connectivity is optional through `npm run check:llm` and uses fictional text only.
