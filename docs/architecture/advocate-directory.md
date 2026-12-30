# Advocate directory

A separate site where advocates create a profile, the administrator verifies it, and clients see verified advocates near them. It has three parts, each hosted on its own:

| Part     | Code                                                                                     | On your computer               | Hosted for testing            |
| -------- | ---------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------- |
| Page     | `frontend/directory/`                                                                    | served by the backend          | GitHub Pages, at `advocates/` |
| Backend  | `backend/directory-server.js`, `backend/directory-app.js`, `backend/features/directory/` | port 3003                      | Render, free web service      |
| Database | `db/advocate-directory.js`, `db/directory-database.js`                                   | PGlite in `db/data/directory/` | Neon, free Postgres           |

It shares no process or database with the conversation app. A search sends only a kind of case and a city; no conversation or matter reaches this server. The Pages site does share a browser origin with the interview page, so keep the directory page's content security policy strict and load no outside scripts.

## Rules it keeps

- **Verification.** A profile is `pending` until the administrator verifies or returns it, with a note. A review applies only to the version that was read. Changing the name, address, enrolment, bar association or qualifications needs a new review. One enrolment number can be verified only once.
- **What is published.** Only the particulars in the Bar Council of India's schedule for advocates' websites (Rule 36), plus the reasons an advocate matched. See `profile.js` before adding a field.
- **Everyone who fits is listed.** Clients can page through every verified advocate for their kind of case, nearest band first (within 50 km, within 150 km, then the state) and shuffled within each band. They can filter by years since enrolment, but not sort. An advocate can pick at most four practice areas and three cities.
- **Suggestions.** When more than three fit, three are suggested first by a private score in `matching.js`: distance (up to 30), the administrator's boost (25) and focus on fewer practice areas (up to 20). Equal scores take turns. The third place always goes to whoever without a boost has waited longest. The administrator can see scores for any search on the review page; clients and advocates cannot.
- **Boost.** The administrator can boost a verified advocate for 7, 30 or 90 days, with a reason kept in the private history. The advocate must still fit the case.
- **What clients are told.** The page names what decides the suggestions, most important first, including "AdvDesk's own choice". Keep it true and visible. Do not sell boosts without legal advice.
- **Not taking cases.** Such an advocate is skipped until they turn it back on.

## Try it on your computer

1. In `env/.env`, set `ADVDESK_DIRECTORY_ADMIN_KEY` to a random key of at least 20 characters. `npm run login-key` prints one.
2. Run `npm run dev:directory` and open <http://127.0.0.1:3003>.
3. Create an advocate under **For advocates**, then sign out and open <http://127.0.0.1:3003/#review> with the admin key to verify it.

## Host it for free

Use made-up advocates while testing: the page is public.

1. **Database.** In [Neon](https://neon.com), create a project in AWS Asia Pacific (Singapore) and copy its connection string.
2. **Backend.** In [Render](https://render.com), create a **Web Service** from this repository. Choose the Singapore region and the **Free** instance type.
   - Build command: `npm ci --omit=dev`
   - Start command: `npm run start:directory`
   - Environment variables: `ADVDESK_DIRECTORY_DATABASE_URL` (the connection string), `ADVDESK_DIRECTORY_ADMIN_KEY` (your admin key) and `ADVDESK_DIRECTORY_PAGE_ORIGIN` (`https://dibyanshusinha.github.io`, with no path).
3. **Page.** In this repository's **Settings → Secrets and variables → Actions → Variables**, add `ADVDESK_DIRECTORY_API` with the address Render gives you, such as `https://example.onrender.com`. Then run the **Publish to GitHub Pages** workflow. The page appears at <https://dibyanshusinha.github.io/advdesk/advocates/>. Without the variable it is not published.

Never put the connection string or the admin key in the repository or in a variable; they belong only in Render's settings. A free Render service sleeps after 15 minutes without visitors and takes about a minute to wake.

To move to your own domain, change `ADVDESK_DIRECTORY_PAGE_ORIGIN` and `ADVDESK_DIRECTORY_API`.

## Before real advocates join

- Send email: to prove an address belongs to the advocate and to reset forgotten passwords. Neither exists yet.
- Have an advocate who knows Bar Council rules review the site, including the "Shown first" group, the private score and the boost, and whether the Consumer Protection (E-Commerce) Rules apply.
- Move to paid plans with backups. The free database keeps only 6 hours of history.

City names and positions in `places.json` come from [GeoNames](https://www.geonames.org), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); some names are updated to current spellings.
