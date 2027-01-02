# PlacementIQ

A placement platform for colleges. Each college has its own private space, chosen by email domain. Its placement cell records companies, roles, recruitment progress, offers and results. Students see who is visiting, who is eligible, where each drive stands, and verified placement figures.

- [Features](#features)
- [Technology](#technology)
- [Run it locally](#run-it-locally)
- [Colleges](#colleges)
- [Official results](#official-results)
- [Import a company sheet](#import-a-company-sheet)
- [How the numbers are counted](#how-the-numbers-are-counted)
- [Architecture](#architecture)
- [Database](#database)
- [API](#api)
- [Security](#security)
- [Tests](#tests)
- [Deployment](#deployment)
- [Known limits](#known-limits)

## Features

| Page | What it is for |
| --- | --- |
| Openings | Every job companies brought: eligible branches, cutoffs, package, deadline, and whether you qualify. Each has a description page with pay, rounds, documents and a rule-by-rule answer to "Can I apply?" |
| My Journey | A student's applications, round by round |
| My Documents | A student's resumes, internships and projects, uploaded and downloaded as PDF or Word files. The primary resume is offered first when applying |
| My Marks | Class 10, Class 12 and B.Tech marks with their marksheets. A course card shows the CGPA, course details, and the scores, backlogs and grade sheet of each semester. Previous educations (class 12, class 10 and others) and education gaps follow, each education with its marksheet, which can be downloaded, replaced or deleted. Uploading a class 10 or class 12 marksheet fills in its marks, institution, board and years. Scanned marksheets are read as pictures inside the browser, so they are never sent to another service. Deleting one clears the marks that came with it. SGPA, CGPA, backlogs (F grades) and course details are filled in from the uploaded grade sheet, which is read in the browser. The student can correct them. The placement cell checks them |
| Profile | Account details, a photo and the password |
| Placement Results | One year at a time: the college's official report, the change from the year before, and what the placement cell recorded |
| Planner | Visits, deadlines and rounds on a calendar, with a file for Google Calendar or Outlook |
| Bulletin | Messages and Quick Polls for everybody, some departments or batches, or one opening's applicants |
| Round Diaries | Students' accounts of company rounds, shown after the placement cell approves them |
| Round Board (admin) | Move applicants through rounds, mark attendance, select them (which adds their offers), export CSV |
| Dashboard | Students start with their own department: open jobs, coming visits, next dates and their applications. A switch shows the whole campus. Figures link to the records behind them |
| Placement History | Seasons side by side, month by month, a comparison of any two seasons or the same month in each, a timeline, and progress against earlier seasons on the same day |
| Same Period | The same months in every season, such as last December and this December: companies onboarded and students selected, in total and from circuital and non-circuital branches |
| Department Analytics | Departments, circuital and non-circuital, and the Opportunity index |
| Records | The companies, openings, selections, departments and packages behind any figure, with filters, the counting method and the source |
| Data quality (admin) | Check companies against their source, close finished months, choose which departments are circuital |
| Offer rules (admin, on a season) | Most offers a student may hold, how much better the next package must be, most applications in progress |

**Students** can also view the dashboard, companies, role analytics, the recruitment tracker, published results, department analytics, season history and their college's official yearly results. They can search, filter and export CSV files, see their own offers and accept or decline them, change their password, and report missing information.

**Admins** can also:

- manage companies, openings, role names, seasons, offers and accounts
- take results from draft to verified to published, correct them with a reason, or unpublish them
- import companies and openings from a spreadsheet
- review student reports and read the audit history

**Platform admins** can also add and rename colleges, switch between them, and set which email endings may register.

## Technology

| Part | Tools |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Axios, Recharts, React Hook Form, Zod, Lucide, Sonner |
| Backend | Node.js, Express, Mongoose, JWT, bcrypt, Zod, Helmet, express-rate-limit |
| Database | MongoDB (a replica set, because transactions are used; Atlas always is one) |
| Tests | Vitest, Supertest, mongodb-memory-server |

## Run it locally

You need Node.js 22.12 or newer. MongoDB does not need to be installed.

```bash
cd backend
npm install
cp .env.example .env      # then fill it in, see below

cd ../frontend
npm install
```

Fill in `backend/.env`:

| Variable | Meaning |
| --- | --- |
| `MONGODB_URI` | Atlas connection string, or the local one already in the example |
| `JWT_SECRET` | At least 32 random characters. The example file has a command that makes one |
| `SESSION_HOURS` | How long a sign-in lasts (default 12) |
| `CLIENT_ORIGIN` | Frontend addresses allowed to call the API, separated by commas |
| `ALLOWED_EMAIL_DOMAINS` | Email endings that may register. `ac.in` allows every college under it; `college.ac.in` allows only that college. With a shared ending such as `ac.in`, colleges that have official results may register too, whatever their address ends in. Registration is closed if empty |
| `TRUST_PROXY` | Number of proxies in front of the API: 0 locally, see [Deployment](#deployment) |
| `BREVO_API_KEY`, `MAIL_FROM` | For password reset emails, see [Password reset emails](#password-reset-emails). Empty locally: codes are printed in the API's terminal |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only to create the first admin (password: 12+ characters) |
| `DEMO_STUDENT_PASSWORD` | Used only by the seed, for one demo student login |

Then use three terminals:

```bash
cd backend  && npm run db:local   # local database; skip this with Atlas
cd backend  && npm run create-admin   # once: your admin account
cd backend  && npm run dev        # API on http://localhost:5000
cd frontend && npm run dev        # app on http://localhost:5173
```

On Windows, after the first setup, double-click `start-placementiq.cmd` to start all three and open the app.

`npm run db:local` keeps its data in `.placementiq/db` in your home folder, or in `LOCAL_DB_PATH`. It downloads MongoDB the first time.

| Command | Where | What it does |
| --- | --- | --- |
| `npm run dev` / `npm start` | backend | Run the API, with or without restart on change |
| `npm run create-admin` | backend | Create the first platform admin, on the college their address belongs to. Never changes an existing account |
| `npm run import-official` | backend | Refresh the official reports of your colleges after `data/official` changes |
| `npm run read-nirf-form` | backend | Add another college to `data/official` from its NIRF form, see [Official results](#official-results) |
| `npm run migrate:colleges` | backend | Once, for a database from before colleges were separated. Back it up first |
| `npm run seed` | backend | Add or refresh a fictional demo college |
| `npm run seed -- --clear` | backend | Remove the demo college and nothing else |
| `npm test` | backend | Run the tests |
| `npm run dev` / `npm run build` / `npm run preview` | frontend | Develop, build, or serve the build |

### Demo data

The seed adds a college called "Demo College (fictional)" with 18 companies and three seasons. It is separate from every real college, and people in it see a banner. A platform admin can open it under Admin Panel, Colleges. The seed does not run in production unless you add `--allow-production`.

The demo student is `student@demo.placementiq.example`. Passwords come from your `.env`.

## Colleges

- An account belongs to the college of its email domain: `iitism.ac.in` and `cse.iitism.ac.in` are the same college.
- When the first person from a new college registers, the college is created with the standard job roles. If it has official results, its official name and reports are added at once; otherwise it gets the name they typed, which a platform admin can correct.
- Everybody sees only their own college. `backend/config/tenant.js` adds the college to every database read and write, and code that runs without a college fails.
- To give a college its own placement admin, a platform admin opens that college and changes an account's role to admin. That admin cannot reach other colleges.
- Companies, drives and offers start empty. They appear when the college's placement cell supplies them.

## Official results

Students see the figures their own college published, on the Official Results page and the dashboard. 203 colleges are included, from two kinds of source:

| File in `backend/data/official` | Colleges | Source | What it has |
| --- | --- | --- | --- |
| `iitism.json` | IIT (ISM) Dhanbad, 2020-21 to 2025-26 | The Career Development Centre's [yearly reports](https://www.iitism.ac.in/placement-list) | Programmes, departments, sectors, packages, offers |
| `nirf.json` | 202 others, most with three to five years | The form each college files for the government's NIRF ranking, from the college's own website | By programme: graduated, placed, median salary, higher studies |

Every report links to its source. These are totals, not student records, so they are never mixed into the figures below.

**The two percentages are not comparable.** IIT (ISM) counts students who *actively participated* (more than 20% of job opportunities). The NIRF form counts everyone who graduated on time, including those who chose higher studies. The page states which one it shows.

How the NIRF figures were checked: a table is used only if all three years were read, the years fit the course length, and placed plus higher studies is not more than graduated. A salary is used only if its figure matches the amount written in words; otherwise it is left out and the page says so. Colleges report these figures themselves.

Among the government institutes this covers 22 of 23 IITs (all but Patna), 28 of 31 NITs (all but Warangal, Nagpur and Jalandhar) and 17 of 25 IIITs (not yet Allahabad, Guwahati, Lucknow, Sonepat, Tiruchirappalli, Manipur, Bhopal and Agartala). The rest are state and private colleges.

Colleges are missing when their form could not be found or opened, was a scan, or their site refuses automated downloads. Groups that share one email domain between several colleges are left out, because one campus's figures would be wrong for the others. For the same reason Manipal Academy is matched by `learner.manipal.edu` only, not `manipal.edu`. The forms of IIT Jammu and NIT Patna could not be read as text, so their figures were typed in from the pages and put through the same checks.

To add a college, download the "Engineering" or "Overall" NIRF form from its website and run this in `backend`:

```bash
npm run read-nirf-form -- form.pdf college.ac.in https://college.ac.in/nirf/form.pdf "College name"
npm run import-official
```

It needs `pdftotext`, which comes with Git for Windows. Compare the figures it prints with the form. A placement cell's own report can go in a new file shaped like `iitism.json`, and replaces the NIRF entry.

## Import a company sheet

Admin Panel, Import reads a CSV file or rows pasted from a spreadsheet, one row per opening. The columns are Company, Visit date, Status, Job title, Role, Package, Branches, CGPA, 10th, 12th, Backlogs, Deadline, Job type, Skills, Description, Company type and Location. Only Company, and Visit date for a new company, are required. A job title nobody used before is kept as it is and becomes a role name of its own. Dates are day first (`05/12/2026`) or `2026-12-05`. If any row is wrong nothing is saved, and the page lists the rows to fix. Importing a newer sheet updates statuses and opening details and adds new openings. Empty cells never erase saved details.

PlacementIQ does not connect to Superset. Its [terms](https://joinsuperset.com/terms-of-service) do not allow reproducing or transferring its content without authorisation, so use a sheet the placement cell exported or agreed to share.

## How the numbers are counted

These rules live in `backend/services/analyticsService.js` and `backend/config/constants.js`.

| Figure | Rule |
| --- | --- |
| Companies visited | Unique companies whose drive is Registration Open, In Progress, Results Pending or Completed. The visit date alone never decides this |
| Unique companies per role | A company counts once per role per season, however many openings it has. Cancelled drives are left out; upcoming ones are included because the role has been announced |
| Total associations | Every company-role link, so two differently titled SDE jobs at one company are two |
| All seasons | A company counts once as a unique company, and once per season under "company seasons" |
| Total offers | Every verified offer that was not withdrawn |
| Students placed | Distinct students with at least one verified offer that was not withdrawn |
| Students joined | Distinct students with a verified offer marked Joined. They also count as accepted |
| Companies coming | Unique companies whose drive is Upcoming |
| Placement percentage | Students placed ÷ eligible students. Not available until eligible counts are recorded, including one for every department with a placed student. A department with no count and no placements is treated as not taking part |
| Average and median package | Over the same offers. The Placement Results page also shows them over each student's best offer |
| Highest package | The highest verified offer or published company result |
| Company-reported totals | Sums of published results. Shown separately, because a student selected twice is in them twice |

The newer figures (months, comparisons, categories, index, progress, timeline and records) live in `backend/services/insightsService.js`. One function reads the records and the same filters produce both a figure and the list behind it.

| Figure | Rule |
| --- | --- |
| Month of a visit, opening or selection | The visit date for companies and their openings, the selection date for offers |
| Actively recruiting | Visiting companies with at least one opening recorded |
| Selections | Verified offers that were not withdrawn. For a company with no verified offers at all, its published result total is used, by department if that was entered. The two are never added together |
| Average, median, lowest package | Verified offers only. A published highest package can only change the highest |
| Data unavailable | Nothing of that kind is recorded for the season. Zero means records exist and none match |
| Circuital or non-circuital | An opening's category comes from the departments it accepts, and a selection's from the student's department. A company open to both counts in both groups but once in the total. "Other" is in neither. The list of circuital departments belongs to each college |
| Opportunity index | For a department, the average of (openings it can apply for ÷ all openings) and (students selected ÷ eligible students), out of 100. The college's index weighs departments by eligible students |
| Season progress | Every season counted up to the same day of its year |
| Closed month | A saved copy of a finished month's figures. Pages keep using current records and list anything that differs from the copy |
| Verified, pending, unverified | Whether the placement cell checked a company record. Changing its name or visit date makes it pending again. Records from before this was kept are unverified |

**Decisions made where the requirements were open**

- Role Analytics lists only jobs that companies brought, under their own titles. It can also group similar titles or kinds of work. When a college has no company records, it shows the sectors from the official report, if there is one.
- A missing mark is never treated as zero: the student is asked to fill in My Marks. Eligibility is checked again by the API when they apply.
- A resume and the Class 10, Class 12 and B.Tech marksheets are compulsory, and so are the semester wise scores. A student cannot apply until all of them are there.
- An opening takes applications only if the admin turned them on, the company is Upcoming or Registration Open, and the deadline day has not ended in India.
- Offer rules look at one season and count verified offers that were not withdrawn or declined. An admin can add a student past every rule.
- Selecting a student adds an unverified offer. It counts after an admin verifies it.
- One company document is one drive in one season. Names are compared without case or punctuation, so "Acme Corp." and "ACME corp" are the same company.
- **Withdrawn offers do not count.** A student whose only offer is withdrawn is no longer placed. Declined offers still count, because the student did receive them. The rule is `COUNTED_OFFER_STATUSES`.
- Published company results are the company's own report, so a withdrawal does not change them. If a job is withdrawn after publication, also correct the company's result.
- A student can hold one offer per company drive, and offers from many companies.
- A role's *category* is its confirmed standardized identity. SDE and Software Engineer stay separate roles in one category, and Role Analytics can count by role or by category.
- Only publishing results makes a drive Completed. Published results must be unpublished before its status can change.
- A company with offers or verified results cannot be deleted. Otherwise its role links and draft results are deleted with it.
- Students with offers cannot be deleted, only deactivated.
- Company notes are visible to admins only.

## Architecture

```
backend/
  config/       environment, database connection, constants
  models/       Mongoose schemas and indexes
  validators/   Zod schemas for every request
  middleware/   sign-in, permissions, validation, security, errors
  routes/       URLs and who may call them
  controllers/  HTTP in and out, no business rules
  services/     business rules, transactions, analytics, CSV
  data/         published official reports
  scripts/      first admin, official reports, demo seed, local database
  tests/
  app.js  server.js
frontend/src/
  components/   common, dashboard, companies, roles, analytics, placement, admin
  layouts/  pages/  hooks/  context/  services/  utils/
```

Each change to official data runs in a transaction together with its audit entry. Changes that depend on a company or role first update that record's version (`services/locks.js`), so an offer cannot be added to a company while it is being deleted.

## Database

Every collection except `users`, `colleges` and `settings` is separated by `collegeId` automatically. `users` carries it too and is filtered in the services.

| Collection | Notes | Unique index |
| --- | --- | --- |
| `colleges` | Name, email domains and circuital departments | `emailDomains` |
| `officialreports` | Published yearly totals, their kind and source | `collegeId + placementYear` |
| `users` | Password hash is never selected by default | `email` |
| `companies` | One drive in one season, its source and verification | `collegeId + normalizedName + placementYear` |
| `roles` | Category, aliases, skills | `collegeId + normalizedName` (aliases are checked in the service) |
| `companyroles` | Openings: job title, eligibility, pay, deadline, rounds, questions | `companyId + roleId + normalizedJobTitle` |
| `placementseasons` | Dates and eligible students per department | `collegeId + name` |
| `placementresults` | Draft, Verified or Published, with role-wise and optional department-wise results | `companyId` |
| `monthlysnapshots` | Figures of a month when it was closed | `collegeId + placementYear + month` |
| `studentoffers` | Season is always copied from the company | `studentId + companyId` |
| `applications` | One student's application, its rounds and answers | `openingId + studentId` |
| `careercards` | Marks and saved openings (model `AcademicRecord`) | `studentId` |
| `studentfiles` | Uploaded PDF and Word files, up to 5 MB each. The content is never selected by default | |
| `bulletins` | Messages, their audience and poll answers | |
| `diaries` | Accounts of company rounds and their review | |
| `submissions` | Student reports and their review | |
| `auditlogs` | Who changed what, before and after, and why | |
| `settings` | Allowed email domains | `key` |

Packages are stored in LPA. Dates are stored as UTC days.

## API

All paths start with `/api`. Everything except `/health`, `/meta`, register, login and logout needs a sign-in. **A** marks admin-only calls. Lists accept `page`, `limit` (up to 100), `search` and `sort` (`name`, or `-name` for descending), and most accept `placementYear`.

| Area | Calls |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PUT /auth/password` |
| Companies | `GET /companies`, `GET /companies/:id`, **A** `POST /companies`, `POST /companies/import`, `PUT /companies/:id`, `DELETE /companies/:id` |
| Roles | `GET /roles`, `GET /roles/:id`, **A** `POST /roles`, `PUT /roles/:id`, `DELETE /roles/:id` |
| Company roles | `GET /company-roles`, **A** `POST /company-roles`, `PUT /company-roles/:id`, `DELETE /company-roles/:id` |
| Openings | `GET /openings`, `/openings/:id`, `/openings/journey`, `/openings/planner`, `/openings/for-you` (students), `POST /openings/:id/apply`, `/withdraw`, `PUT /openings/:id/saved`, **A** `GET /openings/:id/applicants`, `/applicants.csv`, `POST` and `PUT /openings/:id/applicants` |
| Marks | `GET /marks/mine`, `PUT /marks/mine`, `PUT /marks/mine/course`, `PUT /marks/mine/educations`, `DELETE /marks/mine/educations/:id`, `PUT /marks/mine/gaps`, `DELETE /marks/mine/gaps/:id`, **A** `GET /marks`, `PUT /marks/:studentId` |
| Documents | `GET /documents/mine`, `POST /documents?kind=&title=&fileName=&semester=&educationId=` with the file as the body (`application/octet-stream`), `GET /documents/:id/download`, `PUT /documents/:id/primary`, `DELETE /documents/:id` |
| Photo | `PUT /profile/photo` with the picture as the body, `DELETE /profile/photo`, `GET /profile/photo/:userId` |
| Bulletin | `GET /bulletins`, `/bulletins/unread`, `POST /bulletins/seen`, `/bulletins/:id/answer`, **A** `POST /bulletins`, `PUT /bulletins/:id`, `DELETE /bulletins/:id` |
| Round Diaries | `GET /diaries`, `POST /diaries`, `DELETE /diaries/:id`, **A** `PUT /diaries/:id/review` |
| Recruitment | `GET /recruitment`, **A** `PUT /recruitment/:companyId/status` |
| Seasons | `GET /seasons`, **A** `POST /seasons`, `PUT /seasons/:id`, `DELETE /seasons/:id` |
| Results | `GET /placement-results`, `GET /placement-results/:companyId` (students: published only), **A** `POST /placement-results`, `PUT /placement-results/:id`, and `PUT /placement-results/:id/verify`, `/publish`, `/unpublish` |
| Offers | `GET /student-offers/mine`, `PUT /student-offers/mine/:id`, **A** `GET /student-offers`, `POST /student-offers`, `PUT /student-offers/:id`, `DELETE /student-offers/:id` |
| Analytics | `GET /analytics/dashboard`, `/roles`, `/roles/:roleId/companies`, `/monthly-visits`, `/placement-years`, `/overall-placement`, `/department-wise`, `/company-results` |
| Insights | `GET /insights/monthly`, `/month`, `/compare`, `/categories`, `/opportunity`, `/progress`, `/timeline`, `/same-period`, `/records`, `/grouping`, **A** `PUT /insights/grouping`, `POST /insights/close` |
| CSV | `GET /exports/companies`, `/roles`, `/company-results`, `/overall`, `/departments`, `/history`, **A** `/offers` |
| Official results | `GET /official-reports` |
| Colleges (platform admin) | `GET /colleges`, `POST /colleges`, `PUT /colleges/:id`, `PUT /colleges/open` |
| Submissions | `POST /submissions`, `GET /submissions/mine` |
| Admin (**A**) | `/admin/users` (GET, POST, PUT, DELETE), `GET /admin/submissions`, `PUT /admin/submissions/:id/review`, `GET /admin/audit-logs`, `/admin/settings` (GET, PUT; platform admin) |

Errors look like `{ "message": "…", "details": [{ "field": "email", "message": "…" }] }`. Status codes: 400 invalid input, 401 not signed in, 403 not allowed, 404 not found, 409 conflicts with existing data, 429 too many attempts.

## Security

- Passwords are hashed with bcrypt. The JWT is kept in an `HttpOnly`, `SameSite=Lax` cookie (also `Secure` in production), so page scripts cannot read it.
- The account is loaded on every request. Deactivating it or changing its password ends its sessions at once.
- Colleges are separated in the database layer, and platform admin accounts cannot be seen or changed by college admins.
- Permissions are checked in the API. Hiding pages in the frontend is only for convenience.
- Every request is validated, MongoDB operators are refused, and writes from unknown origins are refused.
- Login, registration and the whole API are rate limited.
- Uploaded files are recognised by their content, not their name. Only the student and their own college's placement cell can download them, and always as an attachment.
- Joining links for rounds are sent only to applicants, and poll answers are never shown with names.
- Selections are grouped by company and department, never by student. Students do not see packages of a department with fewer than 3 offers on the insight pages.
- Drafts, admin notes and other students' details are never sent to students. CSV cells that look like formulas are neutralised.

## Tests

```bash
cd backend && npm test
```

The tests call the real API against a temporary MongoDB. They cover sign-in, every admin-only call, duplicates, role counting, the results workflow, seasons, percentages, salaries, departments, CSV files, paging, separation between colleges, eligibility and offer rules, applications and rounds, marks, uploaded files and photos, the bulletin, diaries, sheet import, the official reports, the migration and the seed.

## Deployment

### One click, one address

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/MAHIREDDY87/PlacementIQ)

`render.yaml` sets up one free service that runs the API and sends the pages. You need:

1. A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) cluster with a database user. Under Network Access allow `0.0.0.0/0`, because free Render services have no fixed address, and use a long random password. Copy the connection string and put `/placementiq` before the `?`.
2. A Render account. The button asks for that string as `MONGODB_URI`, and for `ADMIN_NAME`, `ADMIN_EMAIL` (a college address) and `ADMIN_PASSWORD` (12 characters or more) for the first admin.

After the first sign in, delete the three `ADMIN_*` values in Render. A free service sleeps when nobody uses it, so the first visit after a break takes about a minute.

### Password reset emails

"Forgot password?" emails a 6 digit code that works once, for 10 minutes and 5 tries. Emails go through [Brevo](https://www.brevo.com) over HTTPS, because free Render services cannot use mail ports.

1. Create a free Brevo account. Under Senders, add and verify the address the emails come from. A Gmail address works; Brevo then shows its own address as the sender.
2. Under SMTP & API, create an API key. If Brevo blocks unknown IP addresses for API keys, turn that off, because free Render services have no fixed address.
3. Set `BREVO_API_KEY` and `MAIL_FROM` (the verified address) on the backend.

Until then the page says that passwords cannot be reset by email yet. If an email cannot be sent, the page says so and the reason from Brevo is in the server's log.

### Separate frontend and backend

**1. MongoDB Atlas.** Create a cluster and a database user, allow your backend's IP addresses, and copy the connection string with a database name in it, such as `/placementiq`.

**2. Backend on Render.** Create a Web Service with root directory `backend`, build command `npm ci`, start command `npm start`, and health check `/api/health`. Set:

- `NODE_ENV=production`, `MONGODB_URI`, a new `JWT_SECRET`, `ALLOWED_EMAIL_DOMAINS`
- `BREVO_API_KEY` and `MAIL_FROM` for [password reset emails](#password-reset-emails)
- `CLIENT_ORIGIN` to the exact frontend address, such as `https://placementiq.vercel.app`
- `TRUST_PROXY`, the number of proxies in front of the API. Start with `2` when Vercel forwards to Render, and check that the client address is right before relying on rate limits

Set the `ADMIN_*` variables, run `npm run create-admin` once in the Render shell (or on your computer with the production `MONGODB_URI`), then remove them. On AWS, any Node host works with the same settings.

**3. Frontend on Vercel.** In `frontend/vercel.json`, replace `YOUR-BACKEND.onrender.com` with your backend's address. Import the repository with root directory `frontend`; Vercel detects Vite.

Vercel forwards `/api` to the backend so that the browser sees one site. Keep it this way: calling the backend's address directly would make the session cookie third-party, and many browsers block those.

**4. First steps in the app.** Sign in as the admin, add the season with the eligible students of every department that takes part, check the job roles, then add companies.

## Known limits

- Registration checks the email domain but does not send a confirmation email, so anyone can type an address at a college and see that college's published figures. Add email verification before a public launch.
- Resumes and job documents are links, not uploads. There are no email or text messages, online tests, video calls, QR attendance, document signing or fee payments.
- There is no self-service "forgot password". An admin sets a new one under Admin Panel, Accounts.
- The Departments tab still shows averages for departments with very few offers, which can point to one person.
- Months and comparisons are only as complete as the records. Official yearly reports have no months, companies or openings, so they are compared separately.
- The date a job was announced is known only for jobs added here before the company's visit.
- Rate limits are kept in memory. If you run several backend instances, give the limiter a shared store.
