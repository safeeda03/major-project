const { validateVisit } = require('../services/recordValidation');
const MaternalHealthRecord = require('../models/MaternalHealthRecord');
const Beneficiary = require('../models/Beneficiary');
const { getScopedBeneficiaryIds } = require('../middleware/auth');

const MATERNAL_TYPES = ['pregnant_woman', 'lactating_mother'];

// Automated clinical risk screening for maternal checkups (WHO/MoHFW thresholds).
const evaluateMaternalRisk = ({ hemoglobin, blood_pressure_systolic, blood_pressure_diastolic, complications, gestational_weeks, weight, stage }) => {
  const factors = [];
  let level = 'low';
  const elevate = (next) => {
    if (next === 'high' || (next === 'moderate' && level === 'low')) level = next;
  };

  const hb = hemoglobin !== undefined && hemoglobin !== '' && hemoglobin !== null ? Number(hemoglobin) : null;
  if (hb !== null && Number.isFinite(hb)) {
    if (hb < 7) {
      elevate('high');
      factors.push(`Severe anaemia (Hb ${hb} g/dL < 7.0)`);
    } else if (hb < 10) {
      elevate('high');
      factors.push(`Moderate anaemia (Hb ${hb} g/dL < 10.0)`);
    } else if (hb < 11 && stage === 'pregnant') {
      elevate('moderate');
      factors.push(`Mild anaemia in pregnancy (Hb ${hb} g/dL < 11.0)`);
    }
  }

  const sys = blood_pressure_systolic !== undefined && blood_pressure_systolic !== '' && blood_pressure_systolic !== null ? Number(blood_pressure_systolic) : null;
  const dia = blood_pressure_diastolic !== undefined && blood_pressure_diastolic !== '' && blood_pressure_diastolic !== null ? Number(blood_pressure_diastolic) : null;
  if ((sys !== null && sys >= 160) || (dia !== null && dia >= 110)) {
    elevate('high');
    factors.push(`Severe hypertension (BP ${sys ?? '?'}/${dia ?? '?'} mmHg)`);
  } else if ((sys !== null && sys >= 140) || (dia !== null && dia >= 90)) {
    elevate('high');
    factors.push(`Hypertension / pre-eclampsia risk (BP ${sys ?? '?'}/${dia ?? '?'} mmHg)`);
  } else if ((sys !== null && sys >= 130) || (dia !== null && dia >= 85)) {
    elevate('moderate');
    factors.push(`Elevated blood pressure (BP ${sys ?? '?'}/${dia ?? '?'} mmHg)`);
  }

  if (weight !== undefined && weight !== '' && weight !== null && Number(weight) < 45) {
    elevate('moderate');
    factors.push(`Low maternal weight (${weight} kg < 45 kg)`);
  }

  if (gestational_weeks !== undefined && gestational_weeks !== '' && gestational_weeks !== null && Number(gestational_weeks) > 40) {
    elevate('moderate');
    factors.push(`Post-term pregnancy (${gestational_weeks} weeks)`);
  }

  if (complications && String(complications).trim()) {
    const text = String(complications).toLowerCase();
    if (/bleed|bleeding|seizure|eclampsia|severe|swelling|edema|oedema|blurred|headache|diabetes|gdm|twin|fever|preterm|reduced movement/.test(text)) {
      elevate('high');
      factors.push(`Danger sign / complication reported: ${String(complications).trim()}`);
    } else {
      elevate('moderate');
      factors.push(`Complication noted: ${String(complications).trim()}`);
    }
  }

  return { risk_level: level, risk_factors: factors };
};

const computeEDD = (lmpDate) => {
  if (!lmpDate) return undefined;
  const d = new Date(lmpDate);
  if (Number.isNaN(d.getTime())) return undefined;
  // Naegele's rule: LMP + 280 days (40 weeks).
  d.setUTCDate(d.getUTCDate() + 280);
  return d;
};

exports.evaluateMaternalRisk = evaluateMaternalRisk;

exports.getAllMaternalRecords = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    const records = await MaternalHealthRecord.find(ids ? { beneficiary_id: { $in: ids } } : {})
      .sort({ date: -1, createdAt: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: 'Could not load maternal health records.', error: error.message });
  }
};

exports.getMaternalRecordsByBeneficiary = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    if (ids && !ids.includes(req.params.beneficiaryId)) {
      return res.status(403).json({ message: 'You cannot access records for this beneficiary.' });
    }
    const records = await MaternalHealthRecord.find({ beneficiary_id: req.params.beneficiaryId })
      .sort({ date: -1, createdAt: -1 });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: 'Could not load maternal health records.', error: error.message });
  }
};

exports.createMaternalRecord = async (req, res) => {
  try {
    if (req.user.role !== 'worker' || !req.user.centreId) {
      return res.status(403).json({ message: 'Only an assigned Anganwadi worker can add maternal health records.' });
    }
    const beneficiary_id = String(req.body.beneficiary_id || '').trim().toUpperCase();
    const beneficiary = await Beneficiary.findOne({ beneficiary_id });
    if (!beneficiary) return res.status(404).json({ message: 'Beneficiary not found.' });
    if (beneficiary.anganwadi_id !== req.user.centreId) {
      return res.status(403).json({ message: 'This beneficiary does not belong to your centre.' });
    }
    if (!MATERNAL_TYPES.includes(beneficiary.beneficiary_type)) {
      return res.status(400).json({ message: 'Maternal health records are only for pregnant women or lactating mothers.' });
    }

    const invalid = validateVisit(req.body);
    if (invalid) return res.status(400).json({ message: invalid });
    const stage = req.body.stage || (beneficiary.beneficiary_type === 'lactating_mother' ? 'lactating' : 'pregnant');
    const lmp_date = req.body.lmp_date || undefined;
    const edd_date = req.body.edd_date || (stage === 'pregnant' ? computeEDD(lmp_date) : undefined);
    const { risk_level, risk_factors } = evaluateMaternalRisk({ ...req.body, stage });

    const toNum = (v) => (v === '' || v === null || v === undefined ? undefined : Number(v));
    const record = await MaternalHealthRecord.create({
      beneficiary_id,
      stage,
      anc_visit_number: toNum(req.body.anc_visit_number),
      lmp_date,
      edd_date,
      gestational_weeks: toNum(req.body.gestational_weeks),
      weight: toNum(req.body.weight),
      blood_pressure_systolic: toNum(req.body.blood_pressure_systolic),
      blood_pressure_diastolic: toNum(req.body.blood_pressure_diastolic),
      hemoglobin: toNum(req.body.hemoglobin),
      ifa_tablets_given: toNum(req.body.ifa_tablets_given) ?? 0,
      tt_dose: req.body.tt_dose || '',
      supplements: req.body.supplements || '',
      complications: req.body.complications || '',
      next_anc_date: req.body.next_anc_date || undefined,
      risk_level,
      risk_factors,
      recommendations: req.body.recommendations || (risk_level === 'high' ? 'Refer to ANM / Medical Officer immediately for high-risk maternal review.' : ''),
      notes: req.body.notes || '',
      date: req.body.date || new Date(),
    });

    res.status(201).json({
      message: 'Maternal health record saved successfully.',
      record,
    });
  } catch (error) {
    res.status(error.name === 'ValidationError' ? 400 : 500).json({ message: error.message || 'Could not save maternal health record.' });
  }
};

exports.updateMaternalRecord = async (req, res) => {
  try {
    const current = await MaternalHealthRecord.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Maternal health record not found.' });
    const ids = await getScopedBeneficiaryIds(req.user);
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) {
      return res.status(403).json({ message: 'This record is outside your access.' });
    }

    const merged = { ...current.toObject(), ...req.body };
    const invalid = validateVisit(merged);
    if (invalid) return res.status(400).json({ message: invalid });
    const { risk_level, risk_factors } = evaluateMaternalRisk(merged);
    const toNum = (v) => (v === '' || v === null || v === undefined ? undefined : Number(v));

    const update = {
      stage: merged.stage,
      anc_visit_number: toNum(merged.anc_visit_number),
      lmp_date: merged.lmp_date || undefined,
      edd_date: merged.stage === 'pregnant' ? (computeEDD(merged.lmp_date) || null) : null,
      gestational_weeks: toNum(merged.gestational_weeks),
      weight: toNum(merged.weight),
      blood_pressure_systolic: toNum(merged.blood_pressure_systolic),
      blood_pressure_diastolic: toNum(merged.blood_pressure_diastolic),
      hemoglobin: toNum(merged.hemoglobin),
      ifa_tablets_given: toNum(merged.ifa_tablets_given) ?? 0,
      tt_dose: merged.tt_dose || '',
      supplements: merged.supplements || '',
      complications: merged.complications || '',
      next_anc_date: merged.next_anc_date || undefined,
      risk_level,
      risk_factors,
      recommendations: merged.recommendations || '',
      notes: merged.notes || '',
      date: merged.date || current.date,
    };

    for (const key of Object.keys(update)) if (update[key] === undefined) update[key] = null;
    const record = await MaternalHealthRecord.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    res.json({ message: 'Maternal health record updated successfully.', record });
  } catch (error) {
    res.status(error.name === 'ValidationError' ? 400 : 500).json({ message: error.message || 'Could not update maternal health record.' });
  }
};

exports.deleteMaternalRecord = async (req, res) => {
  try {
    const current = await MaternalHealthRecord.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Maternal health record not found.' });
    const ids = await getScopedBeneficiaryIds(req.user);
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) {
      return res.status(403).json({ message: 'This record is outside your access.' });
    }
    await MaternalHealthRecord.findByIdAndDelete(req.params.id);
    res.json({ message: 'Maternal health record deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete maternal health record.', error: error.message });
  }
};
