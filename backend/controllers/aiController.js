const AIService = require('../services/aiService');
const Beneficiary = require('../models/Beneficiary');
const { getScopedBeneficiaryIds, canAccessBeneficiary } = require('../middleware/auth');

exports.assessMeasurement = async (req, res) => {
  try {
    const { beneficiary_id, height, weight, dob, gender, beneficiary_type, date } = req.body;
    const h = Number(height);
    const w = Number(weight);
    if (!Number.isFinite(h) || h <= 0 || !Number.isFinite(w) || w <= 0) {
      return res.status(400).json({ message: 'Height and weight must be positive numbers.' });
    }

    let profile = { dob, gender, beneficiary_type: beneficiary_type || 'child' };
    if (beneficiary_id) {
      const beneficiary = await Beneficiary.findOne({ beneficiary_id: String(beneficiary_id).trim().toUpperCase() }).lean();
      if (!beneficiary) return res.status(404).json({ message: 'Beneficiary not found.' });
      if (!canAccessBeneficiary(req.user, beneficiary)) {
        return res.status(403).json({ message: 'You cannot assess a beneficiary outside your access scope.' });
      }
      profile = beneficiary;
    }

    const assessment = await AIService.classifyGrowth({
      height: h,
      position: req.body.position,
      weight: w,
      dob: profile.dob,
      gender: profile.gender,
      beneficiary_type: profile.beneficiary_type || 'child',
      date: date || new Date(),
    });
    res.json(assessment);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Could not assess measurement.' });
  }
};

exports.getBeneficiaryRisk = async (req, res) => {
  try {
    const beneficiary = await Beneficiary.findOne({ beneficiary_id: String(req.params.beneficiaryId || '').trim().toUpperCase() }).lean();
    if (!beneficiary) return res.status(404).json({ message: 'Beneficiary not found.' });
    if (!canAccessBeneficiary(req.user, beneficiary)) {
      return res.status(403).json({ message: 'You cannot access risk assessment for this beneficiary.' });
    }
    const assessment = await AIService.predictHealthRisks(beneficiary.beneficiary_id);
    res.json(assessment);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Could not compute risk assessment.' });
  }
};

exports.getRiskSummary = async (req, res) => {
  try {
    if (req.user.role === 'parent') {
      return res.status(403).json({ message: 'Parents can only view their linked child assessment.' });
    }
    const ids = await getScopedBeneficiaryIds(req.user);
    const summary = await AIService.getRiskSummary(ids);
    // Keep summary response compact by omitting full assessments array.
    const { assessments, ...compact } = summary;
    // Count each child once, before the dashboard's list of alerts is truncated.
    const groups = new Map();
    for (const item of assessments) {
      if (item.beneficiary_type !== 'child' || !item.anganwadi_id) continue;
      const row = groups.get(item.anganwadi_id) || {
        centre_id: item.anganwadi_id, children: 0, high: 0, moderate: 0, pending: 0, growthConcerns: 0,
      };
      row.children++;
      if (['critical', 'high'].includes(item.riskLevel)) row.high++;
      if (item.riskLevel === 'moderate') row.moderate++;
      if (item.riskLevel === 'unassessed') row.pending++;
      else if (item.growth?.growth_flags?.length) row.growthConcerns++;
      groups.set(item.anganwadi_id, row);
    }
    res.json({ ...compact, centreRisks: [...groups.values()] });
  } catch (error) {
    res.status(500).json({ message: 'Could not compute AI risk summary.', error: error.message });
  }
};
