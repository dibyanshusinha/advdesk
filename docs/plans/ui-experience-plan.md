# AdvDesk UI Experience Plan

**Date:** 11 October 2026  
**Status:** Proposed design; no application behavior changed.  
**Source of truth:** [End-to-end product blueprint](end-to-end-product-blueprint.md).  
**Scope:** Client, advocate and operations screens, interaction states, visual direction and delivery order.

## 1. Core design decision

Build the client experience around **a conversation and a persistent matter home**. The conversation helps the person explain, correct and understand. The matter home always explains what happened, what happens next, who is responsible and when an update is expected.

The first-time experience should feel like being guided through a service. Returning users should immediately see their actual next action. Voice remains available throughout the matter; it must not disappear after intake or become a floating chatbot disconnected from the record.

Use progressive disclosure: show the next decision prominently, with the complete story, evidence and professional detail available nearby. Keep review, sharing, scope agreement, payment and document approvals as distinct deliberate actions.

## 2. Existing UI and proposed changes

Source inspection, not a fresh live-browser verification, informs this comparison.

| Current surface | Proposed change |
| --- | --- |
| Public landing page with service/category entry points | Lead with “Talk to AdvDesk”; retain supporting service information below the main entry |
| Authenticated, three-step form intake | Guided conversation with guest continuity, visible transcript, evidence prompts and explicit review |
| Client dashboard with open/closed counts | Lead with resume, urgent actions and the latest meaningful update; put counts below the useful work |
| Matter page with a next-action banner and many tabs | Strengthen the existing banner into an actionable home; consolidate client navigation |
| Optional AI summary from the overview | Continuous conversation plus a dedicated, sourced legal-options experience |
| Existing documents, tasks, timeline, scope, payments and scheduling | Reuse these feature boundaries; extend their state handling and client presentation |
| Advocate invitation inbox and operations tools | Develop complete decision and exception workspaces with owners and response times |

Preserve existing matter history and authorization controls. Existing records without new structured fields should show an honest explanation and a supported next action, never invented history or a forced repeat interview.

## 3. Information architecture

### Client navigation

- **Home:** resume the current matter, urgent actions and upcoming commitments.
- **My matters:** active matters, saved drafts and closed history.
- **Updates:** actionable notification history, with direct links to the relevant record.
- **Account:** profile, language preference, notification preferences, privacy and support.

Inside a matter, the default is **Overview**. Secondary destinations are **Story & evidence**, **Legal options**, **Advocate**, **Work & appointments**, **Messages** and **Payments**. On mobile, put these in a labeled “Matter sections” control rather than seven horizontally scrolling tabs. Messages to an advocate or support must be visibly distinct from the AI conversation.

Offer “Talk about this matter” across sections and “Explain my progress” on Overview. Every conversation displays the selected matter; changing matters requires confirmation before recording new facts against a different one.

### Proposed route map

These are target routes, not assertions about existing endpoints. Detailed subviews must support refresh, browser back and notification deep links.

| Route | Purpose |
| --- | --- |
| `/` | Welcome and start conversation |
| `/new` | Consent and initial conversation; continue under protected guest-session access |
| `/signin` | Verify account and return to the exact interrupted context |
| `/dashboard`, `/matters`, `/updates`, `/profile` | Existing top-level destinations with revised client content |
| `/matters/:id` | Matter home |
| `/matters/:id/conversation` | Resume conversation and inspect transcript |
| `/matters/:id/review` | Editable review and deliberate submission |
| `/matters/:id/story` | Chronology, facts, evidence and professional brief |
| `/matters/:id/options` | Analysis, sources, alternatives and next action |
| `/matters/:id/advocate` | Shortlist, profile, sharing, invitation or assigned advocate, according to state |
| `/matters/:id/work` | Requests, approvals, work items and appointments |
| `/matters/:id/messages`, `/matters/:id/payments` | Attributable communications and financial records |
| `/matters/:id/outcome` | Result, remaining obligations and closure decisions |

## 4. Client screens and interactions

### A. Welcome and account continuity

**Headline:** “Tell us what happened.”  
**Supporting text:** “AdvDesk helps organize your story, understand your options and find an advocate when needed.”  
**Primary action:** “Talk to AdvDesk.”  
**Alternatives:** “Continue my matter,” “I have a document,” and “Use text instead.”

Explain the journey with three short steps: **Tell your story → Understand your options → Get help and follow progress**. This orientation is informational, not a compulsory onboarding carousel.

Before audio transmission, show the AI identity and a short processing explanation with a “Listen to this explanation” control. “Agree and start” precedes microphone access and streaming. Show the real temporary-draft retention policy; its duration remains a launch decision.

Ask for account verification when durable saving, sensitive uploads or sharing requires it. Preserve the current turn and intended action through verification. Support code paste/autofill, resend, failure and recovery; never ask users to speak an authentication code. The document-first entry follows the same consent and verification requirements and then joins the same conversation.

### B. Conversation workspace

Desktop: a broad conversation column and a narrower “What I have understood” panel. Mobile: conversation first, with an expandable summary and a bottom control bar.

Display one useful question at a time. Keep readable assistant text and the live transcript on screen. Use a restrained voice indicator beside an explicit state label: **Listening, Processing, Speaking, Paused, Reconnecting, Stopped**.

Persistent controls: microphone, pause/stop, text input, attach evidence and replay the last explanation. Suggested responses include “I don't know,” “Ask me later,” “Explain that” and “Correct something.” Voice interruption stops the current answer and prevents a stale answer from being displayed as current.

The summary panel gradually fills with the objective, people involved, key events and unresolved questions. Do not require a title or category before speaking. Show readiness as an explanation such as “We can review your story; the payment date is still uncertain,” never a percentage.

Finalized user turns have “Correct” actions. Interim transcription looks visibly provisional. Editing holds that statement stable while saving; late transcription must not overwrite it. Show saving/saved/failed with retry. An assistant turn offers “This seems incorrect,” which requests clarification instead of editing the assistant's historical words.

Confirmed turns survive interruption. Reconnection names the last saved point and makes any unsaved gap explicit. No automatic microphone restart after stop or sign-out. A denied microphone offers text and supported assistance without losing the matter.

### C. Guided evidence capture

Open an inline request card in the conversation, with a full-screen capture view on mobile when needed:

> “Do you have the payment receipt? It helps show the amount and payment date.”

Actions: **Take a photo**, **Choose a file**, **I don't have it**, **Later**, **I need help**. The app suggests a descriptive name and links the item to the relevant event. Users do not classify documents manually.

Show separate states: **Uploading → Received, checking file → Reading document → Ready to review**. Unsafe files remain unavailable; unreadable files offer a retake; duplicates offer an existing-document choice. Extraction shows proposed facts beside source page references. Conflicts display both accounts and ask for clarification. “Ready to review” must not imply legal authenticity or advocate acceptance.

### D. Review your matter

Use a dedicated page with manageable sections: title and objective, summary, parties, chronology, evidence and unresolved questions. Each section supports **Listen**, **Correct by voice** and **Edit**. A professional-brief preview is secondary.

Timeline events show their source and any uncertainty: user statement, document reference, disputed or approximate date. Structured edits preserve the original transcript and create a correction record. Show affected facts and any analysis that needs refreshing.

Primary action: **Submit matter**. Secondary action: **Save and leave**.

Confirmation copy: “Submit this version for analysis and next steps. This does not file a legal case, pay a fee or share your matter with an advocate.”

Submission waits for pending edits to save. On failure, keep the review intact and offer retry. On success, show the submitted version and time. Later edits create an amendment and visibly mark affected analysis as needing refresh.

### E. Understand your options

Lead with a plain-language recommended next action and **Listen to my options**. Below it, show why the route may fit, supporting evidence, missing information, alternatives and known versus estimated commitments.

Progressively disclose legal provisions and verified judgments. Each source includes its identity, link, relevant principle and limitations; judgment detail explains similarities and differences. Display the analyzed matter version and review status prominently: **AI-prepared**, **Needs refresh**, **Awaiting professional review** or **Reviewed by [advocate]**.

Actions: **Explain why**, **Show supporting evidence**, **Explain this judgment**, **Other options**. The next-step button depends on the recommendation: **Find an advocate**, **Gather this information** or a supported user action with a follow-up checkpoint.

Research pending, unavailable or insufficient must have distinct states. No verified precedent means an explicit explanation, not a fabricated result. A material uncertainty routes to professional review; it must not be disguised as completed research.

### F. Choose an advocate and approve sharing

Propose up to **five** genuine eligible profiles, showing a few initially on mobile. Each card includes practice fit, verified professional information, location, language, availability, indicative fee and what it includes. Explain the match without winning scores or guaranteed outcomes.

Profile detail includes qualifications relevant to the service, fee limitations and **Choose this advocate**. The sharing preview names the recipient, purpose, screening information, brief version and selected evidence. Explain what becomes accessible before and after conflict clearance. Deliberate authenticated **Send invitation** completes the action.

Fewer profiles show the real count. No supply offers the supported assistance route and honest service availability. Selection never broadcasts to multiple advocates.

### G. Invitation status and decision

Keep a single status page in the Advocate section, with recipient, sent time, decision deadline, shared-record snapshot and invitation history.

| State | Main message | Action |
| --- | --- | --- |
| Pending | “Waiting for a decision by [actual deadline].” | Cancel invitation; view what was shared |
| Clarification needed | Show the exact question and remaining decision window | Answer by voice/text or attach the requested item |
| Rejected | Show the respectful client-facing reason | Choose another advocate |
| Expired | “No response within the agreed window.” | Choose another advocate |
| Accepted | “Your request was accepted. Review the proposed work and charges.” | Review scope |
| Cancelled | Confirm cancellation and retained matter history | Choose another advocate |

Only one invitation can be active. Require cancellation or a completed decision before another send. Clarification keeps the invitation pending; repeated rejection and overdue decisions have a supported escalation path. Never automatically invite the next profile.

### H. Scope, agreement, payment and activation

Use separate steps within the same matter:

1. **Review proposed work:** inclusions, exclusions, itemized fees, expenses/taxes where applicable, cancellation terms, offer expiry, first action and expected start/update time. Offer spoken readback, clarification and decline.
2. **Agree to scope:** deliberate confirmation of the exact version. Changed terms require renewed agreement.
3. **Pay:** show the agreed total and supported payment method. Preserve the transaction context on return.
4. **Confirm activation:** show verified payment and the actual activation result, owner and first commitment.

“Payment processing” or “Checking payment” must not display “Work started.” An ambiguous attempt offers **Check payment status**, not another immediate payment prompt. Show failed, refund requested, refund pending and refunded separately. If payment arrives after the offer expires, show an owned reconciliation state and the next response time. Supported waivers or direct-payment arrangements must be explicit.

### I. Everyday matter home

Above the fold: title, stage, latest meaningful update with timestamp, next client action, next responsible person, next-update time and an upcoming commitment when present. Give **Explain my progress** a prominent position.

Example wireframe content below is illustrative, not live case data:

```text
Supplier payment issue                         Active work

Your next action
Your advocate needs the payment receipt to prepare the notice.
[ Upload receipt ]  [ I don't have it ]

Latest update                       Next responsibility
Document request received           You: provide receipt
[Recorded time]                     Advocate: review after receipt
                                    Next update: [agreed time]

[ Explain my progress ]

Upcoming appointment / agreed fees / important dates
Story & evidence · Legal options · Advocate · Work & appointments
Messages · Payments
```

When there is no client action, say “Nothing needed from you right now,” followed by the actual owner and commitment. An overdue update says “No update received; follow-up assigned” only after follow-up really has an owner. Avoid invented activity and overall case-completion percentages.

### J. Work, requests, approvals and appointments

Work items show deliverable, owner, prerequisite, expected date or next-update time and completion evidence. Group by **Needs you**, **With your advocate**, **Waiting on someone else** and **Completed**. Include overdue labels and real escalation actions.

Document requests explain why the item matters and which task it blocks. Show **Submitted**, **Processing**, **Ready for advocate review**, **Accepted** or **Replacement needed** separately. Unavailable evidence and extra-time requests become owned decisions; suppress obsolete upload reminders after submission.

Document approvals show the exact version, requested action and consequence. Draft approval, dispatch, filing, settlement and additional spending use separate confirmation language and records.

Bookable appointments show purpose, mode/venue, available slots, fees and preparation. A chosen slot is **Held** until confirmed; slot conflict returns to availability. Reschedule requests preserve the current appointment until replacement confirmation or explicit cancellation.

Court/authority dates show their source, attendance requirement and advocate instructions. Actions are **Acknowledge**, **I cannot attend** and **Ask for help**. There is no ordinary reschedule button. Missed or cancelled events show an owner and recovery action.

### K. Outcome and continued obligations

Show the original objective beside the actual result, supporting records, unresolved obligations, upcoming dates and financial position. Offer **Listen to outcome**, **Acknowledge**, **Disagree / ask a question**, authorized export and the appropriate continuation action.

Distinguish consultation completed, resolved, partially resolved, withdrawn, transferred and unresolved closure. Pause and transfer explain outstanding obligations and access changes. A court order alone does not mean the objective is achieved. Reopening preserves the earlier record.

## 5. Advocate and operations interfaces

### Advocate workspace

Use a denser desktop workspace, with mobile support for timely decisions and updates. Navigation: **Invitations**, **Active matters**, **Tasks & requests**, **Calendar**, **Payments**, **Profile & availability**.

Invitation detail follows screening → authorized brief/evidence → decision. Before clearance, show only approved screening material. Accept requires conflict clearance, eligibility, scope, fees and the first commitment. Reject requires a category and respectful explanation without exposing confidential conflict details. Clarification requires a specific question and bounded decision window. Expired invitations cannot be accepted.

Active matter views add professional brief, source inspection, legal review, working plan, requests, draft approvals and progress publishing. Private notes are explicitly labeled and separated from client-visible messages. Publishing a changed recommendation explains its difference from the AI assessment. A file arrival must lead to a visible sufficiency-review action.

### Operations workspace

Use owned queues: assisted intake, urgent issues, no supply/repeated rejection, overdue decisions, failed uploads, uncertain payments, stalled work, missed events, complaints and handovers.

Each row includes issue, matter reference, urgency, owner, next response time and last action. Detail provides permitted context, assignment, escalation and a factual client-update action. An exception closes only when there is a recorded resolution or accepted handover. Operations cannot publish professional legal conclusions on an advocate's behalf.

## 6. Visual and responsive direction

Retain the existing navy, blue and restrained gold brand palette in `frontend/src/styles/tokens.css`. Use white surfaces on a light neutral canvas, navy headings, blue primary actions and gold sparingly for brand detail. Use explicit status text with semantic colors and icons.

Proposed design tokens: 16–18 px client body text, 1.5–1.6 line height, 28–36 px page headings, 8 px spacing rhythm, 12–16 px card radii and at least 44 × 44 px interactive targets. Keep long explanations around 60–70 characters per line. These are design targets to verify in prototypes, not claims of present accessibility conformance.

Prefer plain cards, generous whitespace and readable document/timeline views. Use animation only to communicate a real recording or processing state, with reduced-motion support. Avoid decorative legal imagery competing with the user's next action.

| Layout | Behavior |
| --- | --- |
| Mobile, below 768 px | Single column; bottom navigation; persistent voice controls; full-screen review/capture when useful |
| Tablet, 768–1199 px | Main content plus optional collapsible context; no squeezed three-column views |
| Desktop, 1200 px and above | Compact navigation; main content; context panel for conversation or professional work |

Keep sticky controls above keyboard and safe areas, with enough page padding to avoid obscured content. Support 320 px widths, 200% zoom, keyboard navigation and screen readers. Announce finalized transcript turns without flooding live regions with interim tokens. Never steal scroll position while a user reviews earlier speech. Return focus correctly after dialogs and use explicit names on icon controls. Sensitive audio starts only on request.

Product language selection exposes only supported languages. English is the authoring language for this plan and examples; original speech and evidence retain their source language and provenance.

## 7. Reusable interaction components and state contracts

Design reusable components for the voice control bar, transcript turn/editor, captured-fact card, next-action card, source reference, evidence-processing card, timeline event, analysis route, advocate profile, invitation status, scope summary, payment status, request card, appointment card and outcome summary.

Every component specification must include loading, empty, ready, action pending, recoverable error, stale data and permission-limited states where applicable. Do not use success toasts as the only record of an important decision.

The UI must receive authoritative state, record version, allowed actions, owner, relevant deadline and last-event timestamp. Sensitive actions recheck current permissions/state on the server. A stale screen explains that the record changed and reloads the current offer/version; it never silently submits against superseded terms. Client-side button disabling is not the permission boundary.

Keep preparation, invitation, engagement, payment, evidence request, appointment and work states separate. Derive the visible next action from real dependencies and urgency. Deep links to completed or inaccessible actions show the current outcome or safe access explanation.

Notifications say what changed, why it matters, who acts next and when. The in-app inbox is the durable history. External alerts contain minimal detail and respect consent and quiet hours; never autoplay sensitive details or claim delivery without evidence.

## 8. Required exception designs

| Failure or exception | Required recovery |
| --- | --- |
| Microphone denied, voice service unavailable or lost network | Retain confirmed context; offer retry/text/supported assistance; identify unsaved content |
| Correction fails or conflicts with evidence | Preserve the edit, show both sources, retry or clarify; mark dependent analysis stale |
| Urgent concern during any step | Interrupt routine progression with verified assistance; preserve the matter |
| Unsafe/unreadable upload | Explain safe next action; no downstream use before permitted processing |
| Guest draft approaching expiry | Explain actual expiry and offer verification for durable saving |
| No advocate supply or repeated rejection | Keep the matter; show supported routing help with real ownership |
| Quote changed, invitation/offer expired or payment uncertain | Explain the precise state and required review/reconciliation; prevent duplicate action |
| Advocate unavailable after payment | Owned continuity, deadlines, replacement and financial treatment |
| Unavailable evidence or missed appointment | Record the obstacle and a professional/operations recovery action |
| Unresolved closure or disagreement | Keep obligations visible and provide continuation or review |

## 9. Design and implementation sequence

| Phase | Concrete design deliverables | Completion gate |
| --- | --- | --- |
| 1. Foundation and voice-to-matter | Responsive shell, welcome, consent, transcript, correction, guest verification and draft resume | A person can create and resume one matter without typing a narrative |
| 2. Evidence-to-understanding | Capture, processing, review/submit, chronology, analysis and source detail | Corrections propagate, submission is explicit and unsupported research fails visibly |
| 3. Advocate decision | Profile, sharing preview, invitation states, advocate screening/decision and routing exceptions | Rejection/expiry restores choice; one invitation; authorized information only |
| 4. Agreement-to-work | Scope, payment recovery, activation, matter home, work plan, requests and approvals | Verified payment and agreement precede paid work; uploads require sufficiency review |
| 5. Continuity and outcome | Scheduling, notification preferences, operations recovery, outcome and export | Fixed dates, missed commitments and unresolved obligations are handled honestly |

Build operations exception handling alongside each phase, not only at the end. Produce low-fidelity layouts first, then an interactive prototype of the main journey and its failures, then component/state specifications and implementation. No phase alone represents the complete public product.

The first prototype should exercise this full path: **talk → correct a misheard amount → attach evidence → review and submit → understand options → invite → receive rejection → choose another advocate → agree scope → confirm payment → answer a document request → hear progress**. Clearly label prototype data and simulated states.

Validate with mobile and desktop users, including people uncomfortable with lengthy reading. Ask them to explain what was submitted, who can see it, whether they have paid, whether work has started and what they must do next. Include keyboard/screen-reader use and voice/network failures. Check the blueprint's 19 required journey tests against the screen/state specifications before implementation sign-off.

## 10. Assumptions and unresolved decisions

- **Shortlist count:** section 8 of the blueprint specifies five, while section 19 still says ten. This proposal follows the detailed section and uses up to five; reconcile the blueprint before implementation.
- **Launch policies:** guest expiry, invitation windows, offer validity, supported languages/jurisdictions, providers, fee arrangements and staffed support hours remain open. UI examples must not invent live promises.
- **Legal research:** source panels require a validated research capability; visual design does not establish legal correctness.
- **Scope of this artifact:** this is the UI plan. Production code, live integrations, final visual mockups and user testing remain subsequent work.
