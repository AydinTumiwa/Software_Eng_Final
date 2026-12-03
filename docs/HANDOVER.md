# Maintenance handover note

**AI Lab Booking System** · handed over 2 Dec 2026 at commit `21a074e` · repository `AydinTumiwa/Software_Eng_Final`

**State:** complete and running. All 18 original client requirements and 5 of the 6 feedback requests are built; Microsoft sign-in is planned but not built. Of 88 automated tests (unit, API and browser), 79 pass, none fail, and 9 reproduce known defects on purpose; 11 open defects are logged, 3 of them High.

**What it is:** a website where lecturers and the Academic Registry book AI Lab virtual machines for courses, students book backup VMs (21 days max, with a queue), and lab assistants configure, mark ready and purge each VM. One Node.js process serves the React website and the API, with one SQLite file as the database.

**Run it:** Node.js 22.13+ → `npm install` → `npm run dev` → open http://localhost:5173 (sample accounts, password `Password123`). Tests: see [TESTING.md](TESTING.md) (unit and API tests are one command, about 7 seconds; browser tests about 40 seconds with Playwright). Fresh sample data: stop the server, `npm run db:reset`.

**Deploy it:** one Node host (Render, Railway). Build `npm install && npm run build`, start `npm start`. Must set `NODE_ENV=production`, `JWT_SECRET` (32+ random characters), `APP_URL`, and `DATABASE_FILE` on a persistent disk. Optional: `SMTP_*` for real email, `ANTHROPIC_API_KEY` for the AI password helper.

**Routine tasks**

| Task | How |
| ---- | --- |
| Back up the data | Copy the `DATABASE_FILE` (and its `-wal` file) while the server is stopped, or use `sqlite3 <file> ".backup backup.db"` while running |
| Add users | Admin → Users → Register user (a temporary password is emailed) |
| New semester | Academic Registry → Academic schedule → Add course |
| Add or retire a VM | Lab assistant → Lab resources (retire instead of delete once it has bookings) |
| Check emails went out | Lab assistant or admin → Email log (`failed` rows show the SMTP error) |
| Update dependencies | `npm outdated` → update → `npm run typecheck`, then run the tests ([TESTING.md](TESTING.md)) |

**Where to change things:** almost every rule is one setting in `shared/config.ts` — booking limits and timings (`BOOKING_RULES`), who can do what (`PERMISSIONS`), statuses and buttons (`BOOKING_ACTIONS`), VM categories, software and spec lists, password rules. Email wording: `server/services/messages.ts`. Date-based automation: `server/services/scheduler.ts`. A new database column needs `server/db/schema.sql` **and** a new step at the end of `server/db/migrations.ts` (never edit a released step). The README's "Changing things later" table lists every case.

**Fix first** (details and suggested fixes in [DEFECT_LOG.md](DEFECT_LOG.md))

1. **DEF-11** — the sign-in limit also counts successful sign-ins per IP, so on shared campus Wi-Fi everyone is locked out after 20 sign-ins in 15 minutes. One-line fix: `skipSuccessfulRequests: true` in `server/routes/auth.ts`.
2. **DEF-03** — one student can take every backup VM with overlapping requests.
3. **DEF-07** — upgrade `nodemailer` (high-severity advisories) before turning on SMTP.
4. **DEF-02, DEF-04, DEF-06** — teaching dates outside the course, retiring a VM that is in use, sessions that cannot be revoked.
5. **DEF-12** — Dashboard and My bookings scroll sideways on phones.

DEF-01 to DEF-06 each have a test marked `todo` in `docs/test-scripts/api.test.ts` (DEF-02 and DEF-12 also have browser tests); after fixing, remove the `todo` option (or the `test.fail()` line) and the test must pass.

**Things to know**

- Run only **one** server process: the scheduler (every 15 minutes) runs inside it, and two copies would send duplicate emails. SQLite suits one university lab; move to PostgreSQL before running several servers.
- All dates are local server time. Set the host's time zone to Asia/Jakarta (`TZ=Asia/Jakarta`), or bookings will start and end on the wrong day.
- Without `SMTP_HOST`, emails are only saved to the Email log — nobody actually receives them.
- Each AI-assistant message is a paid Claude API call; it is off unless `ANTHROPIC_API_KEY` is set.
- To be confirmed with the client: lab assistants approve bookings (no Academic Registry approval step), and a teaching booking holds its VM all day, not just in class hours.

**Documents:** [README](../README.md) (setup, settings, layout) · [REQUIREMENTS.md](../REQUIREMENTS.md) (requirement → code) · [USER_GUIDE.md](USER_GUIDE.md) (how to use it) · [TESTING.md](TESTING.md) (tests and results) · [DEFECT_LOG.md](DEFECT_LOG.md) · [TOOLS.md](TOOLS.md) (every tool and library used) · [microsoft-sign-in.md](microsoft-sign-in.md) (next feature)

**Contacts:** Team 6 — Michael (team leader), Angel, Aydin, Brainard, Hugo, Jennifer.
