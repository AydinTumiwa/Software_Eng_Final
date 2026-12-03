// Browser tests: Playwright drives the real website in Chrome as each kind of
// user, on a fresh copy of the sample data. Test IDs (UI-xx, DEF-xx) match
// docs/TESTING.md. A screenshot of every test is saved in docs/test-evidence/.
//
// Run from the repository root (see docs/TESTING.md):
//   npm run build
//   npx playwright test -c docs/test-scripts/playwright.config.ts
//
// Tests run in file order and later ones use bookings that earlier ones made.
// Tests marked test.fail() reproduce open defects: they describe the correct
// behaviour and are expected to fail until the defect is fixed.

import { expect, test, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PASSWORD = 'Password123';
const evidenceDir = fileURLToPath(new URL('../test-evidence/', import.meta.url));
fs.mkdirSync(evidenceDir, { recursive: true });

// --- Helpers -----------------------------------------------------------------

// Sign-in is limited to 20 attempts per 15 minutes per address (and DEF-11
// counts successful ones too), so each account signs in through the form once
// and later tests reuse its session cookie.
type Session = Awaited<ReturnType<import('@playwright/test').BrowserContext['storageState']>>;
const sessions = new Map<string, Session>();

async function signInWithForm(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function pageAs(browser: Browser, email: string, viewport?: { width: number; height: number }): Promise<Page> {
  let state = sessions.get(email);
  if (!state) {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await signInWithForm(p, email);
    await p.waitForURL('**/app/dashboard');
    state = await ctx.storageState();
    sessions.set(email, state);
    await ctx.close();
  }
  const ctx = await browser.newContext({ storageState: state, ...(viewport ? { viewport } : {}) });
  return ctx.newPage();
}

// YYYY-MM-DD, `days` from today, in local time (the server uses local time too).
function day(days: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

const monthLabel = (d: Date) => d.toLocaleString('en-US', { month: 'long', year: 'numeric' });

// The button for one day on the booking calendar, moving forward a month at a
// time until that month is shown.
async function calendarDay(page: Page, d: Date) {
  const grid = page.getByRole('grid', { name: monthLabel(d) });
  for (let i = 0; i < 24 && !(await grid.isVisible()); i++) {
    await page.getByRole('button', { name: 'Go to next month' }).click();
  }
  return grid.locator('button[name="day"]:not(.day-outside)').filter({ hasText: new RegExp(`^${d.getDate()}$`) });
}

const sidebar = (page: Page) => page.locator('aside');

// Saves one screenshot per test as evidence, named after the test ID.
let current: Page | null = null;
test.afterEach(async ({}, testInfo) => {
  if (!current || current.isClosed()) return;
  const id = testInfo.title.split(' ')[0];
  await current.screenshot({ path: `${evidenceDir}${id}.png` }).catch(() => undefined);
  await current.context().close();
  current = null;
});

// --- 1. Signing in -------------------------------------------------------------

test('UI-01 a wrong password shows an error and stays on the sign-in page', async ({ browser }) => {
  const page = (current = await browser.newPage());
  await signInWithForm(page, 'kevin.tan@univ.test', 'wrong-pass1');
  await expect(page.getByText('Incorrect email or password.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('UI-02 opening a page while signed out goes to the sign-in page', async ({ browser }) => {
  const page = (current = await browser.newPage());
  await page.goto('/app/bookings');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('#email')).toBeVisible();
});

// --- 2. Each role sees only its own menu (N3) ------------------------------

const ALL_PAGES = ['Dashboard', 'New booking', 'My bookings', 'Backup queue', 'Academic schedule', 'Lab resources', 'Lab tasks', 'All bookings', 'Reports', 'Users', 'Email log'];
const ROLE_MENUS: [string, string, string, string[]][] = [
  ['UI-03', 'Student', 'kevin.tan@univ.test', ['Dashboard', 'New booking', 'My bookings', 'Backup queue', 'Academic schedule', 'Lab resources']],
  ['UI-04', 'Lecturer', 'andi.wijaya@univ.test', ['Dashboard', 'New booking', 'My bookings', 'Backup queue', 'Academic schedule', 'Lab resources']],
  ['UI-05', 'Lab Assistant', 'budi.lab@univ.test', ['Dashboard', 'My bookings', 'Backup queue', 'Academic schedule', 'Lab resources', 'Lab tasks', 'All bookings', 'Reports', 'Email log']],
  ['UI-06', 'Academic Registry', 'registry@univ.test', ['Dashboard', 'New booking', 'My bookings', 'Backup queue', 'Academic schedule', 'Lab resources', 'All bookings', 'Reports']],
  ['UI-07', 'Administrator', 'admin@univ.test', ALL_PAGES],
];

for (const [id, role, email, visible] of ROLE_MENUS) {
  test(`${id} ${role}: signing in shows only that role's pages in the menu`, async ({ browser }) => {
    const page = (current = await pageAs(browser, email));
    await page.goto('/app/dashboard');
    for (const name of ALL_PAGES) {
      const item = sidebar(page).getByRole('button', { name, exact: true });
      if (visible.includes(name)) await expect(item, `${name} should be shown`).toBeVisible();
      else await expect(item, `${name} should be hidden`).toHaveCount(0);
    }
  });
}

test('UI-08 a first sign-in must change the temporary password before anything else', async ({ browser }) => {
  const page = (current = await browser.newPage());
  await signInWithForm(page, 'tasya.halim@univ.test');
  await expect(page).toHaveURL(/\/change-password/);
  await page.goto('/app/bookings');
  await expect(page).toHaveURL(/\/change-password/);
  await page.locator('#current-password').fill(PASSWORD);
  await page.locator('#new-password').fill('Tasya2026x');
  await page.locator('#confirm-password').fill('Tasya2026x');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard/);
});

// --- 3. Booking a backup VM (F1, F3, F5, N4) ---------------------------------

async function startBackupBooking(page: Page, purpose: string) {
  await page.goto('/app/book');
  await page.locator('#purpose').fill(purpose);
  await page.getByRole('button', { name: 'Next', exact: true }).click(); // 1. Details → 2. Requirements
  await expect(page.getByText('Only VMs with at least this much CPU')).toBeVisible();
}

test('UI-09 the backup calendar does not allow more than 21 days', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'kevin.tan@univ.test'));
  await startBackupBooking(page, 'UI-09 calendar check');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); // → 3. Dates & VM
  await (await calendarDay(page, day(40))).click();
  await expect(page.getByText(/Now click the end date/)).toBeVisible();
  await expect(await calendarDay(page, day(60))).toBeEnabled(); // day 21
  await expect(await calendarDay(page, day(61))).toBeDisabled(); // day 22
});

test('UI-10 a student books a backup VM through all four steps', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'kevin.tan@univ.test'));
  await startBackupBooking(page, 'UI-10 FYP model training');
  await page.getByRole('button', { name: 'Next', exact: true }).click(); // → 3. Dates & VM
  await (await calendarDay(page, day(40))).click(); // two clicks: start …
  await (await calendarDay(page, day(45))).click(); // … and end
  await expect(page.getByText('(6 days)')).toBeVisible();
  await expect(page.getByRole('button', { name: /Assign automatically/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click(); // → 4. Review
  await page.getByRole('button', { name: 'Submit booking' }).click();
  await expect(page).toHaveURL(/\/app\/bookings/);
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'UI-10 FYP model training' }).first();
  await expect(card.getByText('Awaiting lab assistant')).toBeVisible();
});

test('UI-11 an unfinished booking is kept after visiting another page', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'kevin.tan@univ.test'));
  await startBackupBooking(page, 'UI-11 unfinished booking');
  await sidebar(page).getByRole('button', { name: 'My bookings', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/bookings/);
  await sidebar(page).getByRole('button', { name: 'New booking', exact: true }).click();
  await expect(page.getByText('We kept the booking you started earlier')).toBeVisible();
  await expect(page.getByText('Only VMs with at least this much CPU')).toBeVisible(); // back on step 2
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#purpose')).toHaveValue('UI-11 unfinished booking');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('#purpose')).toHaveValue('');
});

// --- 4. Lab assistant and lecturer work (F2, F8) -----------------------------

test('UI-12 the lab assistant starts configuring and marks the VM ready; the student sees it', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'budi.lab@univ.test'));
  await page.goto('/app/lab-tasks');
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'UI-10 FYP model training' }).first();
  await card.getByRole('button', { name: 'Start configuring' }).click();
  await expect(card.getByText('Being configured')).toBeVisible();
  await card.getByRole('button', { name: 'Mark system ready' }).click();
  await expect(page.getByText(/Mark system ready: booking #/)).toBeVisible();

  const student = await pageAs(browser, 'kevin.tan@univ.test');
  await student.goto('/app/bookings');
  const mine = student.locator('[data-slot="card"]').filter({ hasText: 'UI-10 FYP model training' }).first();
  await expect(mine.getByText('System ready')).toBeVisible();
  await page.context().close();
  current = student;
});

test('UI-13 a lecturer books a VM from the academic schedule with the course filled in', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'andi.wijaya@univ.test'));
  await page.goto('/app/schedule');
  await page.getByRole('row').filter({ hasText: 'CS450' }).getByRole('button', { name: 'Book VM' }).click();
  await expect(page.getByText('CS450 Natural Language Processing')).toBeVisible();
  await expect(page.locator('#purpose')).toHaveValue('CS450 Natural Language Processing practical sessions');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: /Use the course dates/ }).click();
  await expect(page.getByRole('button', { name: /Assign automatically/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(/Tuesdays 13:00–15:30/)).toBeVisible(); // class time from the course
  await page.getByRole('button', { name: 'Submit booking' }).click();
  await expect(page).toHaveURL(/\/app\/bookings/);
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'CS450 Natural Language Processing' }).first();
  await expect(card.getByText('Awaiting lab assistant')).toBeVisible();
});

// --- 5. Queue, ending early, resources, accounts (F6, F9, F12, F10) ---------

test('UI-14 a student sees their place in the backup queue but not who the others are', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'fajar.pratama@univ.test'));
  await page.goto('/app/queue');
  await expect(page.getByText('You', { exact: true })).toBeVisible();
  await expect(page.getByText('Another student').first()).toBeVisible();
  await expect(page.getByText('Rizky Hidayat')).toHaveCount(0);
});

test('UI-15 a student ends a booking early and it moves to purging', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'nadia.rahman@univ.test'));
  await page.goto('/app/bookings');
  const card = page.locator('[data-slot="card"]').filter({ hasText: 'In use' }).first();
  await card.getByRole('button', { name: 'End booking early' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#action-note').fill('Finished my experiments');
  await dialog.getByRole('button', { name: 'End booking early' }).click();
  await expect(page.getByText(/End booking early: booking #/)).toBeVisible();
  await page.getByRole('tab', { name: /Past/ }).click();
  await expect(page.getByText('Purging').first()).toBeVisible();
});

test('UI-16 the lab assistant adds a VM to the lab resources', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'budi.lab@univ.test'));
  await page.goto('/app/resources');
  await page.getByRole('button', { name: 'Add VM' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#vm-name').fill('TEST-VM-99');
  await dialog.locator('#vm-cpu').fill('8');
  await dialog.locator('#vm-mem').fill('32');
  await dialog.locator('#vm-disk').fill('500');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('VM saved')).toBeVisible();
  await expect(page.getByText('TEST-VM-99')).toBeVisible();
});

test('UI-17 the admin registers a user and sees the temporary password once', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'admin@univ.test'));
  await page.goto('/app/users');
  await page.getByRole('button', { name: 'Register user' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#u-name').fill('Uji Coba');
  await dialog.locator('#u-email').fill('uji.coba@univ.test');
  await dialog.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('Temporary password for Uji Coba')).toBeVisible();
  await expect(page.getByRole('dialog').locator('code')).toHaveText(/^Lab-[a-z]{4}-\d{4}$/);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('uji.coba@univ.test')).toBeVisible();
});

// --- 6. Reports, password reset, dark mode (client feedback) ---------------

test('UI-18 the monthly report downloads as a PDF and as a CSV', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'registry@univ.test'));
  await page.goto('/app/reports');
  await expect(page.getByText('Most booked VM')).toBeVisible();

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  const pdfBytes = fs.readFileSync(await pdf.path());
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdfBytes.length).toBeGreaterThan(10_000);

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain(',');
});

test('UI-19 forgot password: the reset link sets a new password and signs the user in', async ({ browser }) => {
  const page = (current = await browser.newPage());
  await page.goto('/login');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.locator('#reset-email').fill('clara.lim@univ.test');
  await page.getByRole('button', { name: 'Email me a reset link' }).click();
  await page.getByRole('link', { name: 'Open the reset link' }).click();
  await page.locator('#new-password').fill('Clara2026x');
  await page.locator('#confirm-password').fill('Clara2026x');
  await page.getByRole('button', { name: 'Save password and sign in' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard/);
  await expect(page.getByText('Welcome, Clara Lim')).toBeVisible();
});

test('UI-20 dark mode can be switched on and stays on after a reload', async ({ browser }) => {
  const page = (current = await pageAs(browser, 'kevin.tan@univ.test'));
  await page.goto('/app/dashboard');
  await page.getByRole('button', { name: 'Toggle dark mode' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

// --- 7. Known defects (expected to fail until fixed; see docs/DEFECT_LOG.md) --

test('DEF-02 a teaching booking cannot use dates outside the course', async ({ browser }) => {
  test.fail(true, 'DEF-02 open: the calendar and the server accept any dates');
  const page = (current = await pageAs(browser, 'andi.wijaya@univ.test'));
  await page.goto('/app/schedule');
  await page.getByRole('row').filter({ hasText: 'CS450' }).getByRole('button', { name: 'Book VM' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  // CS450's classes start about 80 days from now; pick days next week.
  const start = await calendarDay(page, day(7));
  await expect(start, 'days before the course should not be selectable').toBeDisabled({ timeout: 3_000 });
});

test('DEF-12 the Dashboard and My bookings fit a phone screen', async ({ browser }) => {
  test.fail(true, 'DEF-12 open: the pages scroll sideways on a phone');
  const page = (current = await pageAs(browser, 'kevin.tan@univ.test', { width: 390, height: 844 }));
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.goto('/app/dashboard');
  await expect(page.getByText('My open bookings')).toBeVisible();
  const dashboard = await overflow();
  await page.goto('/app/bookings');
  await expect(page.getByRole('tab', { name: /Current/ })).toBeVisible();
  const bookings = await overflow();
  await page.goto('/app/dashboard'); // screenshot of the dashboard as evidence
  await expect(page.getByText('My open bookings')).toBeVisible();
  expect({ dashboard, bookings }).toEqual({ dashboard: 0, bookings: 0 });
});
