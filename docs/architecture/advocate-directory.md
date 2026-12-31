# Advocate directory

A separate site that connects a client with a prepared matter to a verified advocate. It has three sides:

| Who           | Address                           | What they can do                                                                                                                   |
| ------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Client        | `#case`, from the matter screen   | See the advocates who fit the matter, send requests, choose one who accepted                                                       |
| Advocate      | `advocates/`, from **Log in**     | Sign up, fill in a profile, answer requests, settings                                                                              |
| Administrator | `admin/`, with a separate sign-in | Approve new advocates, take them down, boost them, follow requests, search everyone (**Find an advocate**), see the private scores |

There is no public search page. The list itself holds only what the Bar Council lets advocates publish, and the server cannot prove that a caller has a matter, so treat it as information anyone could reach.

It has three parts, each hosted on its own:

| Part     | Code                                                                                     | On your computer                  | Hosted for testing            |
| -------- | ---------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------- |
| Page     | `frontend/directory/`                                                                    | shown at port 3002, `/advocates/` | GitHub Pages, at `advocates/` |
| Backend  | `backend/directory-server.js`, `backend/directory-app.js`, `backend/features/directory/` | port 3003                         | Render, free web service      |
| Database | `db/advocate-directory.js`, `db/case-requests.js`, `db/directory-database.js`            | PGlite in `db/data/directory/`    | Neon, free Postgres           |

On your computer the interview's server passes `/advocates/` on to this server (`backend/routes/advocates.js`), so clients and advocates see one site with one header. `admin/` is not passed on and stays on port 3003.

It shares no process or database with the conversation app. No conversation or matter reaches this server. The matter's link carries the kind of case, the city, an anonymous summary and the names of advocates already in the case after `#`, which browsers do not send; the client sees and can change the summary before sending a request. Both pages share a browser origin, on your computer and on GitHub Pages, so keep the directory page's content security policy strict and load no outside scripts.

## Rules it keeps

- **Verification.** A profile is `pending` until the administrator verifies or returns it, with a note. A review applies only to the version that was read. Changing the name, address, enrolment, bar association or qualifications needs a new review. One enrolment number can be verified only once.
- **Requests.** A client can have three open requests at a time, proposals included, ten in all. The advocate sees the kind of case, the city and an anonymous summary the client approved, and has 24 hours to send a proposal or decline. The client then chooses one proposal. The other requests close once the two are connected, so that a client whose choice pulls out can choose again.
- **Anonymous advocates.** Until the client has paid, they see an advocate only as initials and a number, with years since enrolment, qualifications, areas of practice, city and that AdvDesk checked the enrolment. The server sends no name, enrolment number, date, council or bar association before that, and takes the advocate's own name and number out of their proposal. A nickname, or qualifications that say too much, still have to be caught in review.
- **Proposals.** An advocate answers with a private proposal: approach, fee, what it covers, other costs and time. Only that client sees it. It is never sorted by fee, and the advocate confirms that the fee does not depend on the result. Phone numbers, emails, links and vehicle numbers are masked in what both sides write (`frontend/src/shared/mask.js`); names cannot be recognised.
- **One final price (test only).** The administrator adds AdvDesk's charge, any amount, to each proposal. The client sees the total as an indicative final price, with a line saying that it includes the advocate's fee and AdvDesk case preparation, but not the split. Name only work that AdvDesk really does: call it legal research and drafting support once that exists. The advocate is told that AdvDesk adds a charge. A changed proposal needs a new price, and the client can only accept the price they read. The charge must never affect who is shown first. On a hosted site that is not a test site, there are no prices yet: the client sees the fee, and the two are connected once the advocate has passed the conflict check.
- **Paying (test only).** The client pays AdvDesk the final price, and the fee, the charge and the total are recorded. No payment company is connected and no money moves. Before real payments, have a lawyer check the model (the Madras High Court objected in 2024 to websites selling lawyers' services at set prices), use a licensed company that sends the fee straight to the advocate so that AdvDesk never holds it, and decide on refunds, receipts and tax.
- **What the advocate agrees to (draft).** With each proposal the advocate agrees to the fee, to AdvDesk adding its charge, and that the client pays for this work only through AdvDesk. The version agreed to is stored with the proposal (`TERMS` in `proposal.js`). The wording is a placeholder until a lawyer writes the real agreement. It must not stop an advocate from answering their own client honestly about fees.
- **Conflict check.** When the client accepts a price, they name the other side and say where the case stands. Only the chosen advocate sees that, and must confirm that they do not act for the other side before the client can pay. The names are deleted from the request if either of them steps back, and the administrator never sees them. An advocate for the other side could still learn that someone is looking for help, so the client is asked for names only.
- **Advocates to avoid.** With the first request the client can name advocates, or give enrolment numbers, that must never get it (`backend/features/directory/avoid.js`). Clients see only initials, so a match is held back and ends as not answered, and the form says that this can happen. Neither the advocate nor the administrator sees it. Names come from the interview, or from a photo of a court paper that the client shares there, and the client checks them; the list can change later for new requests. It depends on the client spelling the name as it was registered.
- **Agreed, not built.** A full refund within 24 hours of paying if the advocate turns out to act for the other side. Build it with real payments.
- **Contact details.** A client's name and phone, and an advocate's name, enrolment, phone, email and address, are exchanged only once the client has chosen and paid. The administrator's request list shows neither the client nor the note. The client shares the matter directly with the advocate: a short version without names or harmful facts first, and the full matter when they choose.
- **Keeping client details.** A client talks about the case and sees advocates without an account. They create one with their first request, so that they can see answers on any device. Clients and advocates have separate accounts, even with the same email. A client has one case at a time, can delete it or the account at any time, and the case is deleted after 90 days.
- **What is published.** Only the particulars in the Bar Council of India's schedule for advocates' websites (Rule 36), plus the reasons an advocate matched. See `profile.js` before adding a field.
- **Everyone who fits is listed.** Clients can page through every verified advocate for their kind of case, nearest band first (within 50 km, within 150 km, then the state) and shuffled within each band. They can filter by years since enrolment, but not sort. An advocate can pick at most four practice areas and three cities.
- **Suggestions.** When more than three fit, three are suggested first by a private score in `matching.js`: distance (up to 30), the administrator's boost (25) and focus on fewer practice areas (up to 20). Equal scores take turns. The third place always goes to whoever without a boost has waited longest. The administrator can see scores for any search under **Who is shown first**; clients and advocates cannot.
- **Boost.** The administrator can boost a verified advocate for 7, 30 or 90 days, with a reason kept in the private history. The advocate must still fit the case.
- **What clients are told.** The page names what decides the suggestions, most important first, including "AdvDesk's own choice". Keep it true and visible. Do not sell boosts without legal advice.
- **Not taking cases.** Such an advocate is skipped until they turn it back on.

## Try it on your computer

1. In `env/.env`, set `ADVDESK_DIRECTORY_ADMIN_KEY` to a random key of at least 20 characters. `npm run login-key` prints one.
2. Run `npm run dev`. It starts this site next to the conversation app.
3. Create an advocate through **Log in** at <http://127.0.0.1:3002>.
4. Open <http://127.0.0.1:3003/admin/>, sign in with the admin key and approve them.
5. In [AdvDesk](http://127.0.0.1:3002), talk through a case, prepare the matter, then press **Choose an advocate**.

### Fill it with made-up advocates

Stop AdvDesk, then run `npm run seed:advocates` and start it again. This adds 200 made-up advocates: half in Jharkhand, most of those in Ranchi, and the rest in 20 other cities. Ten wait for approval, some are not taking cases and some are boosted. Sign in as any of them with `test.advocate001@example.com` to `test.advocate200@example.com` and the password `test-advocate`.

Running it again puts them back as they were and deletes requests sent to them. `npm run seed:advocates -- --remove` takes them out. Accounts you made yourself are not touched. It works only on the local database; a hosted test site fills itself (see below).

## Host it for free

The hosted site is a **test site**: because `render.yaml` sets `ADVDESK_DIRECTORY_TEST_PASSWORD`, the server fills the database with the 200 made-up advocates, turns on test prices and the pretend payment, and says on every page that nothing there is real. They sign in as `test.advocate001@example.com` to `test.advocate200@example.com` with that password. To change it, edit the variable in Render: it needs at least 20 characters, or the server refuses to start, and the next start gives it to all of them. Delete the variable before real people use the site; the next start removes them and turns the test payment off.

1. **Database.** In [Neon](https://neon.com), create a project in AWS Asia Pacific (Singapore) and copy its connection string.
2. **Backend.** Open [Deploy to Render](https://render.com/deploy?repo=https://github.com/dibyanshusinha/advdesk). It reads [`render.yaml`](../../render.yaml), which sets everything up on the free plan in Singapore, and asks for one value: `ADVDESK_DIRECTORY_DATABASE_URL`, the connection string. Render makes up the admin key and the test password itself; copy them from the service's **Environment** page. Do not add a payment card: without one, going over a free limit pauses the service instead of charging you.
3. **Page.** Put the address Render gives you in `ADVDESK_DIRECTORY_API` in [`pages.yml`](../../.github/workflows/pages.yml); it is not a secret. Once that is on `main`, advocates use <https://dibyanshusinha.github.io/advdesk/advocates/>, you use <https://dibyanshusinha.github.io/advdesk/advocates/admin/>, and the matter screen gains its **Choose an advocate** button.

Never put the connection string, the admin key or the test password in the repository or in a variable; they belong only in Render's settings. A free Render service sleeps after 15 minutes without visitors and takes about a minute to wake.

To move to your own domain, change `ADVDESK_DIRECTORY_PAGE_ORIGIN` and `ADVDESK_DIRECTORY_API`.

## Before real advocates join

- Delete `ADVDESK_DIRECTORY_TEST_PASSWORD` from Render.
- Send email: to tell an advocate about a request and a client about an answer, to prove an address belongs to the advocate, and to reset forgotten passwords. None exists yet; both sides must open the site to see news.
- Check clients' phone numbers, so that nobody can send requests in another person's name.
- Have the consent text and the 90 days checked against the Digital Personal Data Protection Act.
- Have an advocate who knows Bar Council rules review the site, including the "Shown first" group, the private score and the boost, and whether the Consumer Protection (E-Commerce) Rules apply.
- Move to paid plans with backups. The free database keeps only 6 hours of history.

City names and positions in `places.json` come from [GeoNames](https://www.geonames.org), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); some names are updated to current spellings.
