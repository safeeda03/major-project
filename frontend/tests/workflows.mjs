import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer as reserve } from 'node:net';
import { schedule } from '../src/services/immunization.mjs';

const require = createRequire(new URL('../../backend/package.json', import.meta.url));
const mongoose = require('mongoose');
const User = require('./models/User');
const Beneficiary = require('./models/Beneficiary');
const db = 'poshan_e2e_' + randomUUID().replaceAll('-', '');
const uri = 'mongodb://127.0.0.1:27017/' + db;
const password = randomUUID();
const hash = await require('bcryptjs').hash(password, 4);
const dob = '2024-05-31';
const rows = schedule({ dob }, [], '2025-02-28');
assert.equal(rows[1].start, '2024-07-12');
assert.equal(rows[4].start, '2025-02-28');
assert.equal(rows[4].until, '2025-05-31');
assert.equal(rows[4].status, 'Starts today');
assert.equal(schedule({ dob: '2024-02-29' }, [], '2025-01-01')[6].start, '2029-02-28');
assert.deepEqual(schedule({ dob: 'invalid' }, [], '2025-01-01'), []);
let api, vite, browser;
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
  await require('./models/AnganwadiCentre').create({ centre_id: 'C1', name: 'Test Centre',
    worker_name: 'Worker', worker_phone: '9000000001', latitude: 1, longitude: 1 });
  await User.create([
    { user_id: 'W', role: 'worker', name: 'Worker', phone: '9000000001', password: hash, centreId: 'C1' },
    { user_id: 'S', role: 'supervisor', name: 'Supervisor', phone: '9000000003', password: hash },
    { user_id: 'P', role: 'parent', name: 'Parent', phone: '9000000002', password: hash, beneficiaryId: 'BEN001' }
  ]);
  const common = { dob, gender: 'female', parent_id: 'PENDING', anganwadi_id: 'C1' };
  await Beneficiary.create([
    { ...common, name: 'Test Child', beneficiary_id: 'BEN001', parent_id: 'P' },
    { ...common, name: 'Other Child', beneficiary_id: 'BEN002' },
    { ...common, name: 'Test Mother', beneficiary_id: 'BEN003', dob: '1996-04-01', beneficiary_type: 'pregnant_woman' }
  ]);
  const socket = reserve().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = String(socket.address().port);
  await new Promise(resolve => socket.close(resolve));
  process.env.POSHAN_API_TARGET = 'http://127.0.0.1:' + port;
  api = spawn(process.execPath, ['server.js'], {
    cwd: '../backend', env: { ...process.env, PORT: port, POSHAN_DEMO: '1', MONGODB_URI: uri, JWT_SECRET: randomUUID() },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('API startup timeout')), 15000);
    let log = '';
    api.stdout.on('data', chunk => {
      log += chunk;
      if (log.includes('MongoDB connected successfully') && log.includes('running on port')) {
        clearTimeout(timer);
        resolve();
      }
    });
    api.once('exit', () => { clearTimeout(timer); reject(Error('Test API stopped')); });
  });
  vite = await createServer({ server: { host: '127.0.0.1', port: 5199, open: false } });
  await vite.listen();
  const baseURL = vite.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge' });
  const page = await browser.newPage({ baseURL, timezoneId: 'Asia/Kolkata' });
  page.setDefaultTimeout(12000);
  await page.route('**/*', route => route.request().url().startsWith(baseURL) ? route.continue() : route.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 500) errors.push(r.url()); });
  page.on('dialog', d => d.accept());
  const field = name => page.locator('[name="' + name + '"]');
  const button = name => page.getByRole('button', { name, exact: true });
  const submit = () => page.locator('form button[type=submit]').first().click();
  const text = value => page.getByText(value, { exact: true }).first().waitFor();
  async function login(phone, role) {
    await page.goto('/login');
    await field('identifier').fill(phone);
    await field('password').fill(password);
    await submit();
    await page.waitForURL('**/' + role + '-dashboard');
  }
  await page.goto('/login');
  await button('Sign up').click();
  await field('role').selectOption('other_beneficiary');
  await field('category').selectOption('Teenager');
  for (const [key, value] of Object.entries({ name: 'Test applicant', phone: '9000000004', email: 'applicant@example.test',
    centreId: 'C1', password, confirmPassword: password })) await field(key).fill(value);
  await submit();
  await page.getByText(/Application submitted/).waitFor();
  await field('password').fill(password);
  await submit();
  await page.getByText(/awaiting approval/).waitFor();
  await login('9000000001', 'worker');
  await page.locator('.centre-applications summary').click();
  await button('Approve').click();
  await text('Approved');
  await button('Logout').click();
  await page.waitForURL('**/login');
  await field('identifier').fill('9000000004');
  await field('password').fill(password);
  await submit();
  await page.waitForURL('**/my-profile');
  await field('category').selectOption('Other');
  await field('address').fill('Updated street');
  await field('dateOfBirth').fill('2001-04-01');
  await button('Save profile').click();
  await text('Profile saved.');
  await page.reload();
  await text('My Anganwadi dashboard');
  await field('topic').selectOption('Nutrition support');
  await button('Send request').click();
  await page.getByText(/Awaiting worker review/).waitFor();
  await button('Edit profile').click();
  await field('category').waitFor();
  assert.equal(await field('category').inputValue(), 'Other');
  await button('Logout').click();
  await page.waitForURL('**/login');
  await login('9000000001', 'worker');
  await page.locator('.centre-applications summary').click();
  await text('Approved');
  await page.getByText('Profile details', { exact: true }).click();
  await text('Updated street');
  await button('Mark reviewed').click();
  await page.getByText(/Nutrition support requested.*Reviewed/).waitFor();
  for (const [action, message] of [['Message person', 'Personal reminder'], ['Message category · Other', 'Group reminder']]) {
    await button(action).click();
    await page.locator('textarea').fill(message);
    await button('Send notification').click();
    await text('Notification sent to 1.');
    await button('Close').click();
  }
  await button('Track health').click();
  await field('weight').fill('51');
  await field('notes').fill('Test checkup');
  await button('Save checkup').click();
  await text('Checkup saved.');
  await button('Logout').click();
  await page.waitForURL('**/login');
  await field('identifier').fill('9000000004');
  await field('password').fill(password);
  await submit();
  await text('Notifications · 2 unread');
  await page.getByText(/Reviewed by worker/).waitFor();
  await text('51');
  await page.getByRole('searchbox').fill('Personal');
  assert.equal(await page.getByText('Group reminder').count(), 0);
  await page.getByRole('searchbox').fill('');
  await text('Personal reminder');
  await text('Group reminder');
  await text('Test checkup');
  await button('Mark as read').first().click();
  await text('Notifications · 1 unread');
  await button('Unread only').click();
  assert.equal(await button('Mark as read').count(), 1);
  await page.setViewportSize({ width: 375, height: 810 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 800 });
  await button('Logout').click();
  await page.waitForURL('**/login');
  await login('9000000001', 'worker');
  console.log('PASS registration, pending access, worker approval and beneficiary edits');
  await page.goto('/maternal');
  await field('beneficiary_id').selectOption('BEN003');
  await field('weight').fill('62');
  await field('hemoglobin').fill('11');
  await submit();
  await button('Edit').click();
  await field('weight').fill('63');
  await submit();
  await text('63 kg');
  await page.reload();
  await text('63 kg');
  await page.evaluate(() => localStorage.clear());
  await login('9000000003', 'supervisor');
  await page.goto('/maternal');
  await text('63 kg');
  assert.equal(await button('Edit').count(), 0);
  assert.equal(await button('Delete').count(), 0);
  console.log('PASS supervisor maternal history view');
  await page.evaluate(() => localStorage.clear());
  await login('9000000001', 'worker');
  await page.goto('/maternal');
  await button('Delete').click();
  await button('Delete').waitFor({ state: 'detached' });
  console.log('PASS maternal create, edit, reload, delete');
  await page.goto('/vaccination');
  await field('beneficiary_id').selectOption('BEN001');
  await text('2024-07-12');
  await field('vaccine').selectOption('PCV-1');
  await field('date').fill('2024-07-12');
  await field('next_due_date').fill('2024-09-06');
  await submit();
  await text('Recorded 2024-07-12');
  await text('Overdue');
  await button('Mark complete').click();
  await button('Reopen').click();
  await button('Mark complete').waitFor();
  await field('beneficiary_id').selectOption('BEN002');
  assert.equal(await page.getByText('Recorded 2024-07-12').count(), 0);
  console.log('PASS schedule, child isolation, vaccination, complete and reopen');
  await page.goto('/attendance');
  const group = name => page.getByRole('group', { name: 'Attendance for ' + name });
  await group('Test Child').getByText('Absent').click();
  assert.equal(await group('Test Child').getByRole('button').count(), 2);
  await group('Other Child').getByText('Absent').click();
  await button('Save Attendance').click();
  await text('Attendance saved successfully.');
  await group('Test Child').getByText('Present').click();
  await button('Save Attendance').click();
  await text('Attendance saved successfully.');
  await page.reload();
  await text('50.0%');
  await group('Other Child').locator('.selected.absent').waitFor();
  await group('Test Child').locator('.selected.present').waitFor();
  console.log('PASS attendance, correction, reload, percentage');
  await page.evaluate(() => localStorage.clear());
  await login('9000000002', 'parent');
  await page.goto('/vaccination');
  await text('Recorded 2024-07-12');
  assert.equal(await field('vaccine').count(), 0);
  assert.equal(await button('Mark complete').count(), 0);
  await page.goto('/attendance');
  await text('Present');
  assert.equal(await page.getByText('BEN002').count(), 0);
  assert.equal(await button('Save Attendance').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS linked parent read-only views');
} catch (err) {
  const current = browser?.contexts()[0]?.pages()[0];
  if (current) console.error((await current.locator("body").innerText()).slice(-600));
  throw err;
} finally {
  await browser?.close();
  await vite?.close();
  if (api && api.exitCode === null) { const exited = once(api, 'exit'); api.kill(); await exited; }
  if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
