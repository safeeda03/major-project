// AI Growth Assessment & Malnutrition Risk Prediction Service.
// Combines WHO 2006 LMS Z-scores with multi-signal longitudinal risk scoring
// (growth velocity, nutrition status, vaccination adherence, attendance trend,
// and maternal risk indicators) using persisted database records.

const Beneficiary = require('../models/Beneficiary');
const HealthRecord = require('../models/HealthRecord');
const NutritionRecord = require('../models/NutritionRecord');
const Vaccination = require('../models/Vaccination');
const Attendance = require('../models/Attendance');
const MaternalHealthRecord = require('../models/MaternalHealthRecord');
const { assessGrowth, calculateAgeMonths } = require('./whoGrowthService');

const RECOMMENDATIONS_BY_FLAG = {
  severe_wasting: [
    'Urgent referral to NRC / medical officer for Severe Acute Malnutrition (SAM) protocol screening.',
    'Check for bilateral pitting oedema, fever, diarrhoea, and appetite.',
    'Weekly weight and height follow-up until growth stabilises.',
  ],
  wasting: [
    'Increase energy- and protein-dense meals (egg, fish/chicken, dal, groundnut/sesame paste, milk/curd).',
    'Ensure 3 main meals plus 2–3 nutritious snacks daily with responsive feeding.',
    'Re-measure within 2 weeks and refer to ANM/health worker if weight does not improve.',
  ],
  severe_stunting: [
    'Refer for paediatric evaluation to review chronic nutrition, recurrent infections, and anaemia.',
    'Focus on daily protein, iron-rich foods, micronutrient supplementation (as advised), and hygiene.',
    'Monitor height/length monthly on the Anganwadi growth chart.',
  ],
  stunting: [
    'Strengthen daily dietary diversity: cereals, pulses, egg/milk, dark green leafy vegetables, and fruit.',
    'Counsel caregiver on handwashing, safe drinking water, and deworming schedule.',
    'Track height and weight monthly.',
  ],
  severe_underweight: [
    'Refer promptly to health worker/doctor to rule out underlying illness or severe undernutrition.',
    'Provide take-home ration / supplementary nutrition regularly and monitor weekly.',
  ],
  underweight: [
    'Add extra energy to home meals (small amount of oil/ghee, banana, boiled egg, dal).',
    'Encourage small, frequent meals; do not force-feed.',
    'Track weight gain every 2–4 weeks.',
  ],
  overweight: [
    'Encourage active play, limit sugary drinks and packaged snacks, and emphasise vegetables/fruit.',
    'Review portion sizes and feeding routines with caregiver.',
  ],
  obesity: [
    'Refer for dietary counselling and paediatric growth evaluation.',
    'Promote daily physical activity and replace refined snacks with whole foods.',
  ],
  growth_faltering: [
    'Weight or Z-score has dropped since the previous check-up; investigate recent illness or poor intake.',
    'Schedule an early repeat weighing within 2–4 weeks.',
  ],
  overdue_vaccination: [
    'Review the immunisation card and schedule overdue vaccine doses at the next VHND/clinic session.',
  ],
  low_attendance: [
    'Conduct a home visit to check the reason for frequent absences and ensure continuity of nutrition meals.',
  ],
  nutrition_risk: [
    'Follow up on the latest nutrition assessment and verify supplementary feeding adherence.',
  ],
  maternal_high_risk: [
    'Prioritise ANC follow-up with ANM/Medical Officer for anaemia, blood pressure, or complication monitoring.',
    'Ensure regular IFA tablet intake, calcium/supplementary nutrition, and safe delivery planning.',
  ],
};

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreToRiskLevel(score) {
  if (score >= 70) return 'critical';
  if (score >= 45) return 'high';
  if (score >= 20) return 'moderate';
  return 'low';
}

function buildRecommendations(flags) {
  const seen = new Set();
  const list = [];
  for (const flag of flags) {
    for (const rec of RECOMMENDATIONS_BY_FLAG[flag] || []) {
      if (!seen.has(rec)) {
        seen.add(rec);
        list.push(rec);
      }
    }
  }
  return list;
}

function nutritionAdvice(growth) {
  if (!growth || growth.standard_used === 'unavailable') return ['Arrange a current growth assessment with a health worker.'];
  const flags = growth.growth_flags;
  const advice = [...(growth.warnings || [])];
  if (flags.some(flag => flag.startsWith('severe_'))) advice.push('Seek prompt clinical assessment for severe growth concerns.');
  if (growth.age_days < 183) {
    advice.push('Review milk feeding and breastfeeding support with a health worker before introducing complementary foods.');
  } else if (flags.includes('wasting') || flags.includes('thinness') || flags.includes('underweight')) {
    advice.push('Review feeding difficulties and age-appropriate nutrient-dense meals with a health worker.');
  } else if (flags.some(flag => ['overweight','obesity','risk_of_overweight'].includes(flag))) {
    advice.push('Discuss an age-appropriate feeding plan with a clinician. Avoid restrictive diets.');
  } else if (flags.some(flag => flag.includes('stunting'))) {
    advice.push('Review dietary diversity, feeding history and recurrent illnesses with a health worker.');
  } else if (!advice.length) {
    advice.push('Continue age-appropriate varied meals and regular growth checks.');
  }
  return advice;
}


const growthRules = {
  severe_thinness: [70, 'Very thin for age.'],
  thinness: [42, 'Thin for age.'],
  severe_wasting: [70, 'Weight is very low for height.'],
  wasting: [42, 'Weight is low for height.'],
  severe_stunting: [50, 'Very short for age.'],
  stunting: [28, 'Short for age.'],
  severe_underweight: [55, 'Weight is very low for age.'],
  underweight: [30, 'Weight is low for age.'],
  obesity: [35, 'Weight is in the obesity range.'],
  overweight: [20, 'Weight is high for height or age.'],
  risk_of_overweight: [8, 'Weight is above the expected range.'],
};

function screenGrowth(growth) {
  if (!growth || growth.health_status === 'unassessed' || growth.requires_review) {
    return { points: null, reasons: [!growth ? 'Add height and weight to check growth.' :
      'Check the birth date, sex, visit date, height and weight before using this result.'] };
  }
  const rules = growth.growth_flags.map(flag => growthRules[flag]).filter(Boolean);
  return { points: rules.reduce((sum, [points]) => sum + points, 0), reasons: rules.map(([, reason]) => reason) };
}

class AIService {
  // Synchronous or async growth classification backed by WHO 2006 LMS standards.
  static async classifyGrowth(childData) {
    const { dob, age, gender, height, weight, beneficiary_type = 'child', date = new Date() } = childData;
    const effectiveDob = dob || (Number.isFinite(Number(age))
      ? new Date(new Date(date).getTime() - Number(age) * 12 * 30.4375 * 86400000)
      : null);

    const growth = assessGrowth({
      height,
      weight,
      dob: effectiveDob,
      gender,
      beneficiary_type,
      referenceDate: date,
      position: childData.position,
    });

    const { points, reasons: factors } = screenGrowth(growth);
    const risk_score = points === null ? null : clampScore(points);
    const risk_level = points === null ? 'unassessed' : scoreToRiskLevel(risk_score);

    return {
      ...growth,
      status: growth.health_status,
      riskScore: risk_score,
      riskLevel: growth.health_status === 'unassessed' ? 'unassessed' : risk_level,
      method: 'rule-based',
      factors,
      recommendations: points === null ? factors : nutritionAdvice(growth),
    };
  }

  // Full multi-signal malnutrition & health-risk evaluation for a beneficiary.
  static evaluateBeneficiaryRecords({ beneficiary, healthRecords = [], nutritionRecords = [], vaccinations = [], attendanceRecords = [], maternalRecords = [] }) {
    const sortedHealth = [...healthRecords].sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt) - new Date(a.createdAt));
    const sortedNutrition = [...nutritionRecords].sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt) - new Date(a.createdAt));
    const sortedMaternal = [...maternalRecords].sort((a, b) => new Date(b.date) - new Date(a.date));

    const latestHealth = sortedHealth[0] || null;
    const previousHealth = sortedHealth[1] || null;
    const latestNutrition = sortedNutrition[0] || null;
    const latestMaternal = sortedMaternal[0] || null;

    let riskScore = 0;
    let signalsAvailable = 0;
    const factors = [];
    const flags = [];
    let growthAssessment = null;
    let screening = screenGrowth(null);

    if (latestHealth) {
      growthAssessment = assessGrowth({
        height: latestHealth.height,
        position: latestHealth.position,
        weight: latestHealth.weight,
        dob: beneficiary.dob,
        gender: beneficiary.gender,
        beneficiary_type: beneficiary.beneficiary_type || 'child',
        referenceDate: latestHealth.date || new Date(),
      });

      screening = screenGrowth(growthAssessment);
      if (screening.points !== null) {
        signalsAvailable += 1;
        flags.push(...growthAssessment.growth_flags);
        factors.push(...screening.reasons);
        riskScore += screening.points;
      }

      // Longitudinal growth velocity check (faltering trend between last two visits).
      if (previousHealth && new Date(previousHealth.date) < new Date(latestHealth.date) && screening.points !== null) {
        const prevAssessment = assessGrowth({
          height: previousHealth.height,
          position: previousHealth.position,
          weight: previousHealth.weight,
          dob: beneficiary.dob,
          gender: beneficiary.gender,
          beneficiary_type: beneficiary.beneficiary_type || 'child',
          referenceDate: previousHealth.date || new Date(),
        });
        if (screenGrowth(prevAssessment).points !== null) {
          const weightDelta = Number((latestHealth.weight - previousHealth.weight).toFixed(2));
          const wazDelta = (growthAssessment.z_scores.waz !== null && prevAssessment.z_scores.waz !== null)
            ? Number((growthAssessment.z_scores.waz - prevAssessment.z_scores.waz).toFixed(2))
            : null;
          growthAssessment.trend = {
            previousDate: previousHealth.date,
            weightDeltaKg: weightDelta,
            wazDelta,
          };
          if (wazDelta !== null && (weightDelta < -0.2 || wazDelta <= -0.5)) {
            riskScore += 18;
            flags.push('growth_faltering');
            factors.push(weightDelta < -0.2 ? 'Weight fell by ' + Math.abs(weightDelta) + ' kg since the last visit.' :
              'Weight for age fell since the last visit. Check growth again.');
          }
        }
      }
    }

    if (latestNutrition && latestNutrition.nutrition_status !== 'unassessed' && !latestNutrition.source_health_id) {
      signalsAvailable += 1;
      const nStatus = latestNutrition.nutrition_status;
      if (['wasted', 'stunted', 'underweight'].includes(nStatus)) {
        riskScore += 18;
        flags.push('nutrition_risk');
        factors.push(`Latest nutrition assessment marked "${nStatus}"`);
      } else if (nStatus === 'overweight') {
        riskScore += 10;
        flags.push('overweight');
        factors.push('Latest nutrition assessment marked "overweight"');
      }
    }

    const today = new Date(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }));
    const overdueVaccines = vaccinations.filter((v) => !v.completed && v.next_due_date && new Date(v.next_due_date) < today);
    if (vaccinations.length) signalsAvailable += 1;
    if (overdueVaccines.length > 0) {
      riskScore += Math.min(20, 8 * overdueVaccines.length);
      flags.push('overdue_vaccination');
      factors.push(`${overdueVaccines.length} overdue vaccination${overdueVaccines.length === 1 ? '' : 's'}`);
    }

    const thirtyDaysAgo = new Date(+today - 29 * 86400000);
    const recentAttendance = attendanceRecords.filter((r) => new Date(r.date) >= thirtyDaysAgo && new Date(r.date) < +today + 86400000);
    let attendanceRate = null;
    if (recentAttendance.length) {
      signalsAvailable += 1;
      const units = recentAttendance.reduce((sum, r) => sum + (r.status === 'present' ? 1 : r.status === 'half-day' ? 0.5 : 0), 0);
      attendanceRate = Math.round((units / recentAttendance.length) * 100);
      if (attendanceRate < 75) {
        riskScore += 15;
        flags.push('low_attendance');
        factors.push(`Attendance in the last 30 days was low (${attendanceRate}%)`);
      } else if (attendanceRate < 85) {
        riskScore += 6;
        factors.push(`Attendance in the last 30 days was below target (${attendanceRate}%)`);
      }
    }

    if (latestMaternal) {
      signalsAvailable += 1;
      if (latestMaternal.risk_level === 'high') {
        riskScore += 45;
        flags.push('maternal_high_risk');
        factors.push(...(latestMaternal.risk_factors || ['High-risk maternal checkup']));
      } else if (latestMaternal.risk_level === 'moderate') {
        riskScore += 20;
        factors.push(...(latestMaternal.risk_factors || ['Moderate-risk maternal indicator']));
      }
    }

    const child = (beneficiary.beneficiary_type || 'child') === 'child';
    const missingGrowth = child && screening.points === null;
    if (missingGrowth) factors.unshift(...screening.reasons);
    const riskScoreFinal = signalsAvailable && !missingGrowth ? clampScore(riskScore) : null;
    const riskLevel = riskScoreFinal === null ? 'unassessed' : scoreToRiskLevel(riskScoreFinal);
    // Data completeness confidence (NOT claimed clinical diagnostic accuracy).
    const maxSignals = ['pregnant_woman', 'lactating_mother'].includes(beneficiary.beneficiary_type) ? 1 : 4;
    const confidence = Number(Math.min(1, signalsAvailable / maxSignals).toFixed(2));

    return {
      beneficiary_id: beneficiary.beneficiary_id,
      name: beneficiary.name,
      beneficiary_type: beneficiary.beneficiary_type || 'child',
      age_months: calculateAgeMonths(beneficiary.dob),
      riskScore: riskScoreFinal,
      riskLevel,
      method: 'rule-based',
      dataCompleteness: confidence,
      confidence,
      attendanceRate,
      overdueVaccinationCount: overdueVaccines.length,
      growth: growthAssessment,
      latestNutritionStatus: latestNutrition?.nutrition_status || null,
      latestMaternalRisk: latestMaternal?.risk_level || null,
      factors,
      risks: factors,
      recommendations: missingGrowth ? [...screening.reasons, ...buildRecommendations(flags)] : signalsAvailable ? [...(growthAssessment ? nutritionAdvice(growthAssessment) : []),
        ...buildRecommendations(flags.filter(flag => !growthAssessment?.growth_flags.includes(flag)))] : [],
      nextAssessment: latestMaternal?.next_anc_date ? new Date(latestMaternal.next_anc_date).toISOString().slice(0, 10) : null,
      disclaimer: 'This check uses current records. It cannot predict future illness or replace a medical assessment.',
    };
  }

  static async predictHealthRisks(beneficiaryId) {
    const beneficiary = await Beneficiary.findOne({ beneficiary_id: beneficiaryId }).lean();
    if (!beneficiary) {
      const error = new Error('Beneficiary not found.');
      error.statusCode = 404;
      throw error;
    }

    const [healthRecords, nutritionRecords, vaccinations, attendanceRecords, maternalRecords] = await Promise.all([
      HealthRecord.find({ beneficiary_id: beneficiaryId }).sort({ date: -1 }).lean(),
      NutritionRecord.find({ beneficiary_id: beneficiaryId }).sort({ date: -1 }).lean(),
      Vaccination.find({ beneficiary_id: beneficiaryId }).lean(),
      Attendance.find({ beneficiary_id: beneficiaryId }).lean(),
      MaternalHealthRecord.find({ beneficiary_id: beneficiaryId }).sort({ date: -1 }).lean(),
    ]);

    return this.evaluateBeneficiaryRecords({
      beneficiary,
      healthRecords,
      nutritionRecords,
      vaccinations,
      attendanceRecords,
      maternalRecords,
    });
  }

  static async getRiskSummary(scopedBeneficiaryIds = null) {
    const beneficiaryFilter = scopedBeneficiaryIds ? { beneficiary_id: { $in: scopedBeneficiaryIds } } : {};
    const beneficiaries = await Beneficiary.find(beneficiaryFilter).lean();
    const ids = beneficiaries.map((b) => b.beneficiary_id);
    if (!ids.length) {
      return {
        totalAssessed: 0,
        riskCounts: { critical: 0, high: 0, moderate: 0, low: 0, unassessed: 0 },
        whoStatusCounts: { normal: 0, underweight: 0, wasted: 0, stunted: 0, overweight: 0, thin: 0, obese: 0, at_risk: 0, unassessed: 0 },
        maternalHighRisk: 0,
        pendingGrowth: [],
        flaggedBeneficiaries: [],
        assessments: [],
      };
    }

    const recordFilter = { beneficiary_id: { $in: ids } };
    const [healthRecords, nutritionRecords, vaccinations, attendanceRecords, maternalRecords] = await Promise.all([
      HealthRecord.find(recordFilter).sort({ date: -1 }).lean(),
      NutritionRecord.find(recordFilter).sort({ date: -1 }).lean(),
      Vaccination.find(recordFilter).lean(),
      Attendance.find(recordFilter).lean(),
      MaternalHealthRecord.find(recordFilter).sort({ date: -1 }).lean(),
    ]);

    const groupBy = (items) => items.reduce((map, item) => {
      const key = item.beneficiary_id;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
      return map;
    }, new Map());

    const healthMap = groupBy(healthRecords);
    const nutritionMap = groupBy(nutritionRecords);
    const vaccineMap = groupBy(vaccinations);
    const attendanceMap = groupBy(attendanceRecords);
    const maternalMap = groupBy(maternalRecords);

    const riskCounts = { critical: 0, high: 0, moderate: 0, low: 0, unassessed: 0 };
    const whoStatusCounts = { normal: 0, underweight: 0, wasted: 0, stunted: 0, overweight: 0, thin: 0, obese: 0, at_risk: 0, unassessed: 0 };
    let maternalHighRisk = 0;

    const assessments = beneficiaries.map((beneficiary) => {
      const result = this.evaluateBeneficiaryRecords({
        beneficiary,
        healthRecords: healthMap.get(beneficiary.beneficiary_id) || [],
        nutritionRecords: nutritionMap.get(beneficiary.beneficiary_id) || [],
        vaccinations: vaccineMap.get(beneficiary.beneficiary_id) || [],
        attendanceRecords: attendanceMap.get(beneficiary.beneficiary_id) || [],
        maternalRecords: maternalMap.get(beneficiary.beneficiary_id) || [],
      });
      riskCounts[result.riskLevel] = (riskCounts[result.riskLevel] || 0) + 1;
      if (result.growth?.health_status && whoStatusCounts[result.growth.health_status] !== undefined) {
        whoStatusCounts[result.growth.health_status] += 1;
      }
      if (result.latestMaternalRisk === 'high') maternalHighRisk += 1;
      return { ...result, _id: String(beneficiary._id), anganwadi_id: beneficiary.anganwadi_id };
    });

    const flaggedBeneficiaries = assessments
      .filter((item) => ['critical', 'high', 'moderate'].includes(item.riskLevel))
      .sort((a, b) => b.riskScore - a.riskScore);

    return {
      totalAssessed: assessments.length - riskCounts.unassessed,
      riskCounts,
      whoStatusCounts,
      maternalHighRisk,
      pendingGrowth: assessments.filter(item => item.beneficiary_type === 'child' && item.riskLevel === 'unassessed')
        .map(item => ({ beneficiary_id: item.beneficiary_id, reason: item.factors[0] })),
      flaggedBeneficiaries: flaggedBeneficiaries.slice(0, 20),
      assessments,
    };
  }
}

module.exports = AIService;
