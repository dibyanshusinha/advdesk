# AdvDesk — YC Application Draft

> **Working positioning:** The front door for every legal problem.  
> **Category:** Legal problem resolution network / operating system for legal problems.  
> **Consumer promise:** Legal problems, handled.  
> **Domain:** AdvDesk.com  
> **Secondary domain:** LawClause.com  
> **Target batch:** Winter 2027

---

## Core YC Narrative

**AdvDesk is the front door for legal problems.**

Today, when someone in India has a legal problem, they usually have to figure out what kind of lawyer they need, find someone through referrals or directories, negotiate an opaque fee, send documents over WhatsApp, repeatedly ask for status updates, and manage the process themselves.

AdvDesk turns that fragmented experience into one workflow.

A user tells AdvDesk what happened. The software structures the matter, collects the right facts and documents, identifies the likely legal pathway, coordinates an appropriate independent advocate when licensed professional work is required, manages payments and workflow, and keeps the matter organized through resolution.

AdvDesk is not just a lawyer marketplace. The long-term goal is to own the **demand, transaction, and resolution network** around legal problems.

The same matter infrastructure will also power an **AI copilot for advocates**, helping them prepare and work on cases and, where appropriate and legally permissible, providing real-time assistance during conferences, hearings, or arguments using the full context of the matter.

The central thesis is:

> **People do not primarily want a lawyer. They want their legal problem resolved.**

---

# Founder

## Who writes code, or does other technical work on your product? Was any of it done by a non-founder? Please explain.

**Draft answer**

I write the product and make the technical and architectural decisions myself.

I have 10+ years of software engineering experience across distributed systems, backend and frontend engineering, cloud infrastructure, APIs, event-driven architecture, and AI-enabled applications. My experience includes Node.js, Python/FastAPI, Java/Spring Boot, React, Kafka, Kubernetes, AWS/GCP, Terraform, API gateways, observability, and modern AI tooling.

I plan to build the initial AdvDesk product myself, using AI coding tools to move faster. No non-founder has built any of the product so far.

**Needs confirmation before submission**
- Confirm whether any contractor/freelancer/designer has contributed code, designs, research, or prototypes.
- Replace "plan to build" with concrete shipped components as soon as development starts.

---

## Are you looking for a cofounder?

**Recommended answer**

No. I am currently building as a solo founder.

I am open to meeting an exceptional cofounder if I find someone who materially increases the probability of building the company, particularly someone with deep experience in Indian legal practice or consumer legal operations, but I am not waiting for a cofounder to start.

**Why this framing:** Do not sound blocked by the absence of a lawyer cofounder. YC should see that the company gets built regardless.

---

# Company

## Company name

**AdvDesk**

Website: **AdvDesk.com**

LawClause.com is also owned and may be used for a future product, content property, or redirected to AdvDesk.

---

## Describe what your company does in 50 characters or less.

### Recommended

**The operating system for legal problems**

Alternative:

**One place to resolve any legal problem**

> Verify YC's exact character counter when pasting.

---

## What is your company going to make? Please describe your product and what it does or will do.

**Draft answer**

AdvDesk is the front door for legal problems.

A user tells us what happened instead of first having to figure out which type of lawyer they need. AdvDesk structures the matter, collects the relevant facts and documents, helps determine the next steps, coordinates an appropriate independent advocate when professional legal work is required, manages the workflow and payments, and keeps the entire matter organized through resolution.

For example, someone can say, "My builder took 90% of the payment but has delayed possession for three years." AdvDesk turns that into a structured matter: it gathers the agreement and payment records, builds a chronology, identifies missing information, routes the matter to an appropriate advocate, tracks documents and deadlines, provides transparent payment information, and keeps the client informed.

We are also building an advocate-side AI copilot that uses the full context of an AdvDesk matter to assist with preparation, document analysis, research, argument structure, and eventually real-time assistance during legal proceedings where permitted.

The long-term product is a legal problem resolution network: software orchestrates the process, while licensed advocates perform the portions that legally and professionally require advocates.

---

## Where do you live now, and where would the company be based after YC?

**Draft answer — confirm city**

I currently live in India.

After YC, I would keep AdvDesk focused operationally on India because that is the initial market, while spending whatever time is useful in San Francisco for YC, fundraising, recruiting, partnerships, and building the company.

The company can have a US parent structure if that becomes useful for fundraising while operating the India business through an Indian entity.

**TBD:** Add current city.

---

## Explain your decision regarding location.

**Draft answer**

India is the initial market because the problem is particularly visible here: legal discovery is heavily referral-driven, pricing is opaque, case communication is fragmented across calls and WhatsApp, and clients often have little visibility into what happens after they engage a lawyer.

The regulated work must also be performed by advocates who are enrolled and able to practise in the relevant Indian jurisdiction, so building the supply network and legal operations close to the Indian market matters.

At the same time, I want AdvDesk to be built as a global technology company. YC and San Francisco would be useful for access to talent, capital, other AI founders, and companies building the underlying AI infrastructure we can integrate.

---

# Progress

## How far along are you?

**Current honest draft**

AdvDesk is at the pre-product / design stage.

I have defined the core model: the consumer starts with the legal problem rather than a lawyer profile; AdvDesk creates a persistent matter, structures intake and documents, coordinates the relevant advocate, handles workflow and payment transparency, and stays with the matter through resolution.

I have also worked through the initial regulatory model for separating the technology/platform layer from the independent advocate-client professional relationship, and I own AdvDesk.com and LawClause.com.

The next milestone is the first usable product focused on one narrow, repeatable legal problem rather than launching every legal category at once.

**Important:** This answer should change aggressively before submitting. A working demo + even 5 real test matters would make the application much stronger.

---

## How long have each of you been working on this? How much of that has been full-time? Please explain.

**TBD — founder must supply exact dates.**

### Suggested structure

I started seriously working on AdvDesk in **[MONTH 2026]**. So far I have spent approximately **[X weeks/months]** on customer/problem research, regulatory research, product architecture, competitive analysis, branding, and product design.

I have been working on it **[part-time/full-time]** because **[brief reason]**.

I intend to work on AdvDesk full-time **[now / starting DATE / if accepted into YC]**.

### YC note

Do not inflate this. Exact dates and a straightforward explanation are better than trying to make the project sound older than it is.

---

## What tech stack are you using, or planning to use, to build this product? Include AI models and AI coding tools you use.

**Draft answer**

The initial product will be a web application with a JavaScript/React frontend and a JavaScript/Node.js and/or Python/FastAPI backend. I expect to use PostgreSQL for transactional data, object storage for case documents, and a vector/search layer for matter-specific retrieval. Infrastructure will be containerized and deployed on AWS or GCP.

The core data model is the **matter**: parties, facts, documents, chronology, deadlines, communications, payments, advocate assignments, procedural state, and outcomes.

For AI, I plan to use frontier models through APIs initially rather than train a foundation model. Models will be selected by task: document extraction, matter classification, summarization, drafting assistance, retrieval, speech/transcription, and agentic workflows. I will use structured retrieval over matter documents and Indian legal sources, with human review for professional legal work.

For the advocate copilot, the architecture will eventually include low-latency speech-to-text, matter-context retrieval, legal-document retrieval, an LLM reasoning layer, and a private real-time interface that surfaces relevant facts, authorities, contradictions, and suggested argument structure to the advocate.

I use AI coding tools heavily for implementation, code review, testing, and iteration, while making the architecture and product decisions myself.

**Before submission add exact current tools**, for example:
- Cursor / Codex / Claude Code / GitHub Copilot
- OpenAI model names actually being used
- transcription model/provider actually being used
- hosting provider actually being used

YC will prefer the real stack over a long speculative stack.

---

# Users and Launch

## Are people using your product?

**Current answer**

No. The product is not yet publicly usable.

**Better answer to earn before submission**

We have **[N]** users / pilot matters using the first workflow, including **[N] advocates** and **[N] clients**.

---

## When will you have a version people can use?

**Proposed answer**

I am targeting the first usable version within the next few weeks. It will intentionally cover one narrow legal workflow end-to-end rather than being a broad lawyer directory.

**TBD:** Replace with an exact date and ideally ship before submitting the application.

---

## Do you have revenue?

**Current answer**

No.

**Do not over-explain.**

---

# Previous Applications / Programs

## If you are applying with the same idea as a previous batch, did anything change? If you applied with a different idea, why did you pivot and what did you learn from the last idea?

**TBD**

If this is your first YC application:

> This is my first YC application.

If you previously applied to YC, we need the exact previous idea/batch before finalizing this answer.

---

## If you have already participated or committed to participate in an incubator, accelerator or pre-accelerator program, please tell us about it.

**TBD**

Recommended answer if none:

> No.

---

# Idea

## Why did you pick this idea to work on? Do you have domain expertise in this area? How do you know people need what you're making?

**Recommended draft**

I picked this because getting legal help is still organized around finding a lawyer rather than resolving a problem.

A person with a legal issue is expected to diagnose their own problem, figure out what type of lawyer they need, find one through referrals or directories, negotiate an opaque fee, repeatedly send the same information and documents, and then manage the process through calls and WhatsApp. The client has very little infrastructure around the matter.

My domain expertise is primarily technical rather than legal. I have 10+ years of experience building software systems, including distributed systems, APIs, cloud infrastructure, frontend products, and AI-enabled workflows. That makes me particularly interested in the parts of legal services that are coordination and information problems rather than regulated legal judgment.

I do not believe the opportunity is "AI replaces lawyers." The insight is that software can orchestrate everything around the professional work: intake, facts, documents, chronology, routing, workflow, communication, payments, status, and eventually a large amount of preparation.

The legal profession remains responsible for the work that legally and professionally requires advocates.

**Evidence we need to add before submission**

This answer becomes dramatically stronger with direct evidence. Before applying, interview:
- 20–30 people who dealt with a serious legal issue in the last 2 years.
- 15–20 practising advocates.
- Several SMEs or companies that manage repeated legal matters.

Add 2–3 concrete observations that surprised you.

YC cares much more about evidence from users than a generic statement that India's legal market is inefficient.

---

# Competition

## Who are your competitors? What do you understand about your business that they don't?

**Recommended draft**

The closest competitors fall into three groups.

Lawyer discovery platforms such as LawRato and general directories help users find lawyers, but the transaction usually ends with the introduction.

Legal-service companies such as Vakilsearch productize specific legal and compliance services but do not own the complete lifecycle of arbitrary legal problems.

AI legal companies such as Harvey and NYAI make lawyers substantially more productive, but they primarily start after a lawyer or legal team already has the matter.

We start one layer earlier.

Our core insight is that the lawyer should not be the primary object in the product. The **legal matter** should be.

People do not primarily want to discover lawyers; they want legal problems resolved. AdvDesk starts when the problem occurs, structures it into a persistent matter, coordinates the appropriate professional, owns the workflow and transaction infrastructure around it, and stays with the matter through resolution.

This also creates a data asset competitors do not naturally get: the relationship between the original problem, facts, documents, procedural pathway, professional work, cost, time, and eventual outcome.

Our long-term moat is therefore not an AI model or a directory of lawyers. It is the **resolution network and matter graph** created by operating the full workflow.

### Internal strategy language — not necessarily paste into YC

**More demand**
→ more matters  
→ better advocate utilization  
→ better advocate participation  
→ better geographic/practice coverage  
→ better routing and data  
→ better client experience  
→ more demand.

The advocate-side copilot adds another loop:

**More matters**
→ better contextual tools for advocates  
→ advocates work more efficiently on AdvDesk  
→ better service / capacity  
→ more advocates and matters on AdvDesk.

---

# Business Model

## How do or will you make money? How much could you make?

**Recommended draft**

Clients will pay AdvDesk for the software, workflow, coordination, administration, and transaction infrastructure around their legal matter. The professional legal fee paid to an independent advocate will be separately identified and handled in a structure compliant with Indian professional-conduct rules.

Over time there are three potential revenue streams:

1. Per-matter platform and service revenue from consumers and businesses.
2. Software subscriptions for advocates using AdvDesk's matter and AI tools.
3. Enterprise legal-operations software and workflow revenue for businesses managing large numbers of legal matters.

As a simple bottom-up illustration, 1 million matters per year with ₹4,000 of average AdvDesk revenue per matter would be ₹400 crore (~$48M) in annual platform revenue before advocate software or enterprise revenue.

India alone has enough legal problems to support a very large company. If AdvDesk becomes the default entry point and operating infrastructure for legal issues, the model can expand to other jurisdictions over time.

### Important regulatory note for ourselves

Do **not** pitch the business model as:

> "We take 20% of lawyers' fees."

The model should preserve a clear distinction between:
- AdvDesk's platform/service revenue, and
- the advocate's regulated professional remuneration.

The exact payment and contracting architecture should be validated by specialist Indian counsel before launch.

---

# Other Ideas

## If you had any other ideas you considered applying with, please list them.

**Recommended draft**

1. **Real-time AI copilot for advocates.** A matter-aware assistant that understands the case file and assists the advocate with preparation, document retrieval, contradictions, authorities, and eventually real-time argument support.

2. **AI-native interactive learning system.** A voice-first Socratic learning platform that adapts to the learner, uses interactive visual environments, and advances only after demonstrated mastery.

3. **Private real-time conversation copilot.** A desktop assistant that understands the user's goals and context and provides private real-time guidance during important professional conversations.

### YC strategy

List these briefly. The first is close enough to AdvDesk that YC may view it as a product wedge rather than a separate company—which is useful.

---

# Legal Entity and Equity

## Have you formed ANY legal entity yet?

**TBD — confirm.**

If not:

> No.

If you already have any proprietorship, LLP, Pvt Ltd, US entity, or entity intended to own AdvDesk/IP, we need to disclose it accurately.

---

## If you have not formed the company yet, describe the planned equity ownership breakdown among the founders, employees and any other proposed stockholders.

**Recommended answer if solo and no equity promised**

I am the sole founder and CEO. I currently plan to own 100% of the founder equity before any financing or employee option pool is created. No equity has been promised to employees, contractors, advisors, or other stockholders.

**Founder**
- Founder/CEO — 100%

This would of course be diluted by YC financing, future investors, and an employee option pool as the company grows.

---

# Fundraising

## Have you taken any investment yet?

**TBD**

If none:

> No.

---

## Are you currently fundraising?

**Recommended if true**

No. I am focused on building the product and talking to users.

If you actually are speaking to investors or actively seeking capital, answer truthfully instead.

---

# Why YC

## What convinced you to apply to Y Combinator? Did someone encourage you to apply? Have you been to any YC events?

**Draft answer**

I have followed YC companies and YC's writing for years. The thing I find most useful about YC is the insistence on building something people want, talking to users, moving quickly, and expressing the business in very simple terms.

AdvDesk is ambitious but needs to begin with a narrow wedge and real users. YC is unusually good at forcing founders to strip away the broad vision, ship the smallest version that proves the insight, and grow from there.

No one specifically encouraged me to apply **[confirm]**, and I have not attended a YC event **[confirm]**.

### Make this personal before submission

This is currently too generic. Add the actual YC essay/video/company that made you pay attention, or a specific YC founder you followed. One concrete detail will be better than praise for YC.

---

## How did you hear about Y Combinator?

**TBD — choose the truthful answer.**

Possible concise answer:

> I have known about YC for years through its startup essays, Hacker News, YC companies, founder interviews, and Startup School content.

---

# Batch Preference

## What batch do you want to apply for?

**Recommended**

**Winter 2027**

As of September 10, 2026, YC is accepting applications for the Winter 2027 batch, which runs January–March 2027 in San Francisco. The current on-time application deadline is November 2, 2026 at 8:00 PM PT.

---

# Recommended YC One-Liners

## Best overall

> **AdvDesk is the operating system for legal problems.**

## Consumer-facing

> **The front door for every legal problem.**

## Product promise

> **Legal problems, handled.**

## 1-sentence company description

> **AdvDesk helps people resolve legal problems end-to-end by using software to structure and manage the matter and bringing in independent advocates for the work that requires licensed professionals.**

## 2-sentence YC version

> **When people have a legal problem, they should not have to figure out which lawyer they need and manage the process themselves. AdvDesk turns the problem into a structured matter, coordinates the appropriate advocate, and manages the workflow, documents, payments, and resolution in one place.**

---

# What NOT to Say in the YC Application

Avoid phrases that sound impressive but obscure the product:

- "AI-powered legal ecosystem"
- "Revolutionizing access to justice"
- "End-to-end legal-tech marketplace"
- "Democratizing legal services with cutting-edge AI"
- "We are Uber/Practo for lawyers"

Also avoid spending too much application space on regulation. The regulatory structure matters operationally, but YC first needs to understand why users desperately want the product.

Instead, explain concrete behavior:

> "A person tells us their builder delayed possession. We gather the agreement and payment records, structure the matter, bring in the appropriate advocate, manage the payment and workflow, and keep the client updated until the matter is resolved."

---

# The Wedge I Recommend Before Applying

Do **not** launch with "every legal problem."

The vision can be every legal problem, but the first product should dominate one repetitive, painful category.

Selection criteria:

1. High frequency.
2. Users have obvious pain.
3. Existing experience is poor.
4. Matter can be standardized substantially.
5. Customers are willing to pay.
6. Resolution has measurable milestones.
7. Lawyers exist with enough available capacity.
8. Customer acquisition can be tested cheaply.
9. Regulatory structure is manageable.
10. Software can materially improve the experience.

Potential starting categories to investigate:

- Builder / RERA disputes.
- Consumer disputes.
- Security-deposit / landlord-tenant disputes.
- Cheque bounce / small-business recovery.
- Employment compensation / termination disputes.
- Legal notice response workflows.

We should select the wedge **after interviewing users and advocates**, not because one sounds largest.

---

# Metrics to Earn Before YC Submission

The application becomes substantially stronger if we can replace "plan to" with numbers.

Target before submitting:

- **30+ client/problem interviews**
- **20+ advocate interviews**
- **5–10 advocates willing to take matters through AdvDesk**
- **A live product**
- **5+ real matters processed**
- Ideally **first revenue**
- Time from user intake → advocate acceptance
- % of users who complete intake
- % willing to pay quoted platform/service fee
- Number of documents automatically structured
- Advocate time saved per matter
- User NPS/qualitative feedback after first milestone

Even a small amount of real usage is more valuable to the YC application than another month of feature building.

---

# Open Questions — Founder Input Needed

Please answer these before we call the application final:

1. **Current city in India:**  
2. **When did you first start seriously working on AdvDesk?** Month/year is enough.  
3. **How much time are you working on it now?** Full-time / part-time + approximate hours/week.  
4. **When will you go full-time?**  
5. **Has anybody other than you contributed code, design, legal research, branding, or other product work?**  
6. **Have you ever applied to YC before?** If yes: batch + idea.  
7. **Have you participated in any incubator, accelerator, or pre-accelerator?**  
8. **Have you formed any company/entity connected to this idea?**  
9. **Have you taken any investment or promised any equity?**  
10. **Are you currently speaking to investors or fundraising?**  
11. **Has anyone specifically encouraged you to apply to YC?**  
12. **Have you attended Startup School or any YC event/program?**  
13. **How did you personally first discover YC?**  
14. **Which AI coding tools/models are you actually using today?**  
15. **What is the earliest date you can have the first usable AdvDesk workflow live?**  
16. **Do you already know practising advocates who would pilot it? How many?**  
17. **Which first legal problem do you currently think we should target?**

---

# Immediate Plan

## Phase 1 — Before Application

**Goal:** turn the application from an idea application into an evidence application.

1. Build one narrow matter-intake workflow.
2. Recruit 5–10 practising advocates manually.
3. Find 5–10 people with the selected legal problem.
4. Personally concierge every matter.
5. Charge something as early as legally/operationally appropriate.
6. Observe every point where client or advocate leaves WhatsApp/spreadsheets/manual processes.
7. Build only what removes those bottlenecks.
8. Record exact user quotes and metrics.

## Phase 2 — YC Application

Rewrite every speculative paragraph using:
- shipped product,
- real users,
- real numbers,
- surprising observations,
- and precise language.

## Phase 3 — Interview Narrative

The YC interview should be reducible to:

> **People with legal problems currently have to find and manage lawyers themselves. AdvDesk turns the problem into a managed matter and stays with it until resolution. We started with [wedge], processed [N] matters in [N] weeks, charge [₹X], and [N%] of users/advocates came back or referred someone.**

That is substantially stronger than leading with TAM, AI, legal regulation, or a $700M valuation target.

---

# Current Best Brand Architecture

## Company

**AdvDesk**

## Company category

**Legal problem resolution network**

## Strategic category

**Operating system for legal problems**

## Primary tagline

**The front door for every legal problem.**

## Product promise

**Legal problems, handled.**

## Client product

**AdvDesk**

Users start here when something gets legal.

## Advocate product

**AdvDesk Copilot** *(working name)*

Matter-aware AI assistance for advocates before, during, and after legal work.

## Secondary domain

**LawClause.com**

Do not split the company into two brands initially. Keep LawClause.com reserved until there is a clear product reason to use it.

---

# Source Note

The Winter 2027 batch recommendation above was checked against YC's current application page on September 10, 2026. YC currently states that W27 will run January–March in San Francisco, with an on-time deadline of November 2, 2026 at 8 PM PT.
