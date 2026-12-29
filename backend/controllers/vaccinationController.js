const { validateDose } = require('../services/recordValidation');
const Vaccination = require('../models/Vaccination');
const { getScopedBeneficiaryIds } = require('../middleware/auth');

// Get all vaccination records
exports.getAllVaccinations = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    const vaccinations = await Vaccination.find(ids ? { beneficiary_id: { $in: ids } } : {});
    res.json(vaccinations);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get vaccination record by ID
exports.getVaccinationById = async (req, res) => {
  try {
    const vaccination = await Vaccination.findById(req.params.id);
    if (!vaccination) {
      return res.status(404).json({ message: 'Vaccination record not found' });
    }
    res.json(vaccination);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Create new vaccination record
exports.createVaccination = async (req, res) => {
  try {
    const { beneficiary_id, vaccine, date, next_due_date, completed } = req.body;
    const ids = await getScopedBeneficiaryIds(req.user);
    if (!req.user.centreId || !ids.includes(beneficiary_id)) return res.status(403).json({ message: 'This child does not belong to your centre.' });

    const invalid = validateDose(req.body);
    if (invalid) return res.status(400).json({ message: invalid });
    const vaccination = new Vaccination({
      beneficiary_id,
      vaccine,
      date,
      next_due_date,
      completed
    });

    await vaccination.save();

    res.status(201).json({
      message: 'Vaccination record created successfully',
      vaccination
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Update vaccination record
exports.updateVaccination = async (req, res) => {
  try {
    const { beneficiary_id, vaccine, date, next_due_date, completed } = req.body;

    const current = await Vaccination.findById(req.params.id);
    const ids = await getScopedBeneficiaryIds(req.user);
    if (!current) return res.status(404).json({ message: 'Vaccination record not found' });
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) return res.status(403).json({ message: 'This record is outside your access.' });
    const targetBeneficiaryId = beneficiary_id || current.beneficiary_id;
    if (req.user.role === 'worker' && !ids.includes(targetBeneficiaryId)) return res.status(403).json({ message: 'This child does not belong to your centre.' });
    const invalid = validateDose({ ...current.toObject(), ...req.body });
    if (invalid) return res.status(400).json({ message: invalid });
    const vaccination = await Vaccination.findByIdAndUpdate(
      req.params.id,
      {
        beneficiary_id: targetBeneficiaryId,
        ...(vaccine !== undefined ? { vaccine } : {}),
        ...(date !== undefined ? { date } : {}),
        ...(next_due_date !== undefined ? { next_due_date } : {}),
        ...(completed !== undefined ? { completed } : {}),
      },
      { new: true, runValidators: true }
    );

    if (!vaccination) {
      return res.status(404).json({ message: 'Vaccination record not found' });
    }

    res.json({
      message: 'Vaccination record updated successfully',
      vaccination
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Mark a due vaccination as completed. Completed vaccinations are excluded from due alerts.
exports.markVaccinationCompleted = async (req, res) => {
  try {
    const current = await Vaccination.findById(req.params.id);
    const ids = await getScopedBeneficiaryIds(req.user);
    if (!current) return res.status(404).json({ message: 'Vaccination record not found' });
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) return res.status(403).json({ message: 'This record is outside your access.' });
    const vaccination = await Vaccination.findByIdAndUpdate(
      req.params.id,
      { completed: true },
      { new: true, runValidators: true }
    );

    if (!vaccination) {
      return res.status(404).json({ message: 'Vaccination record not found' });
    }

    res.json({ message: 'Vaccination marked as completed', vaccination });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Restore a completed vaccination to due status if it was marked done by mistake.
exports.markVaccinationIncomplete = async (req, res) => {
  try {
    const current = await Vaccination.findById(req.params.id);
    const ids = await getScopedBeneficiaryIds(req.user);
    if (!current) return res.status(404).json({ message: 'Vaccination record not found' });
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) return res.status(403).json({ message: 'This record is outside your access.' });
    const vaccination = await Vaccination.findByIdAndUpdate(
      req.params.id,
      { completed: false },
      { new: true, runValidators: true }
    );

    if (!vaccination) {
      return res.status(404).json({ message: 'Vaccination record not found' });
    }

    res.json({ message: 'Vaccination marked as due', vaccination });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Delete vaccination record
exports.deleteVaccination = async (req, res) => {
  try {
    const current = await Vaccination.findById(req.params.id);
    const ids = await getScopedBeneficiaryIds(req.user);
    if (!current) return res.status(404).json({ message: 'Vaccination record not found' });
    if (req.user.role !== 'supervisor' && !ids.includes(current.beneficiary_id)) return res.status(403).json({ message: 'This record is outside your access.' });
    const vaccination = await Vaccination.findByIdAndDelete(req.params.id);

    if (!vaccination) {
      return res.status(404).json({ message: 'Vaccination record not found' });
    }

    res.json({ message: 'Vaccination record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get vaccinations by beneficiary
exports.getVaccinationsByBeneficiary = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    if (ids && !ids.includes(req.params.beneficiaryId)) return res.status(403).json({ message: 'You cannot access records for this beneficiary.' });
    const vaccinations = await Vaccination.find({ beneficiary_id: req.params.beneficiaryId });
    res.json(vaccinations);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get every outstanding vaccination, including upcoming due dates, for the dashboard.
exports.getPendingVaccinations = async (req, res) => {
  try {
    const ids = await getScopedBeneficiaryIds(req.user);
    const pendingVaccinations = await Vaccination.find({
      ...(ids ? { beneficiary_id: { $in: ids } } : {}),
      completed: { $ne: true },
      next_due_date: { $exists: true, $ne: null }
    }).sort({ next_due_date: 1 });
    res.json(pendingVaccinations);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get due vaccinations
exports.getDueVaccinations = async (req, res) => {
  try {
    const today = new Date(require('../services/recordValidation').today());
    const ids = await getScopedBeneficiaryIds(req.user);
    const dueVaccinations = await Vaccination.find({
      ...(ids ? { beneficiary_id: { $in: ids } } : {}),
      next_due_date: { $lte: today },
      completed: { $ne: true }
    });
    res.json(dueVaccinations);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
