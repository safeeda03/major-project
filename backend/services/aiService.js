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

    let riskScore = 0;
    const factors = [];
    if (growth.growth_flags.includes('severe_wasting')) { riskScore += 75; factors.push('Severe wasting detected (BAZ < -3)'); }
    else if (growth.growth_flags.includes('wasting')) { riskScore += 45; factors.push('Acute wasting detected (BAZ < -2)'); }
    if (growth.growth_flags.includes('severe_stunting')) { riskScore += 55; factors.push('Severe stunting detected (HAZ < -3)'); }
    else if (growth.growth_flags.includes('stunting')) { riskScore += 30; factors.push('Stunting detected (HAZ < -2)'); }
    if (growth.growth_flags.includes('severe_underweight')) { riskScore += 60; factors.push('Severe underweight detected (WAZ < -3)'); }
    else if (growth.growth_flags.includes('underweight')) { riskScore += 35; factors.push('Underweight detected (WAZ < -2)'); }
    if (growth.growth_flags.includes('obesity')) { riskScore += 40; factors.push('Obesity indicator (BAZ > +3)'); }
    else if (growth.growth_flags.includes('overweight')) { riskScore += 22; factors.push('Overweight indicator (BAZ > +2)'); }
    else if (growth.growth_flags.includes('risk_of_overweight')) { riskScore += 10; factors.push('Risk of overweight (BAZ > +1)'); }
    if (growth.growth_flags.includes('severe_low_bmi')) { riskScore += 55; factors.push('Severe low BMI (< 16)'); }
    else if (growth.growth_flags.includes('low_bmi')) { riskScore += 30; factors.push('Low BMI (< 18.5)'); }

    const risk_score = clampScore(riskScore);
    const risk_level = scoreToRiskLevel(risk_score);

    return {
      ...growth,
      status: growth.health_status,
      riskScore: risk_score,
      riskLevel: growth.standard_used === 'unavailable' ? 'unassessed' : risk_level,
      method: 'rule-based',
      factors,
      recommendations: growth.standard_used === 'unavailable' ? [] : buildRecommendations(growth.growth_flags),
    };
  }

  // Full multi-signal malnutrition & health-risk evaluation for a beneficiary.
  static evaluateBeneficiaryRecords({ beneficiary, healthRecords = [], nutritionRecords = [], vaccinations = [], attendanceRecords = [], maternalRecords = [] }) {
    const sortedHealth = [...healthRecords].sort((a, b) => new Date(b.date) - new Date(a.date));
    const sortedNutrition = [...nutritionRecords].sort((a, b) => new Date(b.date) - new Date(a.date));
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

      if (growthAssessment.standard_used !== 'unavailable') signalsAvailable += 1;
      const gf = growthAssessment.growth_flags;
      flags.push(...gf);
      if (gf.includes('severe_wasting')) { riskScore += 70; factors.push(`Severe wasting (BAZ ${growthAssessment.z_scores.baz})`); }
      else if (gf.includes('wasting')) { riskScore += 42; factors.push(`Wasting (BAZ ${growthAssessment.z_scores.baz})`); }
      if (gf.includes('severe_stunting')) { riskScore += 50; factors.push(`Severe stunting (HAZ ${growthAssessment.z_scores.haz})`); }
      else if (gf.includes('stunting')) { riskScore += 28; factors.push(`Stunting (HAZ ${growthAssessment.z_scores.haz})`); }
      if (gf.includes('severe_underweight')) { riskScore += 55; factors.push(`Severe underweight (WAZ ${growthAssessment.z_scores.waz})`); }
      else if (gf.includes('underweight')) { riskScore += 30; factors.push(`Underweight (WAZ ${growthAssessment.z_scores.waz})`); }
      if (gf.includes('obesity')) { riskScore += 35; factors.push(`Obesity indicator (BAZ ${growthAssessment.z_scores.baz})`); }
      else if (gf.includes('overweight')) { riskScore += 20; factors.push(`Overweight indicator (BAZ ${growthAssessment.z_scores.baz})`); }
      else if (gf.includes('risk_of_overweight')) { riskScore += 8; factors.push('Risk of overweight (BAZ > +1)'); }
      if (gf.includes('severe_low_bmi')) { riskScore += 50; factors.push('Severe low BMI (< 16)'); }
      else if (gf.includes('low_bmi')) { riskScore += 28; factors.push('Low BMI (< 18.5)'); }

      // Longitudinal growth velocity check (faltering trend between last two visits).
      if (previousHealth && new Date(previousHealth.date) < new Date(latestHealth.date) && growthAssessment.standard_used !== 'unavailable') {
        const prevAssessment = assessGrowth({
          height: previousHealth.height,
          position: previousHealth.position,
          weight: previousHealth.weight,
          dob: beneficiary.dob,
          gender: beneficiary.gender,
          beneficiary_type: beneficiary.beneficiary_type || 'child',
          referenceDate: previousHealth.date || new Date(),
        });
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
          factors.push(`Growth faltering detected (${weightDelta >= 0 ? '+' : ''}${weightDelta} kg since previous visit${wazDelta !== null ? `, ΔWAZ ${wazDelta >= 0 ? '+' : ''}${wazDelta}` : ''})`);
        }
      }
    }

    if (latestNutrition) {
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
        factors.push(`Low 30-day attendance (${attendanceRate}%)`);
      } else if (attendanceRate < 85) {
        riskScore += 6;
        factors.push(`Below-target 30-day attendance (${attendanceRate}%)`);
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

    const riskScoreFinal = clampScore(riskScore);
    const riskLevel = signalsAvailable ? scoreToRiskLevel(riskScoreFinal) : 'unassessed';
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
      recommendations: signalsAvailable ? buildRecommendations(flags) : [],
      nextAssessment: latestMaternal?.next_anc_date ? new Date(latestMaternal.next_anc_date).toISOString().slice(0, 10) : null,
      disclaimer: 'Automated screening indicator based on WHO 2006 standards and recorded data — not a medical diagnosis.',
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
        whoStatusCounts: { normal: 0, underweight: 0, wasted: 0, stunted: 0, overweight: 0 },
        maternalHighRisk: 0,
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
    const whoStatusCounts = { normal: 0, underweight: 0, wasted: 0, stunted: 0, overweight: 0 };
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
      flaggedBeneficiaries: flaggedBeneficiaries.slice(0, 20),
      assessments,
    };
  }
}

module.exports = AIService;
