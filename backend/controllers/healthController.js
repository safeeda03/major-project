const HealthRecord = require('../models/HealthRecord');
const Beneficiary = require('../models/Beneficiary');
const AIService = require('../services/aiService');
const { getScopedBeneficiaryIds } = require('../middleware/auth');

const { day, today } = require('../services/recordValidation');
const getDayRange = (dateInput) => {
  if (!day(dateInput) || day(dateInput) > today()) return { start: new Date(NaN) };
  const raw = String(dateInput || '').trim();
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : '';
  const start = datePart ? new Date(`${datePart}T00:00:00.000Z`) : new Date(raw);
  if (Number.isNaN(start.getTime())) return { start, end: start };
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
};

const calculateHealthAssessment = async (height, weight, beneficiary, date, position = 'auto') => {
  const h = Number(height);
  const w = Number(weight);
  if (!Number.isFinite(h) || h < 20 || h > 250 || !Number.isFinite(w) || w < 0.5 || w > 250) {
    const error = new Error('Height must be between 20–250 cm and weight between 0.5–250 kg.');
    error.statusCode = 400;
    throw error;
  }
  if (!beneficiary || !day(beneficiary.dob) || day(date) < day(beneficiary.dob)) {
    throw Object.assign(new Error('Check the beneficiary and measurement date against the birth date.'), { statusCode: 400 });
  }
  const assessment = await AIService.classifyGrowth({
    height: h,
    position,
    weight: w,
    dob: beneficiary?.dob,
    gender: beneficiary?.gender,
    beneficiary_type: beneficiary?.beneficiary_type || 'child',
    date: date || new Date(),
  });
  return {
    height: h,
    position,
    weight: w,
    bmi: assessment.bmi,
    age_months: assessment.age_months,
    standard_used: assessment.standard_used,
    z_scores: assessment.z_scores,
    who_classification: assessment.who_classification,
    growth_flags: assessment.growth_flags,
    risk_level: assessment.riskLevel,
    risk_score: assessment.riskScore,
    health_status: assessment.health_status,
    assessment,
  };
};

// Re-evaluate old records on read so edits to DOB or sex and reference
// upgrades never leave the dashboard showing an earlier classification.
async function refreshGrowth(records) {
  const profiles = await Beneficiary.find({ beneficiary_id: { $in: [...new Set(records.map(r => r.beneficiary_id))] } }).lean();
  const lookup = new Map(profiles.map(p => [p.beneficiary_id, p]));
  return Promise.all(records.map(async record => {
    const row = record.toObject();
    try {
      const { assessment, ...values } = await calculateHealthAssessment(row.height, row.weight, lookup.get(row.beneficiary_id), row.date, row.position);
      return { ...row, ...values, resolved_position: assessment.position, age_days: assessment.age_days,
        classifications: assessment.classifications, requires_review: assessment.requires_review,
        warnings: assessment.warnings, recommendations: assessment.recommendations };
    } catch (error) {
      if (error.statusCode !== 400) throw error;
      return { ...row, z_scores: {}, growth_flags: [], standard_used: 'unavailable', health_status: 'unassessed',
        risk_level: 'unassessed', risk_score: null, who_classification: 'Verify measurement or birth date' };
    }
  }));
}

// Get all health records
exports.getAllHealthRecords = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    const healthRecords = await HealthRecord.find(ids ? { beneficiary_id: { $in: ids } } : {})
      .sort({ date: -1, createdAt: -1 });
    res.json(await refreshGrowth(healthRecords));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get health record by ID
exports.getHealthRecordById = async (req, res) => {
  try {
    const healthRecord = await HealthRecord.findById(req.params.id);
    if (!healthRecord) {
      return res.status(404).json({ message: 'Health record not found' });
    }
    res.json((await refreshGrowth([healthRecord]))[0]);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Create new health record (auto-computes WHO 2006 LMS Z-scores for children 0-60m)
exports.createHealthRecord = async (req, res) => {
  try {
    const { height, weight, date } = req.body;
    const beneficiary_id = String(req.body.beneficiary_id || '').trim().toUpperCase();
    if (req.user.role === 'parent' || !req.user.centreId) {
      return res.status(403).json({ message: 'Only an assigned Anganwadi worker can add health records.' });
    }
    const allowedIds = await getScopedBeneficiaryIds(req.user);
    if (!allowedIds.includes(beneficiary_id)) {
      return res.status(403).json({ message: 'This child does not belong to your centre.' });
    }

    const { start, end } = getDayRange(date);
    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({ message: 'A valid measurement date is required' });
    }

    const beneficiary = await Beneficiary.findOne({ beneficiary_id }).lean();
    const { assessment, ...computed } = await calculateHealthAssessment(height, weight, beneficiary, start, req.body.position);

    if (assessment.requires_review) return res.status(400).json({ message: assessment.warnings.join(' ') });
    const matchingRecords = await HealthRecord.find({
      beneficiary_id,
      date: { $gte: start, $lt: end }
    }).sort({ createdAt: 1 });

    const recordData = { beneficiary_id, ...computed, date: start };
    let healthRecord;
    let updated = false;

    if (matchingRecords.length) {
      healthRecord = await HealthRecord.findByIdAndUpdate(
        matchingRecords[0]._id,
        recordData,
        { new: true, runValidators: true }
      );
      updated = true;

      const duplicateIds = matchingRecords.slice(1).map((record) => record._id);
      if (duplicateIds.length) await HealthRecord.deleteMany({ _id: { $in: duplicateIds } });
    } else {
      healthRecord = await HealthRecord.create(recordData);
    }

    res.status(updated ? 200 : 201).json({
      message: updated ? 'Health record updated successfully' : 'Health record created successfully',
      healthRecord,
      whoAssessment: assessment,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Server error', error: error.message });
  }
};

// Update health record
exports.updateHealthRecord = async (req, res) => {
  try {
    const { beneficiary_id, height, weight, date } = req.body;
    const current = await HealthRecord.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Health record not found' });

    const allowedIds = await getScopedBeneficiaryIds(req.user);
    if (req.user.role !== 'supervisor' && !allowedIds.includes(current.beneficiary_id)) {
      return res.status(403).json({ message: 'This record is outside your access.' });
    }
    const targetBeneficiaryId = beneficiary_id ? String(beneficiary_id).trim().toUpperCase() : current.beneficiary_id;
    if (req.user.role === 'worker' && !allowedIds.includes(targetBeneficiaryId)) {
      return res.status(403).json({ message: 'This child does not belong to your centre.' });
    }

    const effectiveHeight = height !== undefined ? height : current.height;
    const effectiveWeight = weight !== undefined ? weight : current.weight;
    const effectiveDate = date ? getDayRange(date).start : current.date;
    if (Number.isNaN(new Date(effectiveDate).getTime())) {
      return res.status(400).json({ message: 'A valid measurement date is required.' });
    }

    const beneficiary = await Beneficiary.findOne({ beneficiary_id: targetBeneficiaryId }).lean();
    const { assessment, ...computed } = await calculateHealthAssessment(effectiveHeight, effectiveWeight, beneficiary, effectiveDate, req.body.position ?? current.position);
    if (assessment.requires_review) return res.status(400).json({ message: assessment.warnings.join(' ') });

    const healthRecord = await HealthRecord.findByIdAndUpdate(
      req.params.id,
      { beneficiary_id: targetBeneficiaryId, ...computed, date: effectiveDate },
      { new: true, runValidators: true }
    );

    res.json({
      message: 'Health record updated successfully',
      healthRecord,
      whoAssessment: assessment,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Server error', error: error.message });
  }
};

// Delete health record
exports.deleteHealthRecord = async (req, res) => {
  try {
    const current = await HealthRecord.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Health record not found' });
    const allowedIds = await getScopedBeneficiaryIds(req.user);
    if (req.user.role !== 'supervisor' && !allowedIds.includes(current.beneficiary_id)) {
      return res.status(403).json({ message: 'This record is outside your access.' });
    }
    await HealthRecord.findByIdAndDelete(req.params.id);
    res.json({ message: 'Health record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get health records by beneficiary
exports.getHealthRecordsByBeneficiary = async (req, res) => {
  try {
    const allowedIds = await getScopedBeneficiaryIds(req.user);
    if (allowedIds && !allowedIds.includes(req.params.beneficiaryId)) {
      return res.status(403).json({ message: 'You cannot access records for this beneficiary.' });
    }
    const records = await HealthRecord.find({ beneficiary_id: req.params.beneficiaryId })
      .sort({ date: -1, createdAt: -1 });
    const dateKeys = new Set();
    const healthRecords = records.filter((record) => {
      const dateKey = record.date.toISOString().slice(0, 10);
      if (dateKeys.has(dateKey)) return false;
      dateKeys.add(dateKey);
      return true;
    });
    res.json(await refreshGrowth(healthRecords));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
