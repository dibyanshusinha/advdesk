# Local staged conversational intake

Start `npm run dev:conversation` and open http://127.0.0.1:3002 in Chrome. Ollama must run with `qwen2.5vl:7b`, or set `ADVDESK_OLLAMA_MODEL`. The development server binds to loopback, restricts host/origin, and is the only application in this repository.

## Stages and source of truth

The flow is intake → evidence decision → working draft review → conclusion discussion → explicit final approval and local export. Opening review early never bypasses missing context. Unknown or declined answers are retained and satisfy the applicable topic; absence of an answer does not. The app validates the proposed next question against source-backed coverage and controls readiness.

The LLM extracts short exact user quotations into supported topics. Previous assistant assumptions are not sources. Valid prior answers survive model omissions; editing earlier sources invalidates their previous memory. Explicit negative witness answers are remembered; being alone does not establish that nobody witnessed an event. Generic travelling cannot establish riding or driving. Unknown statuses require source uncertainty. Unresolved source-backed clarifications interrupt routine questioning. The prompt is in `backend/features/conversation/interview-prompt.md`; topic coverage is in `topics.js`. There are accident, family, employment, property, transaction, criminal and universal pathways, plus grounded supplementary topics. This is category-aware coverage, not a guarantee that any local model has professional intake competence.

The working account includes an AI narrative with source references, groups source quotations by background, chronology, impact, evidence and objective and preserves the complete original user account. Original speech is never silently rewritten into a date, inferred mode of travel or desired remedy. Relative incident dates need calendar-date confirmation. Facts remain user allegations; an exact citation does not establish truth or semantic correctness. User review is essential.

Voice and typing share the same finalized text turns. Interim recognition is not stored as a final statement. Browser speech recognition may use a remote provider; local Whisper is not connected. TTS can be enabled for both routes. Hidden tabs pause capture while keeping text processing alive, and defer speech until visible. Thinking/listening/speaking wave levels are 0.25/0.6/0.8. Response time is bounded; reload resumes an unanswered text turn.

## Evidence

PNG, JPEG, WebP, PDF and text records can be uploaded (10 MB each, 25 MB total per temporary workspace). The original bytes are retained within the working account retention period. Plain text is extracted directly. Images can be examined by the local vision model; PDFs use an existing `pdftotext` binary (`PDFTOTEXT_PATH` can override). Scanned PDFs may remain unreadable. All extracted text and image observations are unverified. The app does not infer medical diagnosis, fault, identity, authenticity or legal effect. It does not provide production malware scanning or an evidence-admissibility determination. Uploads or examination invalidate review approval.

Working files, accepted text and approval state are retained in local SQLite and survive restarts. They expire 30 days after creation by default (configurable 1–90 days). Explicit discard deletes working state and source history. Browser copies persist independently until discarded or browser storage is cleared. Browser local storage keeps separate working text accounts and field edits so they can be resumed from Matters. This is durable working storage with retention, not a saved final matter. If the workspace expires, the app requests a new one and files must be reattached. Do not present this as durable account storage.

## Conclusions and research

The default conclusion is explicitly preliminary: it describes preparation choices, requirements and limits without fabricating verified legal routes, gains, costs or timeline ranges. Users can ask about those sections and revise the account before deciding whether to save.

Actual source-backed routes require a professionally reviewed, jurisdiction-specific JSON research pack. Set `ADVDESK_RESEARCH_PACK` to its path and `ADVDESK_RESEARCH_REVIEWED=true` only after review. The pack schema is in `conclusion.js`: jurisdiction, reviewer/date, applicable matter types and focuses (general, marriage_formation, relationship_breakdown, parenting or support), sources (id, title, URL, excerpt), and routes (name, purpose, potentialBenefit, requirements, costs, timeline, risks, sourceIds). Every route needs existing source IDs and explicit user confirmation of the pack jurisdiction. Packs are candidate route discussions, not automatic eligibility decisions. Their factual scope, freshness, provenance, costs and duration evidence need professional review. No real pack or legal research service is configured by this change.

## Final approval and saving

Draft approval produces the conclusion; it does not save a final matter. Final save requires the current approved account/version, an accepted conclusion and explicit acknowledgement if the conclusion is preliminary. Changed facts or uploads invalidate previous approval. Saving stores the approved matter and original files locally in db/data/preview-matters, makes it available in Matters, and downloads a ZIP containing `matter.json`, transcript, source fact suggestions, correction history, conclusion and original evidence. Nothing is filed, shared or sent to an advocate. The user-reviewed account takes precedence over pre-review extracted fact suggestions.

Production account persistence, guest-to-account continuity, permissions, provider-grade voice, professional legal research, evidence scanning and operational workflows remain separate implementation work.

## Validation

Run `npm test` (requires local socket permissions) and `npm run test:e2e` (isolated test server and headless Chrome; does not require the preview to be running). Browser regressions mock model responses and check completed voice turns, question topic memory and mobile navigation. API tests cover real approval gates. Live Ollama tests separately check extraction and questioning; deterministic fixtures do not establish legal correctness.

The mobile workspace has no top navigation. Its floating bottom menu contains New, Matters, Updates and Settings. New starts a separate working interview; Matters resumes working accounts and opens saved records. The menu hides on downward scrolling and while typing, and returns on upward scrolling or leaving the input. Updates reflect local saved matters; Settings controls spoken replies, motion and update indicators. This is a local preview, not account-synced storage.

## Revised intake engine

See [the corrected contracts and release criteria](../architecture/intake-engine.md). Intake-only confirmation/export, revision checks, retry safety, transcript history, separate event requirements, overlapping classifications, early urgency signals, explanations and pauses are implemented. “Ready” applies only to registered intake requirements and client review; assertions remain unverified. Public ownership/authorization, reviewed playbooks, real speech testing and provider performance remain release gates.
