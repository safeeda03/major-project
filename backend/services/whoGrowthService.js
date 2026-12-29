// WHO Child Growth Standards (2006) LMS-based Z-score calculation service.
// Covers children 0-60 months for:
//   - Weight-for-Age (WAZ)
//   - Length/Height-for-Age (HAZ)
//   - BMI-for-Age (BAZ)
// Falls back to standard BMI classification for beneficiaries > 60 months or
// non-child categories (pregnant_woman, lactating_mother, elderly_person).
//
// Formula (WHO 2006 LMS method with standard ±3 SD tail extrapolation):
//   z = ((y / M)^L - 1) / (L * S)   (or ln(y / M) / S when L === 0)
//   For |z| > 3 on non-normal indicators, WHO uses linear extrapolation
//   anchored at SD2pos/SD3pos (or SD2neg/SD3neg).

const MONTH_ANCHORS = [0, 3, 6, 9, 12, 15, 18, 24, 30, 36, 42, 48, 54, 60];

// Exact WHO 2006 LMS values at anchor months [L, M, S].
// Source: WHO Child Growth Standards (2006), tables for Boys and Girls 0-5 years.
const WHO_LMS = {
  wfa: {
    male: [
      [0.3487, 3.3464, 0.14602],   // 0m
      [0.1738, 6.3762, 0.11727],   // 3m
      [0.1395, 7.9340, 0.10958],   // 6m
      [0.1232, 8.9014, 0.10726],   // 9m
      [0.1140, 9.6479, 0.10665],   // 12m
      [0.1079, 10.3089, 0.10711],  // 15m
      [0.1025, 10.9385, 0.10793],  // 18m
      [0.0920, 12.1515, 0.10984],  // 24m
      [0.0796, 13.3029, 0.11218],  // 30m
      [0.0620, 14.3429, 0.11469],  // 36m
      [0.0398, 15.3247, 0.11756],  // 42m
      [0.0156, 16.3489, 0.12082],  // 48m
      [-0.0091, 17.3679, 0.12438], // 54m
      [-0.0332, 18.3366, 0.12814], // 60m
    ],
    female: [
      [0.3809, 3.2322, 0.14171],   // 0m
      [0.1213, 5.8458, 0.12139],   // 3m
      [0.0309, 7.2970, 0.11874],   // 6m
      [-0.0256, 8.2254, 0.11784],  // 9m
      [-0.0641, 8.9481, 0.11789],  // 12m
      [-0.0924, 9.5969, 0.11875],  // 15m
      [-0.1147, 10.2315, 0.12026], // 18m
      [-0.1489, 11.4775, 0.12412], // 24m
      [-0.1749, 12.6952, 0.12807], // 30m
      [-0.1945, 13.8503, 0.13191], // 36m
      [-0.2099, 14.9600, 0.13556], // 42m
      [-0.2225, 16.0697, 0.13913], // 48m
      [-0.2329, 17.1779, 0.14266], // 54m
      [-0.2414, 18.2193, 0.14608], // 60m
    ],
  },
  hfa: {
    // WHO Length-for-Age (0-24m) and Height-for-Age (24-60m). L = 1 (normal distribution).
    male: [
      [1, 49.8842, 0.03795], // 0m
      [1, 61.4292, 0.03328], // 3m
      [1, 67.6236, 0.03165], // 6m
      [1, 71.9687, 0.03117], // 9m
      [1, 75.7488, 0.03137], // 12m
      [1, 79.1458, 0.03198], // 15m
      [1, 82.2587, 0.03276], // 18m
      [1, 87.1161, 0.03507], // 24m (standing height; -0.7cm vs length)
      [1, 91.9089, 0.03651], // 30m
      [1, 96.0835, 0.03801], // 36m
      [1, 99.8588, 0.03940], // 42m
      [1, 103.3273, 0.04056], // 48m
      [1, 106.7124, 0.04156], // 54m
      [1, 109.9638, 0.04243], // 60m
    ],
    female: [
      [1, 49.1477, 0.03790], // 0m
      [1, 59.8029, 0.03516], // 3m
      [1, 65.7311, 0.03437], // 6m
      [1, 70.1435, 0.03418], // 9m
      [1, 74.0150, 0.03443], // 12m
      [1, 77.5236, 0.03500], // 15m
      [1, 80.7079, 0.03574], // 18m
      [1, 85.7153, 0.03775], // 24m (standing height)
      [1, 90.6929, 0.03913], // 30m
      [1, 95.0515, 0.04029], // 36m
      [1, 99.0356, 0.04124], // 42m
      [1, 102.7312, 0.04200], // 48m
      [1, 106.1973, 0.04264], // 54m
      [1, 109.4272, 0.04321], // 60m
    ],
  },
  bfa: {
    // WHO BMI-for-Age (kg/m^2), 0-60 months.
    male: [
      [-0.3053, 13.4069, 0.09558], // 0m
      [-0.0725, 16.8891, 0.08615], // 3m
      [0.0149, 17.3396, 0.08374],  // 6m
      [0.0598, 17.1778, 0.08239],  // 9m
      [0.0858, 16.8070, 0.08156],  // 12m
      [0.0987, 16.4337, 0.08111],  // 15m
      [0.1003, 16.1202, 0.08097],  // 18m
      [0.0764, 16.0189, 0.08142],  // 24m
      [0.0297, 15.7581, 0.08249],  // 30m
      [-0.0319, 15.5612, 0.08389], // 36m
      [-0.1046, 15.4242, 0.08556], // 42m
      [-0.1839, 15.3238, 0.08749], // 48m
      [-0.2654, 15.2602, 0.08971], // 54m
      [-0.3458, 15.2421, 0.09218], // 60m
    ],
    female: [
      [-0.0631, 13.3363, 0.09222], // 0m
      [0.0149, 16.3647, 0.08903],  // 3m
      [0.0140, 16.8764, 0.08785],  // 6m
      [-0.0082, 16.7042, 0.08710], // 9m
      [-0.0419, 16.3186, 0.08670], // 12m
      [-0.0809, 15.9327, 0.08660], // 15m
      [-0.1213, 15.6203, 0.08680], // 18m
      [-0.2016, 15.6761, 0.08780], // 24m
      [-0.2738, 15.4792, 0.08922], // 30m
      [-0.3383, 15.3652, 0.09080], // 36m
      [-0.3959, 15.3007, 0.09248], // 42m
      [-0.4472, 15.2650, 0.09427], // 48m
      [-0.4930, 15.2584, 0.09619], // 54m
      [-0.5338, 15.2846, 0.09822], // 60m
    ],
  },
};

function interpolateLMS(indicator, gender, ageMonths) {
  const normalizedGender = String(gender || '').toLowerCase() === 'female' ? 'female' : 'male';
  const rows = WHO_LMS[indicator]?.[normalizedGender];
  if (!rows) return null;

  const clampedAge = Math.max(0, Math.min(60, ageMonths));
  for (let i = 0; i < MONTH_ANCHORS.length; i += 1) {
    if (clampedAge === MONTH_ANCHORS[i]) {
      const [L, M, S] = rows[i];
      return { L, M, S };
    }
    if (clampedAge < MONTH_ANCHORS[i + 1]) {
      const x0 = MONTH_ANCHORS[i];
      const x1 = MONTH_ANCHORS[i + 1];
      const t = (clampedAge - x0) / (x1 - x0);
      return {
        L: rows[i][0] + t * (rows[i + 1][0] - rows[i][0]),
        M: rows[i][1] + t * (rows[i + 1][1] - rows[i][1]),
        S: rows[i][2] + t * (rows[i + 1][2] - rows[i][2]),
      };
    }
  }
  const [L, M, S] = rows[rows.length - 1];
  return { L, M, S };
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

function assessGrowth({ height, weight, dob, gender, beneficiary_type = 'child', referenceDate = new Date() }) {
  const h = Number(height);
  const w = Number(weight);
  const bmi = calculateBMI(h, w);
  if (bmi === null) {
    throw new Error('Height and weight must be positive numbers.');
  }

  const ageMonths = calculateAgeMonths(dob, referenceDate);
  const useWHO = beneficiary_type === 'child'
    && ageMonths !== null
    && ageMonths >= 0
    && ageMonths <= 60
    && ['male', 'female'].includes(String(gender || '').toLowerCase());

  if (!useWHO) {
    let health_status = 'normal';
    let who_classification = 'Normal BMI';
    const growth_flags = [];
    if (bmi < 18.5) {
      health_status = 'underweight';
      who_classification = bmi < 16 ? 'Severely Underweight (Adult BMI)' : 'Underweight (Adult BMI)';
      growth_flags.push(bmi < 16 ? 'severe_low_bmi' : 'low_bmi');
    } else if (bmi >= 25) {
      health_status = 'overweight';
      who_classification = bmi >= 30 ? 'Obese (Adult BMI)' : 'Overweight (Adult BMI)';
      growth_flags.push(bmi >= 30 ? 'obesity' : 'overweight');
    }
    return {
      bmi,
      age_months: ageMonths,
      standard_used: 'adult_bmi',
      z_scores: { waz: null, haz: null, baz: null },
      classifications: { waz: null, haz: null, baz: null },
      health_status,
      who_classification,
      growth_flags,
    };
  }

  const waz = computeZScore(w, interpolateLMS('wfa', gender, ageMonths));
  const haz = computeZScore(h, interpolateLMS('hfa', gender, ageMonths));
  const baz = computeZScore(bmi, interpolateLMS('bfa', gender, ageMonths));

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
    bmi,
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
  interpolateLMS,
};
