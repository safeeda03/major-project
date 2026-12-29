// WHO Anthro daily LMS tables, see ../data/who/README.md.
const fs = require('node:fs');
const path = require('node:path');

function loadTable(name) {
  const file = path.join(__dirname, '../data/who', name + 'anthro.txt');
  const rows = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).slice(1);
  if (rows.length !== 3654) throw Error('Incomplete WHO table: ' + name);
  return rows.map((row, i) => {
    const [sex, day, L, M, S] = row.split('\t').map(Number);
    if (sex !== 1 + Math.floor(i / 1827) || day !== i % 1827 ||
        !Number.isFinite(L) || !(M > 0 && S > 0)) throw Error('Invalid WHO row: ' + row);
    return { L, M, S };
  });
}

const weightTable = loadTable('wei');
const lengthTable = loadTable('len');
const bmiTable = loadTable('bmi');

function ageDays(dob, ref) {
  if (!dob || !ref) return null;
  const day = value => {
    const d = new Date(value);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };
  const days = (day(ref) - day(dob)) / 86400000;
  return Number.isFinite(days) && days >= 0 ? days : null;
}

function lmsToValueAtZ(z, { L, M, S }) {
  if (Math.abs(L) < 1e-6) return M * Math.exp(S * z);
  return M * Math.pow(1 + L * S * z, 1 / L);
}

// Compute WHO Z-score with official ±3 SD extrapolation.
function computeZScore(value, lms) {
  if (!lms || !Number.isFinite(value) || value <= 0) return null;
  const { L, M, S } = lms;
  let z = Math.abs(L) < 1e-6
    ? Math.log(value / M) / S
    : (Math.pow(value / M, L) - 1) / (L * S);

  if (z > 3) {
    const sd3 = lmsToValueAtZ(3, lms);
    const sd2 = lmsToValueAtZ(2, lms);
    const sd23 = sd3 - sd2;
    if (sd23 > 0) z = 3 + (value - sd3) / sd23;
  } else if (z < -3) {
    const sd3neg = lmsToValueAtZ(-3, lms);
    const sd2neg = lmsToValueAtZ(-2, lms);
    const sd23neg = sd2neg - sd3neg;
    if (sd23neg > 0) z = -3 + (value - sd3neg) / sd23neg;
  }

  return Number(z.toFixed(2));
}

function calculateAgeMonths(dob, referenceDate = new Date()) {
  if (!dob) return null;
  const birth = new Date(dob);
  const ref = new Date(referenceDate);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime())) return null;
  const diffDays = (ref.getTime() - birth.getTime()) / 86400000;
  if (diffDays < 0) return 0;
  // WHO defines 1 month = 30.4375 days (365.25 / 12).
  return Number((diffDays / 30.4375).toFixed(2));
}

function calculateBMI(heightCm, weightKg) {
  const h = Number(heightCm);
  const w = Number(weightKg);
  if (!Number.isFinite(h) || !Number.isFinite(w) || h <= 0 || w <= 0) return null;
  const heightM = h / 100;
  return Number((w / (heightM * heightM)).toFixed(2));
}

function classifySingleZ(z, type) {
  if (z === null || !Number.isFinite(z)) return 'unknown';
  if (type === 'waz') {
    if (z < -3) return 'severely_underweight';
    if (z < -2) return 'underweight';
    if (z > 2) return 'above_expected_weight';
    return 'normal';
  }
  if (type === 'haz') {
    if (z < -3) return 'severely_stunted';
    if (z < -2) return 'stunted';
    if (z > 3) return 'very_tall';
    return 'normal';
  }
  if (type === 'baz') {
    if (z < -3) return 'severely_wasted';
    if (z < -2) return 'wasted';
    if (z > 3) return 'obese';
    if (z > 2) return 'overweight';
    if (z > 1) return 'risk_of_overweight';
    return 'normal';
  }
  return 'unknown';
}

function assessGrowth({ height, weight, dob, gender, position = 'auto', beneficiary_type = 'child', referenceDate = new Date() }) {
  const h = Number(height);
  const w = Number(weight);
  const bmi = calculateBMI(h, w);
  if (bmi === null) {
    throw new Error('Height and weight must be positive numbers.');
  }

  const days = ageDays(dob, referenceDate);
  const ageMonths = days === null ? null : Number((days / 30.4375).toFixed(2));
  const sex = String(gender || '').toLowerCase();
  if (beneficiary_type !== 'child' || days === null || days > 1826 || !['male','female'].includes(sex)) {
    return {
      bmi, age_months: ageMonths, standard_used: 'unavailable',
      z_scores: { waz: null, haz: null, baz: null },
      classifications: { waz: null, haz: null, baz: null },
      health_status: 'unassessed', who_classification: 'Outside WHO child reference or missing age/sex',
      growth_flags: [],
    };
  }
  if (!['auto', 'lying', 'standing'].includes(position)) {
    throw Object.assign(new Error('Select lying length or standing height.'), { statusCode: 400 });
  }
  const expected = days < 731 ? 'lying' : 'standing';
  const correction = position === 'auto' || position === expected ? 0 : expected === 'lying' ? 0.7 : -0.7;
  const length = h + correction;
  const index = days + (sex === 'female' ? 1827 : 0);
  const waz = computeZScore(w, weightTable[index]);
  const haz = computeZScore(length, lengthTable[index]);
  const baz = computeZScore(w / ((length / 100) ** 2), bmiTable[index]);

  const wazClass = classifySingleZ(waz, 'waz');
  const hazClass = classifySingleZ(haz, 'haz');
  const bazClass = classifySingleZ(baz, 'baz');

  const growth_flags = [];
  if (baz < -3) growth_flags.push('severe_wasting');
  else if (baz < -2) growth_flags.push('wasting');
  if (haz < -3) growth_flags.push('severe_stunting');
  else if (haz < -2) growth_flags.push('stunting');
  if (waz < -3) growth_flags.push('severe_underweight');
  else if (waz < -2) growth_flags.push('underweight');
  if (baz > 3) growth_flags.push('obesity');
  else if (baz > 2) growth_flags.push('overweight');
  else if (baz > 1) growth_flags.push('risk_of_overweight');

  // Map to the application's primary health_status enum by clinical priority:
  // acute wasting > severe/moderate stunting > underweight > overweight > normal.
  let health_status = 'normal';
  if (baz < -2) health_status = 'wasted';
  else if (haz < -2) health_status = 'stunted';
  else if (waz < -2) health_status = 'underweight';
  else if (baz > 2) health_status = 'overweight';

  const labelMap = {
    severely_wasted: 'Severely Wasted (BAZ < -3)',
    wasted: 'Wasted (BAZ < -2)',
    severely_stunted: 'Severely Stunted (HAZ < -3)',
    stunted: 'Stunted (HAZ < -2)',
    severely_underweight: 'Severely Underweight (WAZ < -3)',
    underweight: 'Underweight (WAZ < -2)',
    obese: 'Obese (BAZ > +3)',
    overweight: 'Overweight (BAZ > +2)',
    risk_of_overweight: 'Risk of Overweight (BAZ > +1)',
    normal: 'Normal Growth (WHO 2006)',
  };

  const primaryKey = [
    baz < -3 && 'severely_wasted',
    haz < -3 && 'severely_stunted',
    waz < -3 && 'severely_underweight',
    baz < -2 && 'wasted',
    haz < -2 && 'stunted',
    waz < -2 && 'underweight',
    baz > 3 && 'obese',
    baz > 2 && 'overweight',
    baz > 1 && 'risk_of_overweight',
    'normal',
  ].find(Boolean);

  return {
    bmi: calculateBMI(length, w),
    adjusted_height: Number(length.toFixed(2)),
    position: position === 'auto' ? expected : position,
    age_days: days,
    age_months: ageMonths,
    standard_used: 'who_lms_0_60m',
    z_scores: { waz, haz, baz },
    classifications: { waz: wazClass, haz: hazClass, baz: bazClass },
    health_status,
    who_classification: labelMap[primaryKey],
    growth_flags,
  };
}

module.exports = {
  assessGrowth,
  calculateAgeMonths,
  calculateBMI,
  computeZScore,
};
