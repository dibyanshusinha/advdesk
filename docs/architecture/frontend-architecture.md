# Conversation frontend

The React app has three screens: home, conversation and the matter brief. Shared components provide the toolbar, transcript, voice orb and dialogs for voice consent, corrections and revision conflicts.

`create-workspace.js` owns state/actions; `workspace-context.jsx` subscribes React to its immutable snapshots. `session.js` stores only the active chat and request/revision metadata in browser session storage. Preferences remain in local storage. The matter brief, with the person's corrections, is kept in the same snapshot and marked stale when their account changes; it can be shared, copied or printed to PDF. From there `shared/advocate-link.js` links to the separate [advocate directory](advocate-directory.md).

Typing and final speech enter the same `add()`/`respond()` flow. Interim speech remains provisional. Speech recognition rejects duplicate/late events; cancellation and local edit versions prevent obsolete responses from replacing current text. Reload recovers the active conversation, and server revision conflicts require a deliberate choice between saved and local text.

Development runs Vite on the same Express origin. Production serves the built frontend only. Browser regressions use mocked replies, an in-memory database and isolated Chrome contexts to cover typed turns, corrections, reload/retry, conflicts, resume, absent upload/review controls, mobile layout and voice lifecycle. See [the code walkthrough](repository.md#reading-the-code).
