# Tools and technologies

Every tool, library and service the AI Lab Booking System uses, and exactly what
it is used for. Versions are the ones in `package.json` (a `^` means that version
or a newer compatible one). Last checked: 3 Dec 2026.

## 1. Languages and runtime

| Tool | Version | Used for |
| ---- | ------- | -------- |
| **TypeScript** | ^6.0.3 | The language of the whole project: the website (`src/`), the server (`server/`) and the rules shared by both (`shared/`). `npm run typecheck` checks the website and the server for type errors. |
| **Node.js** | 22.13 or newer | Runs the server. Its built-in **`node:sqlite`** module is the database driver (`server/db/database.ts`), so no separate database server or native build is needed. Its built-in **test runner** (`node --test`) runs the unit and API tests. |
| **SQLite** | built into Node.js | The database: one file, `server/data/lab-booking.db` by default (`DATABASE_FILE`). Tables are in `server/db/schema.sql`, upgrades in `server/db/migrations.ts`, test data in `server/db/seed.ts`. |
| **SQL** | — | Every query is written by hand in `server/repositories/` (one file per table), always with parameters, never string-joined values. |
| **HTML / CSS** | — | `index.html` is the single page the website loads into. Styles are in `src/styles/` (`theme.css` holds the colours, light and dark mode, and print styles). |

## 2. Server (back end)

| Package | Version | Used for | Where |
| ------- | ------- | -------- | ----- |
| **Express** | ^4.22.3 | The web server: every API endpoint (`/api/...`), and in production it also serves the built website from `dist/` | `server/index.ts`, `server/routes/*.ts` |
| **helmet** | ^8.3.0 | Security headers on every response: Content Security Policy (only allows images from this site and the Cloudinary login photo), HSTS, no-sniff, frame blocking | `server/index.ts` |
| **express-rate-limit** | ^7.5.1 | Limits per IP address in 15 minutes: 20 sign-in attempts, 5 password-reset emails, 15 set-password attempts, 30 AI assistant messages | `server/routes/auth.ts` |
| **cookie-parser** | ^1.4.7 | Reads the session cookie sent by the browser | `server/index.ts` |
| **jsonwebtoken** | ^9.0.3 | Creates and checks the signed session token stored in the httpOnly cookie (lifetime `SESSION_HOURS`, signed with `JWT_SECRET`) | `server/auth.ts` |
| **bcryptjs** | ^2.4.3 | Hashes passwords (cost 10) when accounts are created, seeded, reset or changed, and checks them at sign-in | `server/routes/auth.ts`, `server/routes/users.ts`, `server/db/seed.ts` |
| **nodemailer** | ^6.10.1 | Sends the emails (new request to lab assistants, system ready, backup reminder, queue assignment, temporary password, reset link) through SMTP when `SMTP_HOST` is set. Every email is also written to the Email log page | `server/services/email.ts` |
| **@anthropic-ai/sdk** | ^1.14.0 | Calls the Claude API for the AI password-help assistant on the Forgot password page. Only active when `ANTHROPIC_API_KEY` is set; model from `AI_MODEL` | `server/services/passwordHelp.ts` |
| **tsx** | ^4.23.15 | Runs the TypeScript server directly, without a compile step: `npm run dev` (with auto-reload), `npm start`, `npm run db:reset`, and the tests | `package.json` scripts |

The scheduler (start/end bookings by date, backup reminders, the backup queue) is
plain Node.js code using `setInterval` every 15 minutes
(`server/services/scheduler.ts`); no extra package.

## 3. Website (front end)

| Package | Version | Used for | Where |
| ------- | ------- | -------- | ----- |
| **React** + **React DOM** | ^18.3.1 | Builds every page and component of the website | `src/main.tsx`, `src/app/` |
| **React Router** | 7.13.0 | Page URLs, links, and the sign-in / role guards that redirect people to the right page | `src/app/routes.tsx`, `src/app/App.tsx`, `src/app/auth/AuthContext.tsx` |
| **Tailwind CSS** | 4.1.12 | All layout and styling, written as utility classes in the components | `src/styles/tailwind.css`, every `.tsx` file |
| **tw-animate-css** | 1.3.8 | Open/close animations for dialogs, side panels and menus | `src/styles/tailwind.css` |
| **shadcn/ui** (copied into the project, not installed) | — | Ready-made accessible components, kept in `src/app/components/ui/`. Used: button, badge, card, input, textarea, label, select, checkbox, switch, tabs, table, dialog, sheet, dropdown menu, popover, avatar, calendar, toaster | `src/app/components/ui/` |
| **Radix UI** primitives | 1.x–2.x | The behaviour and keyboard/screen-reader support under the shadcn components: Dialog (confirm and edit dialogs, booking detail side panel, mobile menu), Dropdown Menu (user menu in the header), Select (all drop-down fields), Popover (date picker), Tabs (My bookings, Lab resources), Checkbox (software list on New booking and Lab resources), Switch (account active on Users), Avatar (user initials), Label, Slot (buttons used as links) | `src/app/components/ui/*.tsx` |
| **class-variance-authority**, **clsx**, **tailwind-merge** | 0.7.1, 2.1.1, 3.2.0 | Button and badge variants (`cva`) and the `cn()` helper that combines Tailwind classes without conflicts | `src/app/components/ui/button.tsx`, `badge.tsx`, `utils.ts` |
| **lucide-react** | 0.487.0 | All icons (menu, calendar, status, actions) | pages, `navigation.tsx`, components |
| **react-day-picker** | 8.10.1 | The range calendar on New booking: click the first day, then the last; days beyond the allowed length are disabled | `src/app/components/ui/calendar.tsx`, `DateRangeField.tsx`, `NewBookingPage.tsx` |
| **date-fns** | 3.6.0 | Date library that react-day-picker 8 needs to work (not imported by our own code, which uses `shared/dates.ts`) | dependency of react-day-picker |
| **Recharts** | 2.15.2 | The two bar charts on the Dashboard: bookings per VM category and bookings per status | `src/app/pages/DashboardPage.tsx` |
| **jsPDF** | ^4.2.1 | **Export PDF** on the Reports page: draws the monthly report as an A4 PDF (summary, tables, charts, page numbers). Loaded only when the button is clicked | `src/app/utils/reportPdf.ts` |
| **Sonner** | 2.0.3 | The short pop-up messages ("Booking submitted", errors) | `src/app/components/ui/sonner.tsx`, pages |
| **next-themes** | 0.4.6 | Light / dark mode switch, remembered in the browser | `src/app/App.tsx`, `ThemeToggle.tsx` |

## 4. Build and development tools

| Tool | Version | Used for |
| ---- | ------- | -------- |
| **npm** | comes with Node.js | Installs the packages (`npm install`) and runs the project scripts (`dev`, `build`, `start`, `db:reset`, `typecheck`) |
| **Vite** | 6.3.5 | Development server for the website on port 5173 with instant reload, forwards `/api` to the API on port 3001, and builds the production website into `dist/` (`npm run build`) |
| **@vitejs/plugin-react** | 4.7.0 | Lets Vite compile React (JSX) and reload components without losing their state |
| **@tailwindcss/vite** | 4.1.12 | Lets Vite generate the Tailwind CSS |
| **concurrently** | ^9.2.5 | `npm run dev` starts the API and the website together in one terminal (blue `api`, green `web`) |
| **@types/...** (node, react, react-dom, express, cookie-parser, jsonwebtoken, bcryptjs, nodemailer) | — | Type definitions so TypeScript can check code that uses these packages |

## 5. Testing and quality

Details and results: [TESTING.md](TESTING.md).

| Tool | Version | Used for |
| ---- | ------- | -------- |
| **Node.js test runner** (`node:test`) | built in | Unit tests (`docs/test-scripts/rules.test.ts`) and system/API tests (`docs/test-scripts/api.test.ts`) against a throwaway seeded database |
| **Playwright** | 1.65.2 (installed with `--no-save`, not a project dependency) | Browser tests (`docs/test-scripts/ui.spec.ts`): drives the real website in Chrome as each role and saves a screenshot per test to `docs/test-evidence/` |
| **Google Chrome** | 158 | The browser Playwright drives (`channel: 'chrome'` in `docs/test-scripts/playwright.config.ts`) |
| **TypeScript compiler** (`tsc`) | ^6.0.3 | Static check: `npm run typecheck` |
| **npm audit** | comes with npm | Checks the packages for known security advisories (found DEF-07) |

## 6. Outside services

| Service | Used for | Needed? |
| ------- | -------- | ------- |
| **SMTP email server** (e.g. the university's, or Gmail) | Actually delivering the emails | Optional; without it emails only go to the Email log page |
| **Anthropic Claude API** | The AI password-help assistant | Optional, paid per message; off unless `ANTHROPIC_API_KEY` is set |
| **Cloudinary** | Hosts the campus building photo on the sign-in page | Used by `src/app/pages/LoginPage.tsx` |
| **Render or Railway** (recommended) | Hosting the Node server with automatic HTTPS and a persistent disk for the database | For deployment; see the README |
| **Microsoft Entra ID** | Planned university account sign-in | Not built yet; see [microsoft-sign-in.md](microsoft-sign-in.md) |

## 7. Team and development tools

| Tool | Used for |
| ---- | -------- |
| **Git** | Version control |
| **GitHub** (`AydinTumiwa/Software_Eng_Final`) | Hosting the code, feature branch `feature/lab-booking-system`, and pull requests to merge into `main` |
| **Visual Studio Code** | Code editor (`.vscode/settings.json`) |
| **HCI project template** | The first commit started from the team's earlier HCI course project (a React + Vite + Tailwind + shadcn/ui setup), which was then rebuilt into this system |

## 8. Installed but not used

These are in `package.json` but nothing in the running app imports them. They are
left from the starting template ([DEFECT_LOG.md](DEFECT_LOG.md), DEF-09) and can
be removed with `npm uninstall`, followed by `npm run typecheck`, `npm run build`
and the tests.

- **Never imported:** `@mui/material`, `@mui/icons-material`, `@emotion/react`,
  `@emotion/styled`, `@popperjs/core`, `react-popper`, `motion`, `react-dnd`,
  `react-dnd-html5-backend`, `react-slick`, `react-responsive-masonry`,
  `react-resizable-panels`.
- **Only used by shadcn components that no page uses:** `cmdk` (command),
  `embla-carousel-react` (carousel), `input-otp`, `react-hook-form` (form),
  `vaul` (drawer), and the Radix packages for accordion, alert dialog, aspect
  ratio, collapsible, context menu, hover card, menubar, navigation menu,
  progress, radio group, scroll area, separator, slider, toggle, toggle group
  and tooltip. Keep these if you might use those components later; they are
  left out of the built website automatically, so they don't slow it down.
