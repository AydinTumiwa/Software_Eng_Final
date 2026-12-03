// System tests: the real server, a fresh seeded database, real HTTP requests.
// Test IDs (TC-xx) match docs/TESTING.md. Tests run in order and later ones
// build on the state earlier ones leave behind, as a real user session would.
//
// Run from the repository root with:
//   node --import tsx --test --test-reporter=spec docs/test-scripts/rules.test.ts docs/test-scripts/api.test.ts

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Client, PASSWORD, day, signIn, startServer, type TestServer } from './helpers';

let server: TestServer;
let base: string;
let admin: Client, registry: Client, lab: Client, andi: Client, maya: Client;
let kevin: Client, nadia: Client, clara: Client, fajar: Client, rizky: Client;
let testStudentPassword = '';

const vmId = async (name: string) => (await admin.get('/vms')).body.find((v: any) => v.name === name).id as number;
const courseId = async (code: string) => (await admin.get('/courses')).body.find((c: any) => c.code === code).id as number;
const emailCount = async () => (await admin.get('/emails')).body.length as number;
const myBooking = async (c: Client, pred: (b: any) => boolean) => (await c.get('/bookings')).body.find(pred);

before(async () => {
  server = await startServer(3901);
  base = server.url;
  [admin, registry, lab, andi, maya, kevin, nadia, clara, fajar, rizky] = await Promise.all(
    [
      'admin@univ.test',
      'registry@univ.test',
      'budi.lab@univ.test',
      'andi.wijaya@univ.test',
      'maya.putri@univ.test',
      'kevin.tan@univ.test',
      'nadia.rahman@univ.test',
      'clara.lim@univ.test',
      'fajar.pratama@univ.test',
      'rizky.hidayat@univ.test',
    ].map((e) => signIn(base, e)),
  );
});

after(async () => {
  await server?.stop();
});

describe('1. Sample data and system start', () => {
  it('TC-01 seeds at least 10 records per main table', async () => {
    assert.equal((await admin.get('/users')).body.length, 13);
    assert.equal((await admin.get('/vms')).body.length, 12);
    assert.equal((await admin.get('/courses')).body.length, 11);
    assert.equal((await admin.get('/bookings?scope=all')).body.length, 16);
  });

  it('TC-02 seeded bookings cover every status', async () => {
    const statuses = new Set((await admin.get('/bookings?scope=all')).body.map((b: any) => b.status));
    for (const s of ['queued', 'pending', 'configuring', 'ready', 'active', 'purging', 'completed', 'rejected', 'cancelled']) {
      assert.ok(statuses.has(s), `missing status ${s}`);
    }
  });

  it('TC-03 /meta reports demo mode and email-log delivery', async () => {
    const meta = (await new Client(base).get('/meta')).body;
    assert.equal(meta.demoMode, true);
    assert.equal(meta.emailDelivery, 'log');
    assert.equal(meta.aiHelp, false);
    assert.ok(meta.demoAccounts.length >= 5);
  });
});

describe('2. Sign-in and sessions', () => {
  it('TC-04 correct credentials sign in and set an httpOnly, SameSite=Strict cookie', async () => {
    const c = new Client(base);
    const res = await c.post('/auth/login', { email: 'kevin.tan@univ.test', password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(res.body.role, 'student');
    assert.equal(res.body.passwordHash, undefined, 'password hash must never be sent');
    const cookie = res.headers.get('set-cookie') ?? '';
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
  });

  it('TC-05 a wrong password and an unknown email get the same 401 message', async () => {
    const wrong = await new Client(base).post('/auth/login', { email: 'kevin.tan@univ.test', password: 'nope12345' });
    const unknown = await new Client(base).post('/auth/login', { email: 'nobody@univ.test', password: 'nope12345' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.error, unknown.body.error);
  });

  it('TC-06 an SQL-injection style email is rejected', async () => {
    const res = await new Client(base).post('/auth/login', { email: "' OR 1=1 --", password: "' OR '1'='1" });
    assert.equal(res.status, 401);
  });

  it('TC-07 every API route needs a session', async () => {
    for (const url of ['/bookings', '/vms', '/courses', '/notifications', '/stats/dashboard']) {
      const res = await new Client(base).get(url);
      assert.equal(res.status, 401, url);
      assert.equal(res.body.code, 'UNAUTHENTICATED');
    }
  });

  it('TC-08 a forged session cookie is refused', async () => {
    const c = new Client(base);
    c.cookie = 'lab_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.forged';
    assert.equal((await c.get('/auth/me')).status, 401);
  });

  it('TC-09 sign-out ends the session', async () => {
    const c = await signIn(base, 'nadia.rahman@univ.test');
    assert.equal((await c.post('/auth/logout')).status, 200);
    assert.equal((await c.get('/auth/me')).status, 401);
  });

  it('TC-10 security headers are sent', async () => {
    const res = await new Client(base).get('/meta');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('content-security-policy'));
    assert.ok(res.headers.get('x-frame-options'));
  });
});

describe('3. Accounts and passwords', () => {
  it('TC-11 a first-time user is blocked until the temporary password is changed', async () => {
    const tasya = await signIn(base, 'tasya.halim@univ.test');
    assert.equal((await tasya.get('/auth/me')).body.mustChangePassword, true);
    const blocked = await tasya.get('/bookings');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'PASSWORD_CHANGE_REQUIRED');

    const weak = await tasya.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'short' });
    assert.equal(weak.status, 400);
    const same = await tasya.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: PASSWORD });
    assert.equal(same.status, 400);
    const noNumber = await tasya.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'onlyletters' });
    assert.equal(noNumber.status, 400);

    const ok = await tasya.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'NewPass2026' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.mustChangePassword, false);
    assert.equal((await tasya.get('/bookings')).status, 200);
  });

  it('TC-12 the admin registers a user; the temporary password is shown once and hidden in the email log', async () => {
    const res = await admin.post('/users', { name: 'Test Student', email: 'test.student@univ.test', role: 'student', program: 'CS', studentId: '2024390099' });
    assert.equal(res.status, 201);
    const temp = res.body.temporaryPassword as string;
    testStudentPassword = temp;
    assert.match(temp, /^Lab-[a-z]{4}-\d{4}$/);
    const mail = (await admin.get('/emails')).body.find((e: any) => e.to === 'test.student@univ.test');
    assert.ok(mail, 'account email logged');
    assert.ok(!mail.body.includes(temp), 'temporary password must not appear in the log');
    assert.ok(mail.body.includes('[hidden in the email log]'));

    const fresh = await signIn(base, 'test.student@univ.test', temp);
    assert.equal((await fresh.get('/auth/me')).body.mustChangePassword, true);
  });

  it('TC-13 a duplicate email is refused', async () => {
    const res = await admin.post('/users', { name: 'Dup', email: 'KEVIN.TAN@univ.test', role: 'student' });
    assert.equal(res.status, 400);
  });

  it('TC-14 the admin cannot deactivate their own account', async () => {
    const me = (await admin.get('/auth/me')).body;
    assert.equal((await admin.patch(`/users/${me.id}`, { isActive: false })).status, 400);
  });

  it('TC-15 a deactivated user cannot sign in and their open session stops working', async () => {
    const user = (await admin.get('/users')).body.find((u: any) => u.email === 'test.student@univ.test');
    const session = await signIn(base, 'test.student@univ.test', testStudentPassword);
    assert.equal((await admin.patch(`/users/${user.id}`, { isActive: false })).status, 200);
    assert.equal((await session.get('/auth/me')).status, 401, 'open session stops at once');
    const res = await new Client(base).post('/auth/login', { email: 'test.student@univ.test', password: testStudentPassword });
    assert.equal(res.status, 403);
  });

  it('TC-16 forgot password answers the same for known and unknown emails', async () => {
    const known = await new Client(base).post('/auth/forgot-password', { email: 'clara.lim@univ.test' });
    const unknown = await new Client(base).post('/auth/forgot-password', { email: 'ghost@univ.test' });
    assert.equal(known.status, 200);
    assert.equal(unknown.status, 200);
    assert.equal(known.body.message, unknown.body.message);
    assert.ok(known.body.demoLink, 'demo link shown in demo mode without SMTP');
    assert.equal(unknown.body.demoLink, undefined);
  });

  it('TC-17 a reset link sets a new password, signs the user in, and works only once', async () => {
    const { demoLink } = (await new Client(base).post('/auth/forgot-password', { email: 'rizky.hidayat@univ.test' })).body;
    const token = new URL(demoLink, base).searchParams.get('token')!;
    assert.equal((await new Client(base).get(`/auth/reset-password/check?token=${token}`)).body.valid, true);

    const c = new Client(base);
    const res = await c.post('/auth/reset-password', { token, newPassword: 'Reset2026x' });
    assert.equal(res.status, 200);
    assert.equal((await c.get('/auth/me')).body.email, 'rizky.hidayat@univ.test');
    assert.equal((await new Client(base).post('/auth/reset-password', { token, newPassword: 'Again2026x' })).status, 400);
    assert.equal((await new Client(base).post('/auth/login', { email: 'rizky.hidayat@univ.test', password: 'Reset2026x' })).status, 200);
    const mail = (await admin.get('/emails')).body.find((e: any) => e.to === 'rizky.hidayat@univ.test' && /reset/i.test(e.subject));
    assert.ok(!mail.body.includes(token), 'reset token must not appear in the log');
  });

  it('TC-18 the AI password-help endpoint is off without an API key', async () => {
    const res = await new Client(base).post('/auth/password-help', { messages: [{ role: 'user', content: 'I forgot my password' }] });
    assert.equal(res.status, 503);
    assert.match(res.body.error, /not set up/);
  });
});

describe('4. Permissions', () => {
  it('TC-19 a student cannot open admin or staff endpoints', async () => {
    assert.equal((await kevin.get('/users')).status, 403);
    assert.equal((await kevin.get('/emails')).status, 403);
    assert.equal((await kevin.get('/reports/monthly')).status, 403);
    assert.equal((await kevin.get('/bookings?scope=all')).status, 403);
    assert.equal((await kevin.post('/vms', {})).status, 403);
    assert.equal((await kevin.post('/courses', {})).status, 403);
  });

  it('TC-20 a student only sees their own bookings', async () => {
    const mine = (await kevin.get('/bookings')).body;
    assert.ok(mine.length > 0);
    const me = (await kevin.get('/auth/me')).body;
    assert.ok(mine.every((b: any) => b.userId === me.id || b.bookedById === me.id));
    const other = (await admin.get('/bookings?scope=all')).body.find((b: any) => b.userEmail === 'nadia.rahman@univ.test');
    assert.equal((await kevin.get(`/bookings/${other.id}`)).status, 404);
  });

  it('TC-21 a student cannot make a teaching reservation', async () => {
    const res = await kevin.post('/bookings', {
      type: 'teaching', courseId: await courseId('CS450'), startDate: day(80), endDate: day(90),
      requirements: { cpuCores: 2, memoryGb: 4, storageGb: 50, software: [] }, purpose: 'x',
    });
    assert.equal(res.status, 403);
  });

  it('TC-22 a lecturer cannot book a course taught by someone else', async () => {
    const res = await maya.post('/bookings', {
      type: 'teaching', courseId: await courseId('CS450'), startDate: day(80), endDate: day(90),
      requirements: { cpuCores: 2, memoryGb: 4, storageGb: 50, software: [] }, purpose: 'x',
    });
    assert.equal(res.status, 403);
  });

  it('TC-23 the backup queue hides other students from students but not from staff', async () => {
    const asStudent = (await nadia.get('/bookings/queue')).body;
    assert.ok(asStudent.length >= 2);
    assert.ok(asStudent.every((b: any) => b.userName === 'Another student'));
    const asStaff = (await lab.get('/bookings/queue')).body;
    assert.ok(asStaff.some((b: any) => b.userName === 'Fajar Pratama'));
  });
});

describe('5. Booking rules', () => {
  const req = { cpuCores: 4, memoryGb: 8, storageGb: 50, software: ['Python 3'] };

  it('TC-24 a backup reservation longer than 21 days is refused', async () => {
    const res = await kevin.post('/bookings', { type: 'backup', startDate: day(30), endDate: day(51), requirements: req, purpose: 'FYP' });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /21 days/);
  });

  it('TC-25 a start date in the past, an end before the start, and an impossible date are refused', async () => {
    const base = { type: 'backup', requirements: req, purpose: 'FYP' };
    assert.equal((await kevin.post('/bookings', { ...base, startDate: day(-1), endDate: day(3) })).status, 400);
    assert.equal((await kevin.post('/bookings', { ...base, startDate: day(5), endDate: day(3) })).status, 400);
    assert.equal((await kevin.post('/bookings', { ...base, startDate: '2027-02-30', endDate: '2027-03-02' })).status, 400);
  });

  it('TC-26 software outside the catalog and missing fields are refused', async () => {
    assert.equal((await kevin.post('/bookings', { type: 'backup', startDate: day(30), endDate: day(35), requirements: { ...req, software: ['Photoshop'] }, purpose: 'FYP' })).status, 400);
    assert.equal((await kevin.post('/bookings', { type: 'backup', startDate: day(30), endDate: day(35), requirements: req })).status, 400);
  });

  it('TC-27 a teaching reservation longer than 140 days is refused', async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(80), endDate: day(220), requirements: req, purpose: 'NLP labs' });
    assert.equal(res.status, 400);
  });

  it('TC-50 a teaching reservation cannot use a BACKUP VM (regression for DEF-C2)', async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), category: 'BACKUP', startDate: day(80), endDate: day(90), requirements: req, purpose: 'sneaky' });
    assert.equal(res.status, 400);
  });

  let teachingId: number;
  it('TC-28 a valid teaching reservation gets the smallest suitable free VM and emails the lab assistants', async () => {
    const before = await emailCount();
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(80), endDate: day(190), requirements: req, purpose: 'CS450 NLP labs' });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'pending');
    assert.equal(res.body.vmName, 'CS-VM-03');
    assert.equal(res.body.startTime, '13:00', 'class time copied from the course');
    teachingId = res.body.id;
    const emails = (await admin.get('/emails')).body.slice(0, (await emailCount()) - before);
    assert.ok(emails.some((e: any) => e.to === 'budi.lab@univ.test'));
    assert.ok(emails.some((e: any) => e.to === 'sari.lab@univ.test'));
  });

  it('TC-29 the Academic Registry can book on behalf of a lecturer', async () => {
    const res = await registry.post('/bookings', { type: 'teaching', courseId: await courseId('IS410'), startDate: day(80), endDate: day(100), requirements: { cpuCores: 4, memoryGb: 8, storageGb: 50, software: [] }, purpose: 'IS410 data mining labs' });
    assert.equal(res.status, 201);
    assert.equal(res.body.userName, 'Dr. Maya Putri');
    assert.equal(res.body.bookedByName, 'Dewi Registry');
  });

  it('TC-30 a VM that is already booked for those dates is refused', async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(100), endDate: day(110), requirements: req, purpose: 'extra', vmId: await vmId('CS-VM-03') });
    assert.equal(res.status, 409);
  });

  it('TC-31 the 2-day purge buffer blocks the next two days after a booking ends', async () => {
    const vm = await vmId('CS-VM-03');
    const body = { type: 'teaching', courseId: await courseId('CS450'), requirements: req, purpose: 'follow-on', vmId: vm };
    assert.equal((await andi.post('/bookings', { ...body, startDate: day(192), endDate: day(200) })).status, 409, 'day 2 after the end is still purging');
    const ok = await andi.post('/bookings', { ...body, startDate: day(193), endDate: day(200) });
    assert.equal(ok.status, 201, 'day 3 after the end is free');
    assert.equal((await andi.post(`/bookings/${ok.body.id}/actions/cancel`, {})).status, 200);
  });

  it('TC-32 a chosen VM that is too small is refused', async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(80), endDate: day(90), requirements: { cpuCores: 32, memoryGb: 8, storageGb: 50, software: [] }, purpose: 'big', vmId: await vmId('CS-VM-01') });
    assert.equal(res.status, 400);
  });

  it('TC-33 the availability endpoint marks free and suitable VMs', async () => {
    const res = await kevin.get(`/vms/availability?category=CS&startDate=${day(60)}&endDate=${day(70)}&cpuCores=16&memoryGb=8&storageGb=50`);
    assert.equal(res.status, 200);
    const cs2 = res.body.find((v: any) => v.name === 'CS-VM-02');
    const cs3 = res.body.find((v: any) => v.name === 'CS-VM-03');
    assert.equal(cs2.meetsRequirements, true);
    assert.equal(cs3.meetsRequirements, false);
  });

  it('TC-34 a backup request with no free backup VM joins the queue', async () => {
    const res = await kevin.post('/bookings', { type: 'backup', startDate: day(1), endDate: day(3), requirements: { cpuCores: 2, memoryGb: 4, storageGb: 50, software: [] }, purpose: 'FYP checkpoint' });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'queued');
    assert.equal(res.body.vmId, null);
  });
});

describe('6. Status changes', () => {
  it('TC-35 a student cannot use lab assistant actions', async () => {
    const pending = (await admin.get('/bookings?scope=all&status=pending')).body[0];
    const owner = pending.userEmail === 'kevin.tan@univ.test' ? nadia : kevin;
    assert.ok([403, 404].includes((await owner.post(`/bookings/${pending.id}/actions/startConfiguring`)).status));
  });

  it('TC-36 lab assistant: start configuring → mark ready emails and notifies the user', async () => {
    const b = (await lab.get('/bookings?scope=all&status=pending')).body.find((x: any) => x.purpose === 'CS450 NLP labs');
    assert.ok(b.actions.includes('startConfiguring'));
    assert.equal((await lab.post(`/bookings/${b.id}/actions/startConfiguring`)).body.status, 'configuring');
    const ready = await lab.post(`/bookings/${b.id}/actions/markReady`);
    assert.equal(ready.body.status, 'ready');
    assert.ok(ready.body.readyAt);
    const mail = (await admin.get('/emails')).body.find((e: any) => e.to === 'andi.wijaya@univ.test' && /ready/i.test(e.subject));
    assert.ok(mail, 'ready email sent to the lecturer');
    assert.ok((await andi.get('/notifications')).body.some((n: any) => /ready/i.test(n.title)));
  });

  it('TC-37 an action from the wrong status is refused with 409', async () => {
    const b = (await lab.get('/bookings?scope=all&status=ready')).body[0];
    assert.equal((await lab.post(`/bookings/${b.id}/actions/startConfiguring`)).status, 409);
  });

  it('TC-38 reject needs a reason, and the reason reaches the user', async () => {
    const b = (await lab.get('/bookings?scope=all&status=pending')).body.find((x: any) => x.courseCode === 'IS410');
    assert.equal((await lab.post(`/bookings/${b.id}/actions/reject`, {})).status, 400);
    const res = await lab.post(`/bookings/${b.id}/actions/reject`, { note: 'Use IS-VM-02 next semester instead' });
    assert.equal(res.body.status, 'rejected');
    assert.equal(res.body.statusNote, 'Use IS-VM-02 next semester instead');
    const events = (await maya.get(`/bookings/${b.id}`)).body.events;
    assert.equal(events.at(-1).toStatus, 'rejected');
  });

  it('TC-39 cancelling a ready backup booking frees its VM for the first student in the queue', async () => {
    const claras = await myBooking(clara, (b) => b.status === 'ready' && b.type === 'backup');
    assert.equal((await clara.post(`/bookings/${claras.id}/actions/cancel`)).body.status, 'cancelled');
    const fajars = await myBooking(fajar, (b) => b.type === 'backup' && b.purpose.includes('simulation'));
    assert.equal(fajars.status, 'pending', 'first in the queue gets the freed VM');
    assert.equal(fajars.vmName, 'BK-VM-03');
    assert.ok((await fajar.get('/notifications')).body.some((n: any) => /assigned|allocated|available/i.test(n.title + n.message)));
  });

  it('TC-40 ending an active booking early moves it to purging today and frees the VM after 2 days', async () => {
    const nadias = await myBooking(nadia, (b) => b.status === 'active' && b.type === 'backup');
    const res = await nadia.post(`/bookings/${nadias.id}/actions/endEarly`, { note: 'Finished early' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'purging');
    assert.equal(res.body.endDate, day(0));
    assert.equal(res.body.purgeUntil, day(2));
    // Rizky (queued from day +3) fits after the 2-day purge; Kevin's request from day +1 does not.
    const rizkys = await myBooking(rizky, (b) => b.type === 'backup' && b.purpose.includes('Capstone'));
    assert.equal(rizkys.status, 'pending');
    assert.equal(rizkys.vmName, 'BK-VM-02');
    const kevins = await myBooking(kevin, (b) => b.purpose === 'FYP checkpoint');
    assert.equal(kevins.status, 'queued');
  });

  it('TC-41 purge done completes the booking', async () => {
    const b = (await lab.get('/bookings?scope=all&status=purging')).body[0];
    const res = await lab.post(`/bookings/${b.id}/actions/completePurge`);
    assert.equal(res.body.status, 'completed');
  });

  it('TC-42 an unknown action is a 404', async () => {
    const b = (await lab.get('/bookings?scope=all')).body[0];
    assert.equal((await lab.post(`/bookings/${b.id}/actions/teleport`)).status, 404);
  });
});

describe('7. Resources, schedule, reports', () => {
  it('TC-43 a VM or course with bookings cannot be deleted', async () => {
    assert.equal((await lab.del(`/vms/${await vmId('CS-VM-01')}`)).status, 409);
    assert.equal((await registry.del(`/courses/${await courseId('CS301')}`)).status, 409);
  });

  it('TC-44 a lab assistant adds, edits and deletes an unused VM', async () => {
    const created = await lab.post('/vms', { name: 'TEST-VM-99', category: 'BACKUP', cpuCores: 4, memoryGb: 16, storageGb: 500, os: 'Ubuntu 24.04 LTS', software: ['Docker'] });
    assert.equal(created.status, 201);
    const updated = await lab.put(`/vms/${created.body.id}`, { ...created.body, status: 'maintenance' });
    assert.equal(updated.body.status, 'maintenance');
    assert.equal((await lab.del(`/vms/${created.body.id}`)).status, 200);
  });

  it('TC-45 the Academic Registry adds a course to the schedule', async () => {
    const lecturers = (await registry.get('/courses/lecturers')).body;
    const res = await registry.post('/courses', {
      code: 'CS499', name: 'Capstone Lab', program: 'CS', lecturerId: lecturers[0].id, semester: 'Even 2026/2027',
      dayOfWeek: 2, startTime: '09:00', endTime: '11:00', startDate: day(80), endDate: day(180),
    });
    assert.equal(res.status, 201);
    assert.equal((await registry.del(`/courses/${res.body.id}`)).status, 200);
  });

  it('TC-46 the monthly report returns totals and refuses a bad month', async () => {
    const res = await registry.get('/reports/monthly');
    assert.equal(res.status, 200);
    // Requests count by creation month, which can be empty on the 1st of a
    // month; bookings holding a VM this month and the 6-month trend never are.
    assert.ok(res.body.totals.bookingsInUse > 0);
    assert.ok(res.body.trend.reduce((n: number, m: any) => n + m.requests, 0) > 0);
    assert.ok(res.body.totals.utilisation >= 0 && res.body.totals.utilisation <= 100);
    assert.equal(res.body.trend.length, 6);
    assert.equal((await registry.get('/reports/monthly?month=2026-13')).status, 400);
  });

  it('TC-47 the dashboard returns counts for staff and students', async () => {
    const staff = (await lab.get('/stats/dashboard')).body;
    assert.ok(staff.vmsTotal >= 11);
    assert.ok(staff.bookingsByStatus.length > 0);
    const student = (await kevin.get('/stats/dashboard')).body;
    assert.deepEqual(student.bookingsByStatus, []);
  });

  it('TC-48 notifications can be marked read', async () => {
    assert.equal((await fajar.post('/notifications/read', {})).status, 200);
    assert.ok((await fajar.get('/notifications')).body.every((n: any) => n.isRead));
  });
});

describe('9. Known defects (marked todo until fixed; see docs/DEFECT_LOG.md)', () => {
  const req = { cpuCores: 2, memoryGb: 4, storageGb: 50, software: [] };

  it('DEF-01 a teaching booking whose end time is before its start time is refused', { todo: 'DEF-01 open' }, async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(150), endDate: day(151), startTime: '15:00', endTime: '09:00', requirements: req, purpose: 'DEF-01' });
    assert.equal(res.status, 400);
  });

  it('DEF-02 a teaching booking outside the course dates is refused', { todo: 'DEF-02 open' }, async () => {
    const res = await andi.post('/bookings', { type: 'teaching', courseId: await courseId('CS450'), startDate: day(1), endDate: day(2), requirements: req, purpose: 'DEF-02' });
    assert.equal(res.status, 400);
  });

  it('DEF-03 one student cannot hold several overlapping backup reservations', { todo: 'DEF-03 open' }, async () => {
    await kevin.post('/bookings', { type: 'backup', startDate: day(40), endDate: day(45), requirements: req, purpose: 'DEF-03 first' });
    const second = await kevin.post('/bookings', { type: 'backup', startDate: day(41), endDate: day(44), requirements: req, purpose: 'DEF-03 second' });
    assert.ok(second.status >= 400, `second overlapping request got ${second.status} (${second.body.status} on ${second.body.vmName})`);
  });

  it('DEF-04 retiring a VM that has active or upcoming bookings is refused or flagged', { todo: 'DEF-04 open' }, async () => {
    const vm = (await lab.get('/vms')).body.find((v: any) => v.name === 'IE-VM-01');
    const res = await lab.put(`/vms/${vm.id}`, { ...vm, status: 'retired' });
    assert.equal(res.status, 409);
  });

  it('DEF-05 a backup request that no VM could ever satisfy is refused instead of queued', { todo: 'DEF-05 open' }, async () => {
    const res = await kevin.post('/bookings', { type: 'backup', startDate: day(1), endDate: day(3), requirements: { cpuCores: 64, memoryGb: 512, storageGb: 50000, software: [] }, purpose: 'DEF-05' });
    assert.equal(res.status, 400);
  });

  it('DEF-06 a session token stops working after the password changes', { todo: 'DEF-06 open' }, async () => {
    const copy = new Client(base);
    copy.cookie = clara.cookie;
    assert.equal((await clara.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'Clara2026x' })).status, 200);
    assert.equal((await copy.get('/auth/me')).status, 401);
  });

  it('DEF-06b a session token stops working after sign-out', { todo: 'DEF-06 open' }, async () => {
    const copy = new Client(base);
    copy.cookie = maya.cookie;
    await maya.post('/auth/logout');
    assert.equal((await copy.get('/auth/me')).status, 401);
  });
});

describe('8. Abuse protection (runs last)', () => {
  it('TC-49 sign-in is rate limited after 20 attempts in 15 minutes', async () => {
    let last = 0;
    for (let i = 0; i < 25; i++) {
      last = (await new Client(base).post('/auth/login', { email: 'kevin.tan@univ.test', password: 'wrong-pass1' })).status;
      if (last === 429) break;
    }
    assert.equal(last, 429);
  });
});
