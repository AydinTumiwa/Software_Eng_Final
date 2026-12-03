// Unit tests: shared rules and the date-driven scheduler, run directly
// against a throwaway seeded database (no HTTP). Test IDs (UT-xx) match
// docs/TESTING.md.
//
// Run from the repository root with:
//   node --import tsx --test --test-reporter=spec docs/test-scripts/rules.test.ts docs/test-scripts/api.test.ts

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-booking-unit-'));
process.env.DATABASE_FILE = path.join(dir, 'unit.db');
process.env.SEED_PASSWORD = 'Password123';
process.env.SMTP_HOST = '';

// Server modules open the database when they load, so import them after
// DATABASE_FILE is set.
const { checkPassword, can } = await import('../../shared/config');
const { addDays, daysInclusive, diffDays, isISODate, todayISO } = await import('../../shared/dates');
const { initDatabase, run, get } = await import('../../server/db/database');
const { seedDatabase } = await import('../../server/db/seed');
const { runScheduledTasks } = await import('../../server/services/scheduler');
const { meetsRequirements } = await import('../../server/services/bookings');
const { bookingsRepo } = await import('../../server/repositories/bookings');

const today = todayISO();
const bookingByPurpose = (text: string) => bookingsRepo.list().find((b) => b.purpose.includes(text))!;

before(() => {
  initDatabase();
  seedDatabase();
});

after(() => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows will not delete the database file while this process still has
    // it open. The folder is in the system temp directory, so leaving it is
    // harmless; it must not fail the test run.
  }
});

describe('Shared rules', () => {
  it('UT-01 password rules: 8+ characters, a letter and a number', () => {
    assert.deepEqual(checkPassword('Password123'), []);
    assert.equal(checkPassword('Pass1').length, 1);
    assert.equal(checkPassword('12345678').length, 1);
    assert.equal(checkPassword('abcdefgh').length, 1);
    assert.equal(checkPassword('').length, 3);
  });

  it('UT-02 date helpers count days inclusively and reject impossible dates', () => {
    assert.equal(daysInclusive('2026-12-01', '2026-12-21'), 21);
    assert.equal(diffDays('2026-12-31', '2027-01-01'), 1);
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(isISODate('2027-02-29'), false);
    assert.equal(isISODate('2026-13-01'), false);
    assert.equal(isISODate('2026-12-01'), true);
  });

  it('UT-03 permission lists match the role design', () => {
    assert.equal(can('student', 'bookBackup'), true);
    assert.equal(can('student', 'bookTeaching'), false);
    assert.equal(can('lecturer', 'bookOnBehalf'), false);
    assert.equal(can('academic_registry', 'bookOnBehalf'), true);
    assert.equal(can('lab_assistant', 'manageUsers'), false);
    assert.equal(can('admin', 'manageUsers'), true);
    assert.equal(can(undefined, 'viewReports'), false);
  });

  it('UT-04 a VM meets requirements only when CPU, memory and storage are all big enough', () => {
    const vm = { cpuCores: 8, memoryGb: 32, storageGb: 250 } as any;
    assert.equal(meetsRequirements(vm, { cpuCores: 8, memoryGb: 32, storageGb: 250, software: [] }), true);
    assert.equal(meetsRequirements(vm, { cpuCores: 16, memoryGb: 8, storageGb: 50, software: [] }), false);
    assert.equal(meetsRequirements(vm, { cpuCores: 2, memoryGb: 64, storageGb: 50, software: [] }), false);
    assert.equal(meetsRequirements(vm, { cpuCores: 2, memoryGb: 8, storageGb: 500, software: [] }), false);
  });
});

describe('Scheduler', () => {
  it('UT-05 a ready booking becomes active on its start date', () => {
    const b = bookingByPurpose('CS410');
    assert.equal(b.status, 'ready');
    run('UPDATE bookings SET start_date = ? WHERE id = ?', today, b.id);
    runScheduledTasks();
    assert.equal(bookingsRepo.findById(b.id)!.status, 'active');
  });

  it('UT-06 an active booking past its end date moves to purging with a 2-day purge window', () => {
    const b = bookingByPurpose('CS301');
    const yesterday = addDays(today, -1);
    run('UPDATE bookings SET end_date = ? WHERE id = ?', yesterday, b.id);
    runScheduledTasks();
    const after = bookingsRepo.findById(b.id)!;
    assert.equal(after.status, 'purging');
    assert.equal(after.purgeUntil, addDays(yesterday, 2));
  });

  it('UT-07 a pending request whose dates passed is cancelled automatically', () => {
    const b = bookingByPurpose('IE210');
    assert.equal(b.status, 'pending');
    run('UPDATE bookings SET start_date = ?, end_date = ? WHERE id = ?', addDays(today, -5), addDays(today, -1), b.id);
    runScheduledTasks();
    const after = bookingsRepo.findById(b.id)!;
    assert.equal(after.status, 'cancelled');
    assert.match(after.statusNote ?? '', /automatically/);
  });

  it('UT-08 a backup reservation ending within 3 days gets exactly one reminder', () => {
    const b = bookingByPurpose('model training data'); // Kevin, ends in 2 days
    runScheduledTasks();
    const first = bookingsRepo.findById(b.id)!.reminderSentAt;
    assert.ok(first, 'reminder sent');
    const count = () => get<{ n: number }>("SELECT COUNT(*) AS n FROM email_log WHERE to_email = 'kevin.tan@univ.test' AND subject LIKE '%back up%'")!.n;
    const before = count();
    runScheduledTasks();
    assert.equal(bookingsRepo.findById(b.id)!.reminderSentAt, first);
    assert.equal(count(), before, 'no second reminder');
  });

  it('UT-09 every automatic change is recorded in the history with no actor', () => {
    const b = bookingByPurpose('CS301');
    const last = bookingsRepo.events(b.id).at(-1)!;
    assert.equal(last.toStatus, 'purging');
    assert.equal(last.actorName, null);
  });
});
