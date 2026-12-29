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
  await request('health', { beneficiary_id, date, height: 87, weight: 12 });
  await request('nutrition', { beneficiary_id, nutrition_status: 'normal', meals: 'Rice' });
  await request('vaccination', { beneficiary_id, date, vaccine: 'Demo dose' });
  const doses = await request('vaccination/beneficiary/' + beneficiary_id);
  assert.equal(doses[0].vaccine, 'Demo dose');
  await request('attendance', { beneficiary_id, date, status: 'present' });
  const assessment = await request('ai/risk/' + beneficiary_id);
  assert.ok(assessment.riskLevel);
  for (const key of ['waz', 'haz', 'baz']) assert.ok(Number.isFinite(assessment.growth.z_scores[key]));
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
  await User.updateOne({ phone }, { centreId: 'TEST02' });
  await request('ai/risk/' + beneficiary_id, undefined, 'GET', 403);
});
