# AdvDesk — Voice-Led End-to-End Product Blueprint

**Updated:** 2 October 2026
**Status:** Planning specification; application behavior has not been changed.
**Direction:** Revised to incorporate the founder's voice-first intake, AI analysis, sequential advocate invitation, acceptance-before-payment and continuing case-management requirements. This revision replaces the previous parallel-feedback proposal.
**Related:** [Master plan](master-plan.md), [execution ledger](execution-plan.html), [architecture](../architecture/repository.md), [validation commands](../architecture/repository.md#commands).

## 1. Product promise and governing decisions

**Tell AdvDesk what happened. It listens, asks useful questions, builds your matter, explains your options, connects you with an appropriate advocate when needed, and keeps you informed through the work and outcome.**

A person must not need to read lengthy instructions, type a narrative, complete a legal questionnaire or know legal terminology to use the core journey. Voice is the primary interaction throughout, with simple visible controls and optional text/accessibility alternatives. The AI conducts the interview and maintains the structured record behind the conversation.

The AI introduces itself as an AI assistant, not as a licensed advocate. It organizes facts and prepares sourced analysis; the engaged advocate owns professional decisions and actions. Each AI conclusion is distinguishable from an advocate-reviewed conclusion.

Project collaboration, code, comments, specifications and authored documentation remain in English, even when the founder communicates in another language. Product language support is a separate capability: source evidence and user speech must not be mistranslated or overwritten merely to conform to authoring language. All examples in this specification are English.

### Fixed product decisions

- Start with an interactive spoken interview, not a form or a mandatory text box.
- Display the conversation as a live transcript; allow typed and spoken corrections and explicit matter review before submission.
- Create a draft matter during the initial conversation; do not wait for perfect information.
- Gather and organize evidence, then present a chronological account the user can hear and correct.
- Explain relevant law, reasoning, verified precedents, uncertainty and the recommended next step before asking the user to select an advocate.
- Offer relevant real advocates when professional help is the appropriate next step.
- Use one active invitation at a time for the main journey; a rejection or expiry returns the choice to the user without restarting intake.
- Require an advocate decision and a meaningful reason for rejection. Clarification is a temporary state, not an indefinite substitute for a decision.
- After acceptance, explain the agreed scope and charges; obtain user agreement and verified payment before the paid work starts.
- Continue to coordinate documents, tasks, appointments, approvals, notifications, progress and outcome in the same matter.

## 2. The complete journey

**Start talking → AI interview → draft matter → evidence collection → confirmed chronology → legal analysis and next-step explanation → advocate shortlist if needed → invitation → accept or reject → scope agreement and payment → active work → requests, appointments and progress → outcome and continued obligations.**

Rejection and expiry loop back to the shortlist. New evidence can loop back to analysis. A matter can proceed without an advocate when the supported next step is informational or a user action. Urgency can interrupt the normal journey. Pausing never discards the record.

| Stage | User experience | System responsibility | Exit condition |
| --- | --- | --- | --- |
| Welcome | Tap “Talk to AdvDesk” and hear a short introduction | Explain AI, microphone and processing consent | User deliberately starts the session |
| Interview | Speak naturally; answer one question at a time | Capture facts, detect gaps and urgency, create draft matter | Enough context for an initial brief, or assisted intake needed |
| Evidence | Photograph or attach what the AI requests | Scan, extract, index, link and flag unreadable evidence | Material evidence is organized; missing items are explicit |
| Confirm | Read or listen to the story in time order; edit by typing or speaking | Preserve sources and versioned corrections; preview the final matter | User explicitly submits the reviewed matter |
| Understand options | Hear what may apply and what to do next | Prepare grounded law/precedent analysis with uncertainty | User understands the proposed next step |
| Find advocate | Browse or hear relevant profiles and charges | Match eligible professionals and explain relevance | User selects an advocate and approves the sharing preview |
| Await decision | See/hear invitation status and response deadline | Notify advocate, track decision and expiry | Acceptance, reasoned rejection, cancellation or expiry |
| Pay and start | Hear scope/charges, agree and pay | Freeze agreement, verify payment, activate work | Agreed paid engagement is active |
| Work | Complete requests and receive progress explanations | Track ownership, deliverables, evidence and deadlines | Each milestone has a real result or an owned blocker |
| Attend | Select a valid slot, prepare and attend if needed | Coordinate availability, venue, reminders and changes | Attendance/outcome recorded or appointment recovered |
| Outcome | Understand the result and remaining work | Record achievement, obligations, balance and shared archive | Close, continue, enforce, transfer or pause explicitly |

## 3. Welcome, access and account continuity

### First screen

One primary action: **Talk to AdvDesk**. Also provide “Continue my matter,” “I have a document,” and an accessible text/assisted route. Avoid a wall of services, legal categories or sample matters.

The AI says: “I will listen and help organize what happened. You can pause, correct me, or ask me to explain anything.” Speak the short privacy/processing explanation and provide accessible detail. Microphone permission.

Use an expiring, opaque guest session for the initial authorized conversation. Keep its access credential protected; do not treat a guessable matter ID as permission. Save a limited private draft with an explicitly disclosed retention period. Explain when the draft is only temporary. Rate limits, upload limits and a purge job are part of this guest design.

When the user wants durable saving, sensitive uploads or advocate sharing, guide them through account verification. Use an accessible verification interface with paste/autofill and a supported assistance path. Do not require the user to dictate an authentication code into the AI conversation. Atomically attach the same guest matter to the verified account; no replayed interview or duplicate matter. Production account recovery must not depend on remembering a matter title.

The exact guest expiry is a launch policy to settle before implementation. Voice streaming already transmits data; processing consent must precede streaming, not appear only when saving later.

### Returning user

Offer “Continue where we stopped,” “Tell me the latest,” “What do I need to do?” and “Talk about a new problem.” Resume the right matter with a short recap. If several matters exist, confirm which one is being discussed before attaching new facts or evidence.

## 4. The AI interview

The assistant should resemble a patient intake interviewer in its questioning, while clearly identifying itself as AI.

1. Start broadly: “Tell me what happened.”
2. Let the person finish; allow interruptions and corrections naturally.
3. Reflect the important point: “You paid an advance and have not received the goods. Is that right?”
4. Ask the next useful missing question, one at a time.
5. Confirm critical names, amounts, dates, locations and the desired outcome.
6. Ask about documents and prior action when relevant.
7. Explain what has been captured and what remains uncertain.

The structured interview covers parties, events, locations, approximate/exact dates, obligations, loss or harm, desired result, prior communication, existing proceedings and time-sensitive concerns. Do not ask a fixed list when the user has already supplied the answers.

Example, fictional:

> User: “I paid a supplier, but nothing arrived.”
> AI: “What were you expecting to receive?”
> User answers.
> AI: “Do you remember when you paid? An approximate date is fine.”

Support “I don't know,” “Ask me later,” “Explain that,” “That is wrong,” “Go slower” and “Stop.” Never invent a date to complete a field. Confirm critical ambiguous speech; retain the original statement alongside its normalized interpretation.

### Draft creation and readiness

Create the matter once the problem is identifiable. Generate its title, summary and proposed classification automatically. Separate readiness states:

- **Draft:** the story is being captured.
- **Ready to summarize:** enough facts to explain the account back to the user.
- **Ready for provisional analysis:** material context is known; gaps and evidence limitations are visible.
- **Ready to invite:** shareable brief, required routing context, permissions and critical gaps are clear.

Readiness is category-aware and explainable, not an arbitrary completion percentage. Missing documents should not prevent seeking an advocate who can help obtain them. An urgent issue must not be delayed to finish a routine intake checklist.

### Voice reliability and accessibility

Show and announce listening, processing, speaking, paused, reconnecting and stopped states. Allow barge-in; stop audio and cancel stale responses when the user interrupts. Save confirmed turns durably, recover after interruption and avoid duplicate entries. Never keep recording after stop/sign-out or silently claim to hear audio when microphone access failed.

### Live transcript and corrections

Voice and text are synchronized views of the same conversation, not separate intake flows. Display user speech as it is transcribed and the assistant's responses as readable text. Clearly distinguish interim recognition from finalized turns; uncertain words can be highlighted for confirmation. Keep the transcript visible and scrollable without pulling users away from an earlier passage they are reviewing.

Users can select a finalized statement and edit it directly, or say a correction such as “The amount was 15,000, not 50,000.” Pause recognition updates for the statement being edited; incoming transcription or a late AI response must never overwrite the user's correction. Interim text becomes editable after finalization or an explicit pause. Resume the conversation from the corrected account without restarting intake.

Preserve the original transcription and correction history as distinct records. Editing a transcript corrects the user's account; it does not alter an original document or rewrite an assistant's legal explanation. Users can flag an assistant statement as incorrect and request clarification or regeneration. Show when a correction is saving, saved or failed, and offer retry without losing the edit.

Apply corrections to the proposed summary, facts and chronology. Identify affected analysis and mark it as needing refresh until regenerated or reviewed. If a changed amount/date conflicts with an uploaded document, show the discrepancy and ask for clarification rather than modifying the evidence. Versions prevent older background processing from restoring superseded information.

Use short spoken responses, plain words and a visible replay control. Read back consequences before sharing, spending or approving documents; ambiguous background speech cannot authorize them. Sensitive actions need deliberate, authenticated confirmation with accessible controls. Voice identity alone is not authentication.

For noisy environments or hearing/speech impairments, offer captions, text, simple buttons and assisted support. Human assistance should use a disclosed, supported service—not an invented callback promise. Test comprehension with low-literacy users, not only successful speech transcription.

## 5. Evidence collection without paperwork skills

The AI asks for one useful item and explains it:

> “Do you have a payment receipt? You can take a photo or choose a file. It helps show the amount and date.”

Open the relevant capture/upload action. Do not require filenames, document classifications or manual indexing. Users can say they do not have an item, need help finding it or will provide it later.

Processing: **capture → upload → quarantine/scan → extract/OCR → identify document → link facts/events → check ambiguity → propose inclusion**.

Preserve the original. Store extracted text, page/location references, dates, parties, amounts, language and links to relevant events. Detect unreadable images and duplicates. Guide a retake where possible. Do not silently overwrite conflicting evidence or infer that an allegation is proven because a document was uploaded.

A scanned or unsafe file remains unavailable for downstream sharing/AI until its processing policy permits it. The user hears “received, still processing,” not “verified.” Evidence quality and legal admissibility remain distinct.

Imported chats or screenshots retain available sender/date context. Upload date is not event date. Never assume access to the user's entire messaging account.

## 6. Chronological case presentation

Build one underlying record with three presentations:

- **Spoken account:** short narrative, event by event, with pause/correction controls.
- **Visual timeline:** dates, events, related evidence and disputed/missing points.
- **Professional brief:** structured detail with source references for the advocate.

Recommended brief order:

1. User objective and plain-language matter summary.
2. Parties and relationships.
3. Jurisdiction/location context, including uncertainty.
4. Chronology of events.
5. Evidence index linked to each event or claim.
6. Established account, allegations, disputes and contradictions, with source labels.
7. Missing documents/questions and their significance.
8. Existing notices, proceedings, orders and date concerns.
9. Provisional legal issues, routes and source-backed analysis.
10. Recommended next action and review requirements.

“Correct format” means a consistent sourced brief with category-specific additions; it does not mean that every problem is automatically converted into a valid court pleading.

Ask “Have I understood that correctly?” in manageable sections. Users can correct the story by speaking; they do not need to edit a table. Confirmation validates their account, not the truth of all allegations. Corrections create a new version and mark affected analysis or advice for refresh.

### Review and submit

Creating or autosaving a draft is not submission. After the interview, present a dedicated **Review your matter** step with the generated title, summary, parties, chronology, evidence references and unresolved questions. Let users edit these fields directly, return to the transcript, or make corrections by voice. Readback remains available so typing and reading are optional rather than prerequisites.

Reconcile edits made in either view: a direct matter edit updates the structured account with a user-correction source and leaves the original transcript intact. Show resulting changes and any contradictions requiring attention. Draft legal analysis may be prepared during intake, but final analysis must identify the submitted matter version and must not silently rely on superseded facts.

The user then deliberately chooses **Submit matter**. Explain that this finalizes the reviewed version for the next analysis/action stage; it does not file a legal case, pay a fee or share the matter with an advocate. Those remain separate explicit actions. Allow saving and leaving without submission. Do not submit merely because the user stops speaking or the AI decides there is enough information.

Submission waits for pending corrections to save and creates an immutable version snapshot. Prevent duplicate submissions on retry. Later corrections create an amendment/new version, refresh affected analysis and flag already-shared advice for review; they never silently replace the submitted or shared record.

## 7. Legal analysis, justification and precedents

The AI should provide a useful provisional assessment before advocate selection, including a proposed next course of action. Avoid replacing this with an empty “consult a lawyer” screen.

For each route, prepare:

| Component | Content |
| --- | --- |
| Issue | The legal question raised by the known facts |
| Relevant law | Act/provision, jurisdiction, applicable version and authoritative source |
| Justification | Which facts/evidence support the legal requirements |
| Weaknesses | Missing evidence, contradictions, exclusions and alternative interpretations |
| Precedents | Verified relevant judgments with court, date, citation and source |
| Relevance of precedent | The legal principle, factual similarity/difference and limits of relevance |
| Proposed next action | What to do, why, who should do it and required material |
| Alternatives | Other plausible routes, including reasons to wait, gather evidence or avoid proceedings |
| Timing/cost | Known commitments versus conditional estimates; unverified legal dates remain flagged |
| Review status | AI-prepared, incomplete, awaiting professional review or reviewed by a named advocate |

Explain the essentials aloud first: “Based on what you have told me, the next useful step appears to be … because …”. Offer “Explain why,” “Show the evidence,” “Tell me about similar judgments” and “What else could I do?” Detailed citations remain available without making lengthy legal reading mandatory.

Precedent handling must verify the judgment exists and supports the stated principle; consider jurisdiction, later treatment, appeal status where ascertainable, and whether the authority is binding or persuasive. Never claim a full subsequent-treatment check when the research source cannot support one. A superficially similar case is not proof of the same outcome. Say when no sufficiently relevant verified precedent is available.

Store public-facing justifications grounded in facts and sources, not an asserted exhaustive internal reasoning transcript. Source freshness, event date and amendments matter. The law corpus must be curated/licensed as appropriate, evaluated and versioned; a general-purpose language model alone is not the legal research layer.

Qualified professionals validate consequential legal conclusions, strategy and deadlines. No fabricated section numbers, case citations, winning percentages or assured outcomes. Route the user for human review when a material uncertainty cannot be resolved. If no advocate is needed for a supported informational/user action, provide that action and a follow-up checkpoint in the same matter.

## 8. Relevant advocates and user choice

Show up to 5 genuine eligible profiles if supply permits, with a manageable initial selection. The user can ask the AI to read a profile, explain its relevance, compare factual fields or move to the next option. No requirement to inspect a dense directory.

Profile content, subject to the approved professional-conduct design:

- Name and identity/professional verification scope and date.
- Relevant practice, territory/court coverage and service capability.
- Experience described factually; distinguish declared from supported claims.
- Communication languages, location and remote/in-person support.
- Availability and expected response window.
- Indicative charges and exactly what they include; final scope-dependent charges identified as such.
- Why this advocate is relevant and any unresolved fit limitation.

Eligibility uses professional status, specialty, jurisdiction, service, language and capacity before user preference ranking. No manufactured profiles, paid prominence or misleading success claims. Real client histories remain confidential. Fewer than 5 matches should show the real count and a supported assistance path.

## 9. Invitation, decision and return-to-user loop

### Send

The user selects one advocate. The AI summarizes who will receive the invitation, its purpose and what information will be shared. The user explicitly confirms. Send a notification and store a snapshot of the current brief version with the invitation.

Before conflicts clearance, access is limited to the approved screening material and necessary party identities. After clearance, allow only the user-authorized brief/evidence needed for the acceptance decision. Full ongoing workspace access follows the agreed engagement. Access stages must be explicit; do not make every invited advocate a permanent team member.

### Advocate response

The advocate reviews the request and must choose:

- **Accept:** confirm conflict clearance and current eligibility, state the service being accepted, fees, exclusions, first action and expected start/update time.
- **Reject:** choose a meaningful reason category and provide a respectful client-facing explanation.
- **Request clarification:** identify a specific missing item, with a decision deadline; this remains pending until accept/reject/expiry.

Rejection categories include capacity, unavailable location/service, practice mismatch, conflict, insufficient information to decide or a professionally explained inability to assist. A reason is required, but protected conflict details must not reveal another client's identity or confidential information. “Conflict of interest prevents me from accepting” can be the complete appropriate explanation.

### After rejection or expiry

Notify the user, explain the decision aloud on request and return the primary action to “Choose another advocate.” Preserve all intake, documents, analysis and invitation history. Use correctable rejection reasons to improve recommendations or gather missing information, with user confirmation where needed.

Expiry means “No response within the agreed window,” not a fabricated rejection. Release reserved capacity. An advocate cannot accept an expired/cancelled request or a request superseded by a new active engagement. Repeated rejection/no supply offers operations assistance rather than an endless retry loop.

The default is one active invitation at a time. The user may cancel a pending request before choosing another. No automatic broadcast or automatic next invitation. A second-opinion service can be added separately later; it is not a dependency of this core journey.

## 10. Acceptance, agreement, payment and activation

The user hears: “The advocate has accepted your request. Here is the work they will do, the charge and what happens after payment.”

Sequence:

1. Advocate accepts with a versioned scope and itemized charge.
2. User hears/reads inclusions, exclusions, professional fee, platform fee if applicable, expenses/taxes as applicable, cancellation terms and first action.
3. User explicitly agrees or requests clarification/declines.
4. User pays through the supported payment flow.
5. Backend confirms payment; a browser redirect alone is insufficient.
6. Engagement becomes active; both parties are notified and the first task/start commitment appears.

Acceptance must be visibly distinct from active paid work. The accepted offer has a disclosed validity window and capacity reservation. If the user declines or the offer expires, release the reservation and return to choice. Material quote changes require renewed agreement.

Keep payment states separate: awaiting payment, processing/uncertain, verified paid, failed, refund requested/pending/completed. Late payment after expiry needs reconciliation and an owned activation/refund decision; it must not automatically activate stale terms. Prevent duplicate charges and retain the same provider identifiers for ambiguous attempts.

There is no advocate charge for a rejected invitation. Additional work or fees need separate scope approval. A supported fee waiver or direct-payment arrangement must be explicit and auditable, not a hidden bypass. Do not claim escrow, automated payouts or split settlement without an implemented approved arrangement.

## 11. Active work: a shared action loop

After activation, the advocate validates the brief and provisional analysis, then publishes the working plan. If their view differs from the AI's, preserve both versions and explain the changed recommendation. The client should not be left wondering why the plan changed.

Each work item has a plain-language title, deliverable, owner, prerequisites, expected date or next-update date, cost/approval requirement and completion evidence.

The recurring loop is:

**Advocate acts → records result or request → user is informed → user acts if needed → advocate is notified → next work begins.**

The AI explains recorded activity; it does not invent progress because no update exists. Distinguish advocate working, awaiting user, awaiting payment, awaiting external authority and overdue. Display the next accountable person and update time in each state.

Examples of evidence-backed progress: review with published assessment; draft awaiting client approval; notice dispatched with its actual dispatch/service evidence; filing submitted with receipt; registration tracked separately; hearing update with order when available. Approval to draft does not automatically authorize dispatch, filing, settlement or new spending.

## 12. Document and information requests

An advocate request specifies the item, why it is needed, acceptable formats/examples, due date, priority and which action it blocks.

The user receives a simple message such as: “Your advocate needs the payment receipt before preparing the notice.” Opening it offers spoken guidance and a direct camera/upload action. Also provide “I don't have this,” “I need help” and “I need more time.”

Request lifecycle:

**Requested → user notified → submitted → processing → ready for advocate review → accepted**, or **replacement/clarification required**, **unavailable**, **withdrawn** or **overdue**.

Notify the advocate when a submission arrives and when it is safe/ready to review; these can be combined when processing is immediate. Never mark a request satisfied merely because a file arrived. The advocate accepts its sufficiency or states what is wrong. Automatically unblock dependent work only on the required acceptance event.

Attach the document to the existing request and timeline. Avoid duplicate reminders after submission, while keeping replacement requests actionable. Newly extracted facts update the brief as proposals; material changes trigger reviewed plan/analysis refresh.

## 13. Physical attendance and scheduling

First distinguish an appointment the parties control from an externally fixed date.

### Bookable consultation, office visit or meeting

The advocate records purpose, attendance requirement, duration, venue/remote mode, available slots, preparation checklist and any fee. The user can hear options and select a slot, including by voice with explicit confirmation.

Hold a chosen slot briefly, check conflicts transactionally and confirm to both parties. Show location/access instructions and required documents. Send reminders with safe notification content. Support request-to-reschedule, approval where needed, cancellation, no-show and fee consequences.

Do not discard the original appointment until the replacement is confirmed or explicitly cancelled. Block double booking, release expired holds and update both calendars/history. An advocate cancellation requires alternative slots or support follow-up.

### Court, authority or other fixed attendance

Show the actual source/confirmation of the date and the advocate's attendance instructions. The user can acknowledge, report inability to attend or ask for help. Do not offer a misleading “reschedule court” control: an inability-to-attend request goes to the advocate, and the existing date remains effective until an authorized change is confirmed.

Record attendance, notes and next action after the event. For every appointment, distinguish client presence required, advocate-only attendance and remote participation.

## 14. Notifications and background visibility

Notifications are generated by real events and commitments, with recipient access/consent checks and deduplication. Every item says **what changed, why it matters, who acts next and when**.

| Event | Notify | Action |
| --- | --- | --- |
| Brief/analysis ready | User | Listen, confirm or review options |
| Invitation sent | User confirmation; advocate request | Await decision / accept or reject |
| Clarification requested | User | Answer the exact question |
| Rejected or expired | User | Hear reason and choose another advocate |
| Accepted with charges | User | Review scope and pay |
| Payment confirmed | Both parties | Start agreed work |
| Evidence requested | User | Capture/upload or explain unavailability |
| Evidence submitted/ready | Advocate | Review sufficiency |
| Evidence accepted/replacement needed | User | Understand next work or fix submission |
| Milestone completed or plan changed | User | Hear update; approve if required |
| Appointment booked/changed | Affected participants | Confirm preparation and attendance |
| Due date approaching/overdue | Responsible person; operations if escalated | Act or resolve blocker |
| Outcome recorded | User | Confirm result and remaining obligations |

Keep a reliable in-app inbox as the source of notification history. External channels are opt-in, minimal-detail alerts with authenticated access. Do not expose a sensitive narrative on a lock screen or autoplay case details. Delivery claims must reflect the provider's actual signals.

Users choose channel and quiet hours. Send important actions promptly and group routine progress into a digest. Avoid repeated alerts for unchanged states. Each active matter still needs an agreed next-update time; when no new event occurs, the owner supplies a factual update or the missed commitment escalates. “No update received; follow-up assigned” is more honest than “Your advocate is working” without evidence.

## 15. The everyday matter home

Above the fold, show:

1. The matter title and current stage.
2. The latest meaningful update and when it happened.
3. “Your next action” or “Nothing needed from you right now.”
4. Who is responsible for the next work and the next update time.
5. Upcoming attendance, deadlines and agreed financial commitments.
6. A prominent “Explain my progress” voice control.

Secondary views: **Story & evidence · Legal options · Advocate · Work & appointments · Messages · Payments**. Present short spoken explanations and progressive detail instead of forcing users to understand many tabs. Returning users do not repeat intake.

An unfamiliar status must be explained in everyday language. Never use a fake percentage-complete indicator for a legal case whose remaining duration is unknown.

### Matter lifecycle labels

Use the following labels on the matter list and detail screen. Keep account approval, advocate engagement and court lifecycle as separate stored states. “Active” in the matter list means a real advocate has recorded a court filing for a matter in court; acceptance, payment, AI analysis and saving an account cannot activate it.

| Stored lifecycle state | User label | Required event |
| --- | --- | --- |
| `new` | New | Empty draft created |
| `draft_in_progress` | Draft in progress | User starts recording their account |
| `under_review` | Under review | Account confirmed for discussion/review; does not imply advocate review completed |
| `filed_in_court` | Filed in court | Actual advocate records filing, court and filing reference/evidence |
| `court_proceedings` | Court proceedings | Recorded court proceeding activity |
| `awaiting_judgment` | Awaiting judgment | Advocate records that judgment is pending |
| `judgment_delivered` | Judgment delivered | Advocate records judgment and its source |
| `appeal_in_progress` | Appeal in progress | Appeal commenced and linked to the original proceeding |
| `settled` | Settled | Recorded settlement/outcome agreed by the parties |
| `closed` | Closed | Explicit closure with outcome and outstanding obligations |

Appeal and closure are separate outcomes. Judgment delivery does not automatically close a matter. Group pre-court preparation and review under **Draft**. Group filed proceedings, pending/delivered judgments and appeals under **Active**, until a recorded settlement or closure. **Settled** requires an actual recorded settlement; **Closed** is a distinct outcome and does not imply settlement. Permit deletion of any matter that has never gone to court, including saved pre-court accounts and out-of-court settlements, with deliberate confirmation. Check persistent court history on the backend. Once a matter has gone to court, settlement, closure or returning to review must never restore deletion eligibility. Unknown court history must not grant deletion. Search the list by title, account text and current status; an empty search result must be distinguishable from an empty library or a loading failure.

The current local prototype derives New/Draft in progress from the saved conversation and records Under review on account approval. It renders stored later lifecycle states but does not yet provide advocate filing, court activity, judgment, appeal or closure transitions. Never fabricate those transitions from elapsed time or intake completeness.

## 16. Advocate and operations responsibilities

Advocates need an invitation queue with decision deadlines, conflict screening, brief/evidence access, required rejection reasons, quote/acceptance controls, active matters, requests, appointments, drafts, approvals and attributable progress updates. Capacity reservations must reflect pending/accepted offers and release on expiry/rejection.

Operations needs owned queues for unfinished intake needing assistance, urgent issues, no supply, repeated rejection, overdue decisions, failed uploads, uncertain payments, stalled work, missed appointments, complaints and handovers. Each exception has a responsible person and next response time. Operations coordinates service and cannot impersonate an advocate or silently publish legal conclusions.

Set response targets only with verified staffing and advocate participation. Publish support hours and real urgent escalation arrangements. If deadlines approach, escalate rather than repeatedly issuing routine reminders.

## 17. Closure, replacement and other exceptions

| Situation | Required behavior |
| --- | --- |
| Voice/AI unavailable | Preserve confirmed conversation; offer retry or accessible assisted/text route without forcing paperwork |
| Critical fact unknown | Mark it unknown, explain impact, request professional assistance if needed |
| Urgent danger or time-sensitive concern | Interrupt routine intake/matching; route to verified appropriate urgent assistance |
| No eligible advocate/repeated rejection | Preserve file, explain coverage gap, assign supported routing help |
| New facts undermine analysis | Version and flag conclusions; inform responsible advocate/user; refresh plan |
| Advocate unavailable after payment | Support owns continuity, deadlines, replacement and financial treatment |
| User cannot provide evidence | Advocate decides alternative evidence/next course; no perpetual upload reminder loop |
| Missed event | Record what happened, notify responsible parties, set recovery action |
| Order issued but objective unmet | Continue compliance/enforcement review; do not mark resolved automatically |
| Pause, withdrawal or transfer | Explain remaining dates/costs, change access deliberately, preserve/export authorized records |

Closure records the initial objective, result achieved, evidence, unresolved obligations, financial position and user acknowledgment or disagreement. Distinguish consultation completed, resolved, partially resolved, withdrawn, transferred and unresolved closure. Allow reopening or related proceedings without erasing history.

Provide a spoken closing summary and accessible export of authorized shared documents, chronology, advice, work and payments. Exclude private advocate/operations notes and restricted identity evidence. Explain retention/deletion handling. Downloaded recipient copies cannot be recalled merely by revoking platform access.

## 18. Data, permissions and orchestration

Keep the matter as the persistent root. Link conversation turns, facts, source references, evidence versions, chronology events, analyses, precedents, invitation decisions, scope/quote versions, engagement, payments, requests, appointments, tasks, notifications, exceptions and outcome.

Separate these state machines:

| Record | States |
| --- | --- |
| Matter preparation | Draft → gathering context/evidence → editable review → explicitly submitted version → analysis ready → ready for next action |
| Invitation | Pending → clarification pending → accepted; or rejected/cancelled/expired |
| Engagement | Accepted offer → user agreed → awaiting payment → active → completed/terminated; offer can lapse |
| Evidence request | Requested → submitted → processing → review needed → accepted; or replacement needed/unavailable/withdrawn |
| Appointment | Proposed/held → confirmed → completed; or reschedule requested/cancelled/no-show |
| Work item | Blocked → ready → in progress → approval/external wait → evidenced complete |
| Payment | Created → pending → verified capture/failed; refund lifecycle separate |

Legal proceeding stage is separate from all of these. Paid does not mean filed; uploaded does not mean accepted; advocate accepted does not mean work started. Derive the next action from dependencies, urgency and ownership instead of a free-text status alone.

Use durable jobs, idempotency, version checks and transactional capacity/slot/assignment checks. Maintain event history and notification outbox. Recheck permissions for every download, search, AI retrieval and background job. User approval of one invitation is not permission to share with another advocate.

Keep professional private notes, client-shared records and operations records separate. Uploaded content is untrusted data, never instructions granting tools access or permission to act.

## 19. Existing foundation and required changes

This assessment uses source inspection and existing documentation; tests and live providers were not re-verified for this planning revision.

| Existing foundation | Required evolution |
| --- | --- |
| Three-step form intake and category question lists | Persistent conversational voice interview with gap detection, readback and guest-to-account continuity |
| Optional post-creation narrative AI summary | Integrated extraction, evidence linking, chronology and separately evaluated legal/precedent research |
| Matter documents, tasks, updates and timeline | Spoken explanation, dependencies, document-request review lifecycle and evidence-backed progression |
| Three-candidate shortlist and one pending invitation | Up-to-ten eligible results, richer profiles, required rejection reasons and stronger user return loop |
| Conflict clearance, scope acceptance, quote/payment records | Explicit accepted-offer validity and agreement/payment/activation sequencing |
| Scheduling and notifications | Complete reschedule/attendance handling, distinction from fixed authority dates, event-driven actionable updates |
| Permissions, audit, persistence and payment reconciliation | Preserve these controls; extend them to voice, guest drafts, research and new workflow states |

Reuse the modular frontend/backend. A single-server SQLite deployment has different operational limits from managed multi-server storage; settle actual load/recovery requirements and migrate with tested reconciliation/rollback when needed. Do not turn a journey redesign into an unnecessary wholesale rewrite.

## 20. Delivery sequence and proof of completeness

| Phase | Deliverable | Acceptance evidence |
| --- | --- | --- |
| 1. Voice to matter | Consent, conversation, draft, account continuity, spoken corrections and recovery | Low-literacy users create and resume a matter without typing a narrative or filling a questionnaire |
| 2. Evidence to understanding | Guided capture, sources, chronology, readback, legal routes and verified precedents | Corrected facts propagate; unsupported legal claims and unreadable evidence fail visibly |
| 3. Advocate decision loop | Relevant profiles, sharing approval, invite, clarify, reasoned reject, expiry, accept | Real distinct advocate accounts receive only authorized information; user can try another without restarting |
| 4. Payment to real work | Agreed quote, reconciliation, activation, work plan, document requests and progress | Acceptance precedes payment; payment precedes paid activation; uploads produce the correct advocate action |
| 5. Attendance and continuity | Slots, safe rescheduling, reminders, exceptions, replacement and outcome | No double booking or fictitious court-date change; interrupted work has an owner and recovery path |
| 6. Production pilot | Verified supply, provider acceptance tests, legal/service review, scanning, backups and operations | Supported real journeys work without demo personas, fake payments or invented progress |

Supply onboarding, privacy/security and provider setup proceed alongside the product work. No phase alone is the complete public product. Estimates follow agreed screen/state contracts, staffing and provider readiness; these phases are not a promised calendar.

### Required journey tests

1. A non-technical user can speak, confirm, understand options and choose an advocate without a narrative form.
2. Connection loss, denied microphone and interrupted speech preserve confirmed context and offer a usable continuation.
3. Guest-to-account conversion neither duplicates nor exposes a matter.
4. Misheard amount/date is corrected verbally; chronology and affected legal analysis update visibly.
5. No fabricated provision/judgment passes source validation; precedent relevance/limitations are shown.
6. Rejection requires an appropriate reason; expiry does not fabricate a reason; both restore user action.
7. A former invitee cannot accept late or retain unauthorized evidence access.
8. Acceptance, user agreement, verified payment and active work occur in the correct order, including late/duplicate payment recovery.
9. Evidence arrival notifies the advocate; only sufficiency acceptance unblocks dependent work.
10. User reports unavailable evidence and gets a real next step, rather than an endless upload demand.
11. Two simultaneous bookings cannot confirm the same slot; rescheduling preserves the old booking until appropriately replaced/cancelled.
12. Fixed court/authority attendance cannot be rescheduled as an ordinary calendar slot.
13. Notifications reflect real events, respect permissions and avoid duplicate/stale reminders.
14. An overdue advocate action escalates; the AI does not invent background progress.
15. Closure reflects the actual user objective and remaining obligations.
16. Live speech appears as interim/final transcript text; users can inspect earlier turns without disruptive auto-scrolling.
17. Typed and spoken corrections update the matter consistently; late transcription or AI output cannot overwrite an edit, including after reconnection.
18. Users can edit the generated matter before submission, save without submitting, and submit once after pending edits are saved; submission alone never sends an advocate invitation or files a case.
19. Corrections preserve source evidence, expose contradictions and invalidate affected analysis; amendments retain the original submitted version.

Include human comprehension testing, professional evaluation of legal outputs, API permission/state tests, browser/mobile/voice failure tests and actual authorized provider-environment checks. Existing fixture tests cannot establish live delivery or legal correctness.

## 21. Why this journey meets the vision

- Conversation removes the requirement that users know what information belongs in a legal form.
- Spoken confirmation and chronology make the record understandable and correctable even when reading is difficult.
- Sourced legal analysis explains the proposed action before the user spends money.
- Relevant profiles preserve user choice; reasoned rejection and retry prevent a dead end.
- Acceptance, clear scope and verified payment establish when responsibility for paid work begins.
- Requests with reasons and acceptance states connect user evidence to real advocate action.
- Event-based updates explain both progress and waiting without fabricating activity.
- Bookable appointments and fixed authority dates follow different rules, matching real-world control.
- Outcome tracking keeps the service accountable after the introduction or consultation.

## 22. Remaining implementation decisions

These do not change the agreed journey: supported launch jurisdictions/services; spoken product-language coverage; AI/voice and authoritative research providers; temporary guest retention; profile/fee/engagement policy; actual invitation response and offer-validity windows; support staffing and notification channels.

The authored project remains English. Professional-conduct, privacy and payment arrangements must be checked against the actual launch implementation. Earlier source notes are in the master/execution plans; this revision specifies product behavior and does not claim to be a new legal opinion or a current-law audit.

**Next design artifact:** screen and voice-turn specifications for the journey above, including state transitions, approval language, exceptional states and acceptance criteria. Then implement the phases while preserving existing case history and controls.

### Intake engine implementation and release boundary

The corrected intake contracts and current release gates are maintained in [the intake engine specification](../architecture/intake-engine.md). The local implementation now persists accepted text and original evidence, preserves transcript revisions, checks concurrent/retried turns, tracks event-scoped requirements and supports intake-only confirmation/export. These changes do not establish public multi-user readiness, professionally validated coverage, real speech-provider reliability or production response speed. The engine remains loopback-only pending those acceptance gates.

The local intake now has a category-independent universal investigation layer, described in [the universal interview engine specification](../architecture/universal-interview-engine.md). It represents arbitrary events and sourced assertions, activates universal event objectives, and persists dynamically selected investigation branches. This is implemented structure, not evidence that every legal domain or live conversational scenario is professionally validated.
