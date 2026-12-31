const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

test('worker demo from login to child and maternal assessments', async t => {
  process.env.JWT_SECRET = randomUUID();
  const db = 'poshan_demo_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, { serverSelectionTimeoutMS: 4000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  const app = express();
  app.use(express.json());
  for (const name of ['auth', 'beneficiary', 'health', 'nutrition', 'vaccination', 'attendance', 'maternal', 'ai']) {
    app.use('/api/' + (name === 'beneficiary' ? 'beneficiaries' : name), require('../routes/' + name + 'Routes'));
  }
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  let token;
  async function request(path, body, method = body ? 'POST' : 'GET', expected) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', Authorization: token ? 'Bearer ' + token : '' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.ok(expected ? response.status === expected : response.ok, path + ' ' + JSON.stringify(result));
    return result;
  }
  const password = randomUUID();
  const phone = '9000000001';
  await User.create({ user_id: 'TEST', name: 'Demo', phone, password: await bcrypt.hash(password, 4), role: 'worker', centreId: 'TEST01' });
  token = (await request('auth/login', { identifier: phone, password })).token;
  assert.ok(token);
  const date = new Date().toISOString().slice(0, 10);
  const dob = new Date(Date.now() - 730 * 86400000).toISOString().slice(0, 10);
  const child = { name: 'Demo Child', dob, gender: 'male' };
  await request('beneficiaries', { ...child, dob: '2100-01-01' }, 'POST', 400);
  const { beneficiary } = await request('beneficiaries', child);
  const path = 'beneficiaries/' + beneficiary._id;
  await request(path, { dob: '2100-01-01' }, 'PUT', 400);
  await request(path, { ...child, name: 'Updated Child' }, 'PUT');
  assert.equal((await request(path)).name, 'Updated Child');
  const beneficiary_id = beneficiary.beneficiary_id;
  const pending = await request('ai/summary');
  assert.equal(pending.centreRisks.find(c => c.centre_id === 'TEST01').pending, 1);
  assert.ok(pending.pendingGrowth.some(item => item.beneficiary_id === beneficiary_id));
  const preview = await request('ai/assess', { beneficiary_id, date, height: 87, weight: 12 });
  const before = (await request('nutrition', { beneficiary_id, nutrition_status: 'normal', meals: 'Breakfast' })).nutritionRecord;
  assert.equal(before.nutrition_status, 'unassessed');
  assert.ok(before.guidance.length);
  await request('health', { beneficiary_id, date, height: 87, weight: 100 }, 'POST', 400);
  await request('health', { beneficiary_id, date, height: 87, weight: 12 });
  const meal = (await request('nutrition', { beneficiary_id, nutrition_status: 'wasted', meals: 'Rice' })).nutritionRecord;
  assert.equal(meal.nutrition_status, 'normal');
  assert.ok(meal.source_health_id && meal.guidance.length);
  assert.equal(meal.assessment_date.slice(0,10), date.slice(0,10));
  await request('vaccination', { beneficiary_id, date, vaccine: 'Demo dose' });
  const doses = await request('vaccination/beneficiary/' + beneficiary_id);
  assert.equal(doses[0].vaccine, 'Demo dose');
  await request('attendance', { beneficiary_id, date, status: 'present' });
  const assessment = await request('ai/risk/' + beneficiary_id);
  assert.ok(assessment.riskLevel);
  assert.equal(assessment.riskScore, preview.riskScore);
  assert.deepEqual((await request('ai/summary')).centreRisks, [
    { centre_id: 'TEST01', children: 1, high: 0, moderate: 0, pending: 0, growthConcerns: 0 },
  ]);
  assert.ok(!(await request('ai/summary')).pendingGrowth.some(item => item.beneficiary_id === beneficiary_id));
  for (const key of ['waz', 'haz', 'baz', 'whz']) assert.ok(Number.isFinite(assessment.growth.z_scores[key]));
  assert.equal(assessment.latestNutritionStatus, 'normal');
  assert.equal(assessment.attendanceRate, 100);
  const mother = (await request('beneficiaries', {
    name: 'Demo Mother', dob: '1998-03-04', gender: 'female', beneficiary_type: 'pregnant_woman',
  })).beneficiary;
  await request('maternal', { beneficiary_id, weight: 60 }, 'POST', 400);
  await request('maternal', { beneficiary_id: mother.beneficiary_id, weight: 60, hemoglobin: 9 });
  const visits = await request('maternal/beneficiary/' + mother.beneficiary_id);
  assert.equal(visits.length, 1);
  assert.equal((await request('ai/risk/' + mother.beneficiary_id)).latestMaternalRisk, visits[0].risk_level);
  await request('beneficiaries', { ...child, dob: '2024-02-31' }, 'POST', 400);
  await request(path, { name: '  ' }, 'PUT', 400);
  await request('maternal', { beneficiary_id: mother.beneficiary_id }, 'POST', 400);
  const visitPath = 'maternal/' + visits[0]._id;
  const changed = await request(visitPath, { hemoglobin: 12, notes: 'Follow up' }, 'PUT');
  assert.equal(changed.record.notes, 'Follow up');
  await request(visitPath, undefined, 'DELETE');
  assert.deepEqual(await request('maternal/beneficiary/' + mother.beneficiary_id), []);
  assert.deepEqual((await request('health/beneficiary/' + beneficiary_id))[0].z_scores, assessment.growth.z_scores);
  const calendar = offset => new Date(Date.parse(require('../services/recordValidation').today()) + offset * 86400000).toISOString().slice(0, 10);
  await request('vaccination', { beneficiary_id, date, vaccine: 'Bad date', next_due_date: calendar(-2) }, 'POST', 400);
  for (const offset of [-1, 0, 1]) {
    await request('vaccination', { beneficiary_id, date: calendar(-10), vaccine: 'Demo ' + offset, next_due_date: calendar(offset) });
  }
  const stats = await request('ai/dashboard');
  assert.equal(stats.overdue, 1);
  assert.equal(stats.upcoming, 1);
  assert.equal(stats.vaccinationDue, 2);
  const dosePath = 'vaccination/' + stats.schedule[0].id;
  await request(dosePath + '/complete', {}, 'PATCH');
  assert.equal((await request('ai/dashboard')).overdue, 0);
  await request(dosePath + '/undo-complete', {}, 'PATCH');
  assert.equal((await request('ai/dashboard')).overdue, 1);
  await request('attendance/daily', { date, attendance: [{ beneficiary_id, status: 'unknown' }] }, 'PUT', 400);
  await request('attendance/daily', { date, attendance: [{ beneficiary_id, status: 'half-day' }] }, 'PUT', 400);
  const attendance = [{ beneficiary_id, status: 'present' }];
  await request('attendance/daily', { date, attendance }, 'PUT');
  await request('attendance/daily', { date, attendance }, 'PUT');
  assert.equal((await request('attendance')).length, 1);
  assert.equal((await request('attendance/daily/' + date))[0].attendance.status, 'present');
  const worker = await User.findOne({ phone }).lean();
  const reply = await require('../services/chatbotService').processMessage('Which vaccinations are overdue?', [], 'en-IN', worker);
  assert.equal(reply.provider, 'local-retrieval');
  assert.match(reply.response, /1 overdue/);
  const workerToken = token;
  await request('ai/growth-demo', undefined, 'GET', 403);
  await User.create({ user_id: 'SUP', name: 'Demo Supervisor', phone: '9000000003', password: worker.password, role: 'supervisor' });
  token = (await request('auth/login', { identifier: '9000000003', password })).token;
  const demo = await request('ai/growth-demo');
  assert.deepEqual(demo.examples.map(item => item.flagged), [true, false]);
  assert.equal(demo.metrics.tp + demo.metrics.fn, demo.counts.test.cases);
  assert.equal(demo.weights, undefined);
  await User.create({ user_id: 'PARENT', name: 'Demo Parent', phone: '9000000002', password: worker.password, role: 'parent', beneficiaryId: beneficiary_id });
  token = (await request('auth/login', { identifier: '9000000002', password })).token;
  assert.equal((await request('beneficiaries/parent/me'))[0].beneficiary_id, beneficiary_id);
  assert.equal((await request('ai/dashboard')).totalBeneficiaries, 1);
  await request('ai/risk/' + mother.beneficiary_id, undefined, 'GET', 403);
  await request('attendance', { beneficiary_id, date, status: 'absent' }, 'POST', 403);
  token = workerToken;
  await request(path, undefined, 'DELETE');
  for (const route of ['health','vaccination','attendance','nutrition']) assert.equal((await request(route)).length, 0);
  assert.equal((await User.findOne({ role: 'parent' })).beneficiaryId, undefined);
  await User.updateOne({ phone }, { centreId: 'TEST02' });
  await request('ai/risk/' + mother.beneficiary_id, undefined, 'GET', 403);

  await t.test('email recovery limits, expiry, one-time use and session revocation', async () => {
    const email = 'recover@example.test';
    await User.updateOne({ phone }, { email });
    const originalFetch = global.fetch;
    const inbox = [];
    global.fetch = async (url, options) => {
      if (url !== 'https://api.resend.com/emails') return originalFetch(url, options);
      inbox.push(JSON.parse(options.body));
      return { ok: true };
    };
    process.env.RESEND_API_KEY = 'test-only';
    process.env.RESET_EMAIL_FROM = 'sender@example.test';
    const send = () => request('auth/forgot-password', { email });
    const next = randomUUID();
    const reset = (code, status) => request('auth/reset-password',
      { email, code, password: next, confirmPassword: next }, 'POST', status);
    const lastCode = () => inbox.at(-1).text.match(/\d{6}/)[0];
    try {
      const unknown = await request('auth/forgot-password', { email: 'unknown@example.test' });
      assert.equal(inbox.length, 0);
      assert.deepEqual(await send(), unknown);
      await send();
      assert.equal(inbox.length, 1);
      assert.deepEqual(inbox[0].to, [email]);
      for (let i = 0; i < 5; i++) await reset('000000', 400);
      await reset(lastCode(), 400);
      await User.updateOne({ phone }, { resetSent: new Date(0) });
      await send();
      await User.updateOne({ phone }, { resetSent: new Date(0), resetExpires: new Date(0) });
      await reset(lastCode(), 400);
      await send();
      await reset(lastCode(), 200);
      await reset(lastCode(), 400);
      await request('ai/dashboard', undefined, 'GET', 401);
      await request('auth/login', { identifier: email, password }, 'POST', 401);
      assert.ok((await request('auth/login', { identifier: email, password: next })).token);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
