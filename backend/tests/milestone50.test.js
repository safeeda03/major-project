const test = require('node:test');
const assert = require('node:assert/strict');

const { assessGrowth, calculateAgeMonths } = require('../services/whoGrowthService');
const AIService = require('../services/aiService');
const { evaluateMaternalRisk } = require('../controllers/maternalController');
const ChatbotService = require('../services/chatbotService');

// Published WHO Anthro examples and daily LMS medians (see data/who).
test('female weight-for-age matches WHO Anthro examples including extreme tails', () => {
  for (const [days, expected] of [[10, 10.46], [20, 9.14], [30, 8.01], [304, 1.33]]) {
    const result = assessGrowth({ height: 65, weight: 10, gender: 'female', dob: '2022-01-01',
      referenceDate: new Date(Date.parse('2022-01-01') + days * 86400000) });
    assert.equal(result.z_scores.waz, expected);
  }
});

test('length, height and BMI medians, day 731 transition and table bounds', () => {
  function at(days, height, gender = 'male', weight = 12) {
    return assessGrowth({ height, weight, gender, dob: '2020-01-01',
      referenceDate: new Date(Date.parse('2020-01-01') + days * 86400000) });
  }
  assert.equal(at(730, 87.8018).z_scores.haz, 0);
  assert.equal(at(731, 87.1303).z_scores.haz, 0);
  assert.equal(at(1826, 109.4189, 'female').z_scores.haz, 0);
  assert.equal(at(1827, 109).standard_used, 'who_2007');
  assert.equal(at(-1, 50).z_scores.waz, null);
  assert.ok(at(0, 49.8842, 'male', 13.4069 * (49.8842 / 100) ** 2).z_scores.baz === 0);
});

test('position corrections match the daily WHO reference on both sides of 731 days', () => {
  for (const [days, position, height, expected] of [[730, 'standing', 87.1, 87.8], [731, 'lying', 87.8, 87.1]]) {
    const base = { gender: 'male', weight: 12, dob: '2020-01-01', referenceDate: new Date(Date.parse('2020-01-01') + days * 86400000) };
    const result = assessGrowth({ ...base, height, position });
    assert.equal(result.adjusted_height, expected);
    assert.deepEqual(result.z_scores, assessGrowth({ ...base, height: expected }).z_scores);
  }
});

test('offline assistant explains growth indicators locally', async () => {
  const result = await ChatbotService.processMessage('Explain WAZ HAZ and BAZ', [], 'en-IN', { role: 'worker' });
  assert.equal(result.provider, 'local-retrieval');
  assert.match(result.response, /BMI for age/);
});

const monthsAgoDob = (months, ref = new Date('2026-12-28T00:00:00.000Z')) => {
  return new Date(ref.getTime() - months * 30.4375 * 86400000).toISOString().slice(0, 10);
};

test('WHO LMS returns near-zero Z-scores at published 24-month boy median', () => {
  const ref = new Date('2026-12-28T00:00:00.000Z');
  const result = assessGrowth({
    height: 87.1,
    weight: 12.15,
    dob: monthsAgoDob(24, ref),
    gender: 'male',
    beneficiary_type: 'child',
    referenceDate: ref,
  });

  assert.equal(result.standard_used, 'who_lms_0_60m');
  assert.ok(Math.abs(result.z_scores.waz) <= 0.1, `Expected WAZ near 0, got ${result.z_scores.waz}`);
  assert.ok(Math.abs(result.z_scores.haz) <= 0.1, `Expected HAZ near 0, got ${result.z_scores.haz}`);
  assert.ok(Math.abs(result.z_scores.baz) <= 0.1, `Expected BAZ near 0, got ${result.z_scores.baz}`);
  // Critically, BMI ~16 for a healthy 2-year-old must be NORMAL under WHO (not adult "underweight").
  assert.equal(result.health_status, 'normal');
});

test('WHO LMS returns near-zero Z-scores at published 36-month girl median', () => {
  const ref = new Date('2026-12-28T00:00:00.000Z');
  const result = assessGrowth({
    height: 95.05,
    weight: 13.85,
    dob: monthsAgoDob(36, ref),
    gender: 'female',
    beneficiary_type: 'child',
    referenceDate: ref,
  });

  assert.equal(result.standard_used, 'who_lms_0_60m');
  assert.ok(Math.abs(result.z_scores.waz) <= 0.1);
  assert.ok(Math.abs(result.z_scores.haz) <= 0.1);
  assert.equal(result.health_status, 'normal');
});

test('WHO LMS detects severe wasting and stunting correctly', () => {
  const ref = new Date('2026-12-28T00:00:00.000Z');
  const wasted = assessGrowth({
    height: 96.0,
    weight: 10.2,
    dob: monthsAgoDob(36, ref),
    gender: 'male',
    beneficiary_type: 'child',
    referenceDate: ref,
  });
  assert.equal(wasted.health_status, 'wasted');
  assert.ok(wasted.z_scores.whz < -3);
  assert.ok(wasted.growth_flags.includes('severe_wasting'));

  const stunted = assessGrowth({
    height: 82.0,
    weight: 11.2,
    dob: monthsAgoDob(36, ref),
    gender: 'male',
    beneficiary_type: 'child',
    referenceDate: ref,
  });
  assert.ok(stunted.z_scores.haz < -3);
  assert.ok(stunted.growth_flags.includes('severe_stunting'));
});

test('WHO LMS detects overweight for child', () => {
  const ref = new Date('2026-12-28T00:00:00.000Z');
  const result = assessGrowth({
    height: 96.0,
    weight: 18.0,
    dob: monthsAgoDob(36, ref),
    gender: 'male',
    beneficiary_type: 'child',
    referenceDate: ref,
  });
  assert.ok(result.z_scores.whz > 2);
  assert.equal(result.health_status, 'overweight');
});

test('Does not apply child or adult BMI thresholds in pregnancy', () => {
  const ref = new Date('2026-12-28T00:00:00.000Z');
  const pregnant = assessGrowth({
    height: 158,
    weight: 56,
    dob: '1998-05-10',
    gender: 'female',
    beneficiary_type: 'pregnant_woman',
    referenceDate: ref,
  });
  assert.equal(pregnant.standard_used, 'unavailable');
  assert.equal(pregnant.health_status, 'unassessed');
  assert.equal(pregnant.z_scores.waz, null);
});

test('Rejects non-positive height or weight', () => {
  assert.throws(() => assessGrowth({ height: 0, weight: 12, dob: '2024-01-01', gender: 'male' }), /positive/);
  assert.throws(() => assessGrowth({ height: 85, weight: -3, dob: '2024-01-01', gender: 'male' }), /positive/);
});

test('AI risk evaluation combines WHO growth, trend faltering, vaccines, and attendance', () => {
  const ref = new Date();
  const beneficiary = {
    beneficiary_id: 'BEN001',
    name: 'Test Child',
    dob: monthsAgoDob(24, ref),
    gender: 'male',
    beneficiary_type: 'child',
  };
  const prevDate = new Date(ref); prevDate.setDate(prevDate.getDate() - 30);
  const pastDue = new Date(ref); pastDue.setDate(pastDue.getDate() - 10);
  const evaluation = AIService.evaluateBeneficiaryRecords({
    beneficiary,
    healthRecords: [
      { height: 86.5, weight: 9.2, date: ref.toISOString() },
      { height: 86.0, weight: 10.2, date: prevDate.toISOString() },
    ],
    nutritionRecords: [{ nutrition_status: 'underweight', date: ref.toISOString() }],
    vaccinations: [{ vaccine: 'MMR', completed: false, next_due_date: pastDue.toISOString() }],
    attendanceRecords: [
      { date: ref.toISOString(), status: 'absent' },
      { date: prevDate.toISOString(), status: 'absent' },
    ],
  });

  assert.ok(evaluation.riskScore >= 70, `Expected critical risk score >= 70, got ${evaluation.riskScore}`);
  assert.equal(evaluation.riskLevel, 'critical');
  assert.equal(evaluation.overdueVaccinationCount, 1);
  assert.equal(evaluation.attendanceRate, 0);
  assert.ok(evaluation.factors.some((f) => /weight fell/i.test(f)));
  assert.ok(evaluation.recommendations.length > 0);
});

test('Maternal risk evaluator flags anaemia, hypertension, and danger signs', () => {
  const normal = evaluateMaternalRisk({
    stage: 'pregnant',
    hemoglobin: 12.1,
    blood_pressure_systolic: 118,
    blood_pressure_diastolic: 76,
    weight: 56,
  });
  assert.equal(normal.risk_level, 'low');

  const mildAnaemia = evaluateMaternalRisk({
    stage: 'pregnant',
    hemoglobin: 10.5,
    blood_pressure_systolic: 120,
    blood_pressure_diastolic: 78,
  });
  assert.equal(mildAnaemia.risk_level, 'moderate');

  const highRisk = evaluateMaternalRisk({
    stage: 'pregnant',
    hemoglobin: 6.8,
    blood_pressure_systolic: 150,
    blood_pressure_diastolic: 96,
    complications: 'Severe headache and swelling',
  });
  assert.equal(highRisk.risk_level, 'high');
  assert.ok(highRisk.risk_factors.length >= 3);
});

test('Chatbot dataset context does not query or leak records when unauthenticated', async () => {
  const context = await ChatbotService.getDatasetContext(null);
  assert.ok(context.includes('Public nutrition knowledge'));
  assert.ok(!context.includes('beneficiary_id'));
});

test('calculateAgeMonths handles future or invalid dates safely', () => {
  assert.equal(calculateAgeMonths('invalid-date'), null);
  assert.equal(calculateAgeMonths('2099-01-01', new Date('2026-12-28')), 0);
});

function visit(days, height, weight, gender = 'female', position = 'auto') {
  return assessGrowth({ height, weight, gender, position, dob: '2000-01-01',
    referenceDate: new Date(Date.UTC(2000, 0, 1 + days)) });
}

test('weight-for-length and height match WHO medians and corrected position', () => {
  assert.equal(visit(365,75,9.149).z_scores.whz, 0);
  assert.equal(visit(365,74.3,9.149,'female','standing').z_scores.whz, 0);
  assert.equal(visit(1095,96,14.3037,'male').z_scores.whz, 0);
  assert.equal(visit(1095,96.7,14.3037,'male','lying').z_scores.whz, 0);
  assert.equal(visit(365,75,9.149).indicator, 'WLZ');
  assert.equal(visit(1095,96,14.3037).indicator, 'WHZ');
});

test('out-of-table measurements have no invented WHZ and extreme values need review', () => {
  const result = visit(1825,121,22);
  assert.equal(result.z_scores.whz, null);
  assert.ok(Number.isFinite(result.z_scores.haz));
  assert.ok(result.warnings.length);
  assert.equal(visit(730,87,100).requires_review, true);
  assert.equal(visit(730,87,100).health_status, 'unassessed');
});

test('display rounding does not hide stunting or severe stunting', () => {
  const check = height => visit(1461, height, 13, 'female');
  const borderline = check(94.1);
  assert.equal(borderline.z_scores.haz, -2);
  assert.equal(borderline.classifications.haz, 'stunted');
  assert.ok(borderline.growth_flags.includes('stunting'));
  const at = z => 102.7312 * (1 + 0.04193 * z);
  assert.equal(check(at(-2)).classifications.haz, 'normal');
  assert.equal(check(at(-3)).classifications.haz, 'stunted');
  assert.ok(check(at(-3.001)).growth_flags.includes('severe_stunting'));
});

test('WHO 2007 interpolates a six-year-old reference and respects age bounds', () => {
  const child = visit(2192,115.1244,15.2697 * 1.151244 ** 2);
  assert.ok(Math.abs(child.z_scores.haz) < 0.01);
  assert.ok(Math.abs(child.z_scores.baz) < 0.01);
  assert.equal(child.z_scores.whz, null);
  assert.equal(visit(2192,115,14).health_status, 'thin');
  assert.equal(visit(4000,145,35).z_scores.waz, null);
  assert.equal(visit(7000,165,58).standard_used, 'unavailable');
});

test('growth preview and profile agree and require usable measurements', async () => {
  const beneficiary = { dob: '2024-01-01', gender: 'male', beneficiary_type: 'child' };
  const evaluate = healthRecords => AIService.evaluateBeneficiaryRecords({ beneficiary, healthRecords });
  for (const weight of [8, 9.5, 12]) {
    const visit = { date: '2025-12-31', weight, height: 87 };
    const preview = await AIService.classifyGrowth({ ...beneficiary, ...visit });
    const profile = evaluate([visit]);
    assert.equal(profile.riskLevel, preview.riskLevel);
    assert.equal(profile.riskScore, preview.riskScore);
    if (weight === 8) {
      assert.equal(profile.riskScore, null);
      assert.equal(profile.riskLevel, 'unassessed');
    }
  }
  const pending = AIService.evaluateBeneficiaryRecords({ beneficiary, vaccinations: [{ completed: true }] });
  assert.equal(pending.riskLevel, 'unassessed');
  assert.equal(pending.riskScore, null);
  assert.match(pending.factors[0], /height and weight/);
});
