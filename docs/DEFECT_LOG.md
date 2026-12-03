# Defect log

**System:** AI Lab Booking System · **Last updated:** 3 Dec 2026 · **Open:** 11 (3 High, 3 Medium, 5 Low) · **Closed:** 5

Each open defect was reproduced on commit `21a074e` (2 Dec 2026). Defects with a DEF test ID have an automated test (how to run: [TESTING.md](TESTING.md)): DEF-01 to DEF-06 in `docs/test-scripts/api.test.ts`, marked `todo` so they fail until fixed, and DEF-02 and DEF-12 in the browser tests in `docs/test-scripts/ui.spec.ts`, marked `test.fail()`. When you fix one, remove its `{ todo: ... }` option or `test.fail()` line and record the fix here. DEF-07 to DEF-11 (DEF-10 now closed) were found by `npm audit`, the build, and review, and have no automated test.

**Severity:** High = wrong result, data or security impact for many users · Medium = wrong result in a realistic case, or a security weakness with limited impact · Low = rare case, cosmetic, or maintenance.

## Summary

| ID | Title | Severity | Area | Status | Test |
| -- | ----- | -------- | ---- | ------ | ---- |
| DEF-03 | One student can take every backup VM | High | Booking rules | Open | DEF-03 |
| DEF-07 | `nodemailer` 6.10 has high-severity advisories | High | Dependencies | Open | `npm audit` |
| DEF-11 | Sign-in limit counts successful sign-ins per IP address | High | Security | Open | — |
| DEF-02 | Teaching bookings not limited to the course's dates | Medium | Booking rules | Open | DEF-02 (API and browser) |
| DEF-04 | A VM can be retired or shrunk while it has bookings | Medium | Lab resources | Open | DEF-04 |
| DEF-06 | Sessions cannot be revoked | Medium | Security | Open | DEF-06, DEF-06b |
| DEF-01 | Teaching booking accepts an end time before the start time | Low | Booking rules | Open | DEF-01 |
| DEF-05 | Impossible backup requests wait in the queue forever | Low | Backup queue | Open | DEF-05 |
| DEF-08 | Main JavaScript bundle is 993 kB | Low | Performance | Open | `npm run build` |
| DEF-09 | Unused dependencies | Low | Maintenance | Open | — |
| DEF-12 | Dashboard and My bookings scroll sideways on a phone | Low | Website layout | Open | DEF-12 (browser) |
| DEF-C1 | Impossible dates broke the clash check | High | Booking rules | Closed | TC-25 |
| DEF-C2 | Teaching bookings could hold a backup VM for 140 days | High | Booking rules | Closed | TC-50 |
| DEF-C3 | Requests never set up stayed in Lab tasks forever | Medium | Scheduler | Closed | UT-07 |
| DEF-C4 | Temporary passwords and reset links visible in the email log | High | Security | Closed | TC-12, TC-17 |
| DEF-10 | Outdated project documents | Low | Documentation | Closed | — |

## Open defects

### DEF-03 — One student can take every backup VM

- **Severity:** High · **Found:** 30 Nov 2026, system testing · **Requirement:** 8, 10 (F5, F6)
- **Steps:** Sign in as kevin.tan. Make three backup reservations for the same dates.
- **Expected:** One active backup reservation per student at a time (or a second request queued behind other students).
- **Actual:** All three are accepted as pending, on BK-VM-01, BK-VM-02 and BK-VM-03. Every other student is pushed into the queue.
- **Cause:** `createBooking()` in `server/services/bookings.ts` never checks the student's own overlapping bookings.
- **Suggested fix:** Before picking a VM for a backup booking, refuse (409) when the same `user_id` already has a backup booking in a blocking status that overlaps the dates. Add the limit to `BOOKING_RULES` (for example `backupMaxPerStudent: 1`).

### DEF-07 — `nodemailer` 6.10 has high-severity advisories

- **Severity:** High · **Found:** 30 Nov 2026, `npm audit --omit=dev` · **Requirement:** 16 (N12)
- **Actual:** `nodemailer` ≤ 10.1.3 has 2 high-severity advisories (among them SMTP command and header injection, and recipient-domain validation bypasses). The project uses 6.10.x.
- **Impact:** Only matters when SMTP is configured. Email addresses and names come from admins, which lowers the risk, but the deployed system sends real email.
- **Suggested fix:** `npm install nodemailer@latest @types/nodemailer@latest`, then send one booking email through a test SMTP account and confirm it in the Email log. The fix is a new major version, so check `server/services/email.ts` still compiles (`npm run typecheck`).

### DEF-11 — Sign-in limit counts successful sign-ins per IP address

- **Severity:** High · **Found:** 30 Nov 2026, system testing · **Requirement:** 16 (N2)
- **Note:** TC-49 checks that the limit blocks repeated wrong passwords, which works. No automated test reproduces this defect yet.
- **Steps:** Sign in successfully 20 times within 15 minutes from one network address, then try once more with the correct password.
- **Expected:** Only failed attempts count toward the limit.
- **Actual:** The 21st attempt gets 429 "Too many sign-in attempts", even with the correct password. On campus, many students share one public IP address (Wi-Fi behind NAT), so after 20 sign-ins in 15 minutes nobody on campus can sign in.
- **Cause:** `loginLimiter` in `server/routes/auth.ts` counts every request, per IP.
- **Suggested fix:** Add `skipSuccessfulRequests: true` to `loginLimiter`, and consider keying the limit on IP + email (`keyGenerator`) so one person's typos don't lock out others.

### DEF-02 — Teaching bookings not limited to the course's dates

- **Severity:** Medium · **Found:** 30 Nov 2026, system testing · **Requirement:** 2 (F2, N10)
- **Steps:** Sign in as andi.wijaya. New booking → Teaching → CS450 (classes from Feb 2027). On the calendar, pick two days next week.
- **Expected:** Refused, or the calendar limited to the course's first and last class dates.
- **Actual:** Accepted (201). The form offers the course dates (20 Feb 2027 – 10 Jun 2027 for CS450), but the calendar lets the user choose any dates and the server does not check them. Reproduced by browser test DEF-02 on 2 Dec 2026: days next week can be picked on the calendar ([screenshot](test-evidence/DEF-02.png)).
- **Suggested fix:** In `createBooking()`, for teaching bookings refuse dates outside `course.startDate` – `course.endDate`; in `NewBookingPage.tsx` add `{ before: course.startDate }` and `{ after: course.endDate }` to `disabledDays`.

### DEF-04 — A VM can be retired or shrunk while it has bookings

- **Severity:** Medium · **Found:** 30 Nov 2026, system testing · **Requirement:** 4, 6 (F12)
- **Steps:** Sign in as budi.lab. Lab resources → Edit CS-VM-01 (in use for CS301) → set status to retired and CPU to 1 → Save.
- **Expected:** Refused while the VM has active or upcoming bookings, or a warning listing them with an option to notify the users.
- **Actual:** Saved. The active booking stays on a retired VM that no longer meets its requirements, and nobody is told.
- **Suggested fix:** In `PUT /vms/:id`, when status changes to `maintenance`/`retired` or specs drop below a booking's requirements, return 409 with the affected bookings unless the request confirms (`force: true`), and notify those users.

### DEF-06 — Sessions cannot be revoked

- **Severity:** Medium · **Found:** 30 Nov 2026, system testing · **Requirement:** 13, 16 (N2)
- **Steps:** Sign in as nadia.rahman in two browsers. Change the password in one, or sign out. Use the other browser (or a copied cookie).
- **Expected:** Old sessions stop working after a password change, a reset, or sign-out.
- **Actual:** They keep working until the token expires (8 hours). A stolen cookie cannot be cut off by changing the password.
- **Cause:** Sessions are stateless JWTs; `requireAuth()` only checks the signature and that the account is active.
- **Suggested fix:** Add a `session_version` column to `users` (schema + migration), put it in the token, compare it in `requireAuth()`, and increase it on password change, reset and sign-out.

### DEF-01 — Teaching booking accepts an end time before the start time

- **Severity:** Low · **Found:** 30 Nov 2026, system testing · **Requirement:** 1 (F2)
- **Steps:** `POST /api/bookings` for a teaching booking with `startTime: "15:00"`, `endTime: "09:00"`.
- **Expected:** 400, as the course form already does ("The class must end after it starts").
- **Actual:** 201 with the reversed times. The website does not offer time fields, so only a direct API call can do this.
- **Suggested fix:** In `createBooking()`, refuse when `endTime <= startTime`.

### DEF-05 — Impossible backup requests wait in the queue forever

- **Severity:** Low · **Found:** 30 Nov 2026, system testing · **Requirement:** 10 (F6)
- **Steps:** Backup reservation asking for 64 CPU cores, 512 GB memory.
- **Expected:** 400 "No backup VM is large enough", because no backup VM has those specs.
- **Actual:** 201, queued. It can never be assigned and the student is never told.
- **Suggested fix:** Before queueing, check that at least one available backup VM meets the requirements; otherwise refuse.

### DEF-08 — Main JavaScript bundle is 993 kB

- **Severity:** Low · **Found:** 30 Nov 2026, `npm run build` warning
- **Impact:** Slower first load on phones and slow campus Wi-Fi.
- **Suggested fix:** Load pages with `React.lazy()` in `src/app/routes.tsx` so each page is its own chunk.

### DEF-09 — Unused dependencies

- **Severity:** Low · **Found:** 30 Nov 2026, code review
- **Actual:** `@mui/material`, `@mui/icons-material`, `react-slick`, `react-dnd`, `react-dnd-html5-backend`, `react-responsive-masonry`, `motion` and `react-popper` are listed in `package.json` but never imported (left from the starting template). A full check on 3 Dec 2026 found four more that are never imported: `@emotion/react`, `@emotion/styled`, `@popperjs/core` and `react-resizable-panels`. The full list is in [TOOLS.md](TOOLS.md), section 8.
- **Suggested fix:** `npm uninstall` them, then `npm run typecheck && npm run build` and run the tests ([TESTING.md](TESTING.md)).

### DEF-12 — Dashboard and My bookings scroll sideways on a phone

- **Severity:** Low · **Found:** 2 Dec 2026, browser testing (Playwright, phone width) · **Requirement:** N5
- **Steps:** Open the website at phone width (390 × 844 px). Sign in as kevin.tan. Open the Dashboard, then My bookings.
- **Expected:** Every page fits the screen with no sideways scrolling (N5).
- **Actual:** At 390 px both pages are 51 px wider than the screen, so they scroll sideways; the booking cards under "My open bookings" run past the right edge ([screenshot](test-evidence/DEF-12.png)). Measured by browser test DEF-12.
- **Impact:** Students mostly check bookings on their phones; the page still works but is awkward to read.
- **Suggested fix:** Find the element that is wider than the screen (browser dev tools at 390 px) and let it shrink or wrap, for example `min-w-0` on flex children and `truncate` or wrapping on long text.

## Closed defects

| ID | Defect | Found by | Fixed in | Verified by |
| -- | ------ | -------- | -------- | ----------- |
| DEF-C1 | Impossible dates such as 2027-03-32 were accepted: JavaScript rolled them over but SQLite's `date()` returned NULL, so the clash check found nothing and two people could book the same VM | Code review | `82ef104`, 30 Nov 2026 | TC-25, UT-02 |
| DEF-C2 | A teaching request could ask for the BACKUP category and hold a backup VM for up to 140 days, skipping the 21-day limit and the queue | Code review | `82ef104`, 30 Nov 2026 | TC-50 |
| DEF-C3 | Requests still pending or being configured after their end date stayed in Lab tasks forever | Code review | `82ef104`, 30 Nov 2026 (scheduler cancels them and emails the user and lab assistants) | UT-07 |
| DEF-C4 | Lab assistants and admins could read temporary passwords and reset links in the Email log and sign in as someone else | Code review | `6e33da0`, 30 Nov 2026 (hidden in the log; migration hides old entries) | TC-12, TC-17 |
| DEF-10 | `REQUIREMENTS.md` still said there was no self-service password reset; `vercel.json` described a static-only deployment that can't run the app; `guidelines/Guidelines.md` was an unfilled template | Documentation review | 3 Dec 2026 (line removed; `vercel.json`, `guidelines/` and other unused template files deleted) | Review |
