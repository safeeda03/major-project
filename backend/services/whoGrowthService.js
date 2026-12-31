// WHO Anthro daily LMS tables, see ../data/who/README.md.
const fs = require('node:fs');
const path = require('node:path');

function loadTable(name, first = 0, last = 1826, scale = 1) {
  const count = (last - first) * scale + 1;
  const file = path.join(__dirname, '../data/who', name + '.txt');
  const rows = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).slice(1);
  if (rows.length !== 2 * count) throw Error('Incomplete WHO table: ' + name);
  return rows.map((row, i) => {
    const [sex, day, L, M, S] = row.split('\t').map(Number);
    if (sex !== 1 + Math.floor(i / count) || day !== first + (i % count) / scale ||
        !Number.isFinite(L) || !(M > 0 && S > 0)) throw Error('Invalid WHO row: ' + row);
    return { L, M, S };
  });
}

const weightTable = loadTable('weianthro');
const lengthTable = loadTable('lenanthro');
const bmiTable = loadTable('bmianthro');

const wfl = loadTable('wflanthro', 45, 110, 10);
const wfh = loadTable('wfhanthro', 65, 120, 10);
const olderHeight = loadTable('hfawho2007', 60, 229);
const olderBMI = loadTable('bfawho2007', 60, 229);
const olderWeight = loadTable('wfawho2007', 60, 121);

// Interpolate the LMS coefficients, as in WHO AnthroPlus.
function lookup(table, female, offset) {
  const count = table.length / 2;
  if (offset < 0 || offset > count - 1) return null;
  const i = Math.floor(offset) + (female ? count : 0);
  const fraction = offset % 1;
  if (!fraction) return table[i];
  const result = {};
  for (const key of ['L','M','S']) {
    result[key] = table[i][key] + fraction * (table[i+1][key] - table[i][key]);
  }
  return result;
}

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

  // Remove floating-point noise at exact cutoffs before comparing scores.
  return Number(z.toPrecision(13));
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
  if (beneficiary_type !== 'child' || days === null || days / 30.4375 >= 229 || !['male','female'].includes(sex)) {
    return {
      bmi, age_days: days, age_months: ageMonths, standard_used: 'unavailable',
      z_scores: { waz: null, haz: null, baz: null, whz: null },
      classifications: { waz: null, haz: null, baz: null, whz: null },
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
  const female = sex === 'female';
  const older = days > 1826;
  const months = days / 30.4375;
  const index = days + (female ? 1827 : 0);
  const waz = computeZScore(w, older ? (months < 121 ? lookup(olderWeight, female, months - 60) : null) : weightTable[index]);
  const haz = computeZScore(length, older ? lookup(olderHeight, female, months - 60) : lengthTable[index]);
  const baz = computeZScore(w / ((length / 100) ** 2), older ? lookup(olderBMI, female, months - 60) : bmiTable[index]);
  const lying = expected === 'lying';
  const whz = older ? null : computeZScore(w, lookup(lying ? wfl : wfh, female,
    Math.round(length * 10) - (lying ? 450 : 650)));
  const indicator = older ? 'BAZ' : lying ? 'WLZ' : 'WHZ';
  const relative = older ? baz : whz;
  const rawScores = { waz, haz, baz, whz };
  const z_scores = Object.fromEntries(Object.entries(rawScores).map(([key, score]) =>
    [key, score == null ? null : Number(score.toFixed(2))]));
  const warnings = [];
  for (const [key, score] of Object.entries(rawScores)) {
    const limit = key === 'haz' ? 6 : 5;
    if (score != null && (score > limit || score < (key === 'waz' ? -6 : -limit))) {
      warnings.push(key.toUpperCase() + ' is extreme. Recheck age, sex, weight and length or height.');
    }
  }
  const growth_flags = [];
  const findings = [];
  function flag(code, status, label) {
    growth_flags.push(code);
    findings.push({ status, label });
  }
  if (relative != null && relative < -2) {
    const severe = relative < -3;
    flag((severe ? 'severe_' : '') + (older ? 'thinness' : 'wasting'), older ? 'thin' : 'wasted',
      (severe ? 'Severe ' : '') + (older ? 'Thinness' : 'Wasting') + ' (' + indicator + ')');
  }
  if (haz < -2) flag(haz < -3 ? 'severe_stunting' : 'stunting', 'stunted',
    haz < -3 ? 'Severely Stunted (HAZ < -3)' : 'Stunted (HAZ < -2)');
  if (waz != null && waz < -2) flag(waz < -3 ? 'severe_underweight' : 'underweight', 'underweight',
    waz < -3 ? 'Severely Underweight (WAZ < -3)' : 'Underweight (WAZ < -2)');
  if (relative > (older ? 2 : 3)) flag('obesity', 'obese', 'Obesity (' + indicator + ')');
  else if (relative > (older ? 1 : 2)) flag('overweight', 'overweight', 'Overweight (' + indicator + ')');
  else if (relative > 1) flag('risk_of_overweight', 'at_risk', 'Risk of overweight (' + indicator + ')');
  const requires_review = warnings.length > 0;
  if (!older && whz == null) warnings.push(indicator + ' unavailable outside ' + (lying ? '45-110' : '65-120') + ' cm.');
  const health_status = requires_review ? 'unassessed' : findings[0]?.status || (warnings.length ? 'unassessed' : 'normal');
  const labels = findings.map(item => item.label);
  if (!labels.length && !warnings.length) labels.push(older ? 'Normal Growth (WHO 2007)' : 'Normal Growth (WHO 2006)');
  return {
    bmi: calculateBMI(length, w),
    adjusted_height: Number(length.toFixed(2)),
    position: position === 'auto' ? expected : position,
    age_days: days, age_months: ageMonths,
    standard_used: older ? 'who_2007' : 'who_lms_0_60m',
    z_scores, indicator, warnings, requires_review,
    classifications: {
      waz: classifySingleZ(waz, 'waz'), haz: classifySingleZ(haz, 'haz'),
      baz: older ? (baz < -3 ? 'severe_thinness' : baz < -2 ? 'thinness' : baz > 2 ? 'obese' : baz > 1 ? 'overweight' : 'normal') : baz < -3 ? 'very_low_bmi_for_age' : baz < -2 ? 'low_bmi_for_age' : classifySingleZ(baz, 'baz'),
      whz: classifySingleZ(whz, 'baz'),
    },
    health_status, who_classification: [...labels, ...warnings].join(' / '), growth_flags,
  };
}

module.exports = {
  assessGrowth,
  calculateAgeMonths,
  calculateBMI,
  computeZScore,
};
