const HealthRecord = require('../models/HealthRecord');
const NutritionRecord = require('../models/NutritionRecord');
const Vaccination = require('../models/Vaccination');
const Beneficiary = require('../models/Beneficiary');
const Attendance = require('../models/Attendance');
const MaternalHealthRecord = require('../models/MaternalHealthRecord');
const AnganwadiCentre = require('../models/AnganwadiCentre');
const { getScopedBeneficiaryIds } = require('../middleware/auth');

const latestRecordsByBeneficiary = (records) => {
  const latest = new Map();
  records.forEach((record) => {
    const existing = latest.get(record.beneficiary_id);
    if (!existing || new Date(record.date) > new Date(existing.date)
      || (new Date(record.date).getTime() === new Date(existing.date).getTime()
        && new Date(record.createdAt) > new Date(existing.createdAt))) {
      latest.set(record.beneficiary_id, record);
    }
  });
  return [...latest.values()];
};

// Generate report
exports.generateReport = async (req, res) => {
  try {
    const { reportType, startDate, endDate, beneficiaryCategory, centreId } = req.body;
    const normalizedCentreId = String(req.user.role === 'worker' ? req.user.centreId : (centreId || '')).trim();
    if (req.user.role === 'worker' && !normalizedCentreId) return res.status(403).json({ message: 'Your account is not assigned to a centre.' });

    let centre = null;
    if (normalizedCentreId) {
      centre = await AnganwadiCentre.findOne({ centre_id: normalizedCentreId });
      if (!centre) return res.status(400).json({ message: 'Invalid Centre ID' });
    }

    let data = [];
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.date = {};
      if (startDate) dateFilter.date.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) dateFilter.date.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    const beneficiaryFilter = normalizedCentreId ? { anganwadi_id: normalizedCentreId } : {};
    const centreBeneficiaryIds = normalizedCentreId
      ? (await Beneficiary.find(beneficiaryFilter).select('beneficiary_id')).map((beneficiary) => beneficiary.beneficiary_id)
      : null;
    const recordFilter = normalizedCentreId
      ? { ...dateFilter, beneficiary_id: { $in: centreBeneficiaryIds } }
      : dateFilter;

    switch (reportType) {
      case 'beneficiary':
        data = await Beneficiary.find({
          ...beneficiaryFilter,
          ...(beneficiaryCategory ? { beneficiary_type: beneficiaryCategory } : {})
        });
        break;
      case 'health':
        data = await HealthRecord.find(recordFilter);
        break;
      case 'nutrition':
        data = await NutritionRecord.find(recordFilter);
        break;
      case 'vaccination':
        data = await Vaccination.find(recordFilter);
        break;
      case 'attendance':
        data = await Attendance.find(recordFilter);
        break;
      case 'centre': {
        const centreReportBeneficiaryFilter = { ...beneficiaryFilter };
        if (startDate || endDate) {
          centreReportBeneficiaryFilter.createdAt = {};
          if (startDate) centreReportBeneficiaryFilter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
          if (endDate) centreReportBeneficiaryFilter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
        }
        const beneficiaries = await Beneficiary.find(centreReportBeneficiaryFilter);
        const centres = beneficiaries.reduce((summary, beneficiary) => {
          const centreId = beneficiary.anganwadi_id || 'Not assigned';
          summary.set(centreId, (summary.get(centreId) || 0) + 1);
          return summary;
        }, new Map());
        data = [...centres.entries()].map(([centre_id, beneficiaryCount]) => ({ centre_id, beneficiaryCount }));
        break;
      }
      default:
        return res.status(400).json({ message: 'Invalid report type' });
    }

    res.json({
      reportType,
      data,
      count: data.length,
      centreId: normalizedCentreId || undefined,
      centreName: centre?.name,
      generatedAt: new Date()
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Summarise the latest child-care records for every Anganwadi centre.
exports.getCentreStatistics = async (req, res) => {
  try {
    if (req.user.role !== 'supervisor') return res.status(403).json({ message: 'Only supervisors can view centre statistics.' });
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const [centres, beneficiaries, healthRecords, nutritionRecords, vaccinations, attendance, maternalRecords] = await Promise.all([
      AnganwadiCentre.find(),
      Beneficiary.find(),
      HealthRecord.find(),
      NutritionRecord.find(),
      Vaccination.find({ completed: { $ne: true } }),
      Attendance.find({ date: { $gte: thirtyDaysAgo } }),
      MaternalHealthRecord.find()
    ]);

    const centreNames = new Map(centres.map((centre) => [centre.centre_id, centre.name]));
    const beneficiariesByCentre = beneficiaries.reduce((groups, beneficiary) => {
      const centreId = beneficiary.anganwadi_id || 'Not assigned';
      if (!groups.has(centreId)) groups.set(centreId, []);
      groups.get(centreId).push(beneficiary);
      return groups;
    }, new Map());
    centres.forEach((centre) => {
      if (!beneficiariesByCentre.has(centre.centre_id)) beneficiariesByCentre.set(centre.centre_id, []);
    });

    const latestHealth = new Map(latestRecordsByBeneficiary(healthRecords).map((record) => [record.beneficiary_id, record]));
    const latestNutrition = new Map(latestRecordsByBeneficiary(nutritionRecords).map((record) => [record.beneficiary_id, record]));
    const latestMaternal = new Map(latestRecordsByBeneficiary(maternalRecords).map((record) => [record.beneficiary_id, record]));
    const attendanceByBeneficiary = attendance.reduce((groups, record) => {
      const current = groups.get(record.beneficiary_id) || { total: 0, units: 0 };
      current.total += 1;
      current.units += record.status === 'present' ? 1 : record.status === 'half-day' ? 0.5 : 0;
      groups.set(record.beneficiary_id, current);
      return groups;
    }, new Map());

    // Statistics represent registered centres only. Orphan beneficiary centre IDs
    // should not be presented as additional Anganwadi centres.
    const statistics = [...beneficiariesByCentre.entries()]
      .filter(([centre_id]) => centreNames.has(centre_id))
      .map(([centre_id, centreBeneficiaries]) => {
      const beneficiaryIds = new Set(centreBeneficiaries.map((beneficiary) => beneficiary.beneficiary_id));
      const healthRisk = centreBeneficiaries.filter((beneficiary) => {
        const record = latestHealth.get(beneficiary.beneficiary_id);
        return record && record.health_status !== 'normal';
      }).length;
      const nutritionRisk = centreBeneficiaries.filter((beneficiary) => {
        const record = latestNutrition.get(beneficiary.beneficiary_id);
        return record && ['underweight', 'stunted', 'wasted', 'thin'].includes(record.nutrition_status);
      }).length;
      const maternalRisk = centreBeneficiaries.filter((beneficiary) => {
        const record = latestMaternal.get(beneficiary.beneficiary_id);
        return record && record.risk_level === 'high';
      }).length;
      const attendanceSummary = centreBeneficiaries.reduce((summary, beneficiary) => {
        const record = attendanceByBeneficiary.get(beneficiary.beneficiary_id);
        if (record) { summary.total += record.total; summary.units += record.units; }
        return summary;
      }, { total: 0, units: 0 });
      return {
        centre_id,
        centreName: centreNames.get(centre_id) || centre_id,
        beneficiaries: centreBeneficiaries.length,
        healthRisk,
        nutritionRisk,
        maternalRisk,
        pendingVaccinations: vaccinations.filter((record) => beneficiaryIds.has(record.beneficiary_id)).length,
        attendanceRate: attendanceSummary.total ? Math.round((attendanceSummary.units / attendanceSummary.total) * 100) : null
      };
      }).sort((a, b) => a.centreName.localeCompare(b.centreName));

    res.json(statistics);
  } catch (error) {
    res.status(500).json({ message: 'Could not calculate centre statistics', error: error.message });
  }
};

// Get alerts
exports.getAlerts = async (req, res) => {
  try {
    const alerts = [];
    const allowedIds = await getScopedBeneficiaryIds(req.user);
    const scope = allowedIds ? { beneficiary_id: { $in: allowedIds } } : {};

    // Use only each child's latest health measurement, not historic records.
    const latestHealthRecords = latestRecordsByBeneficiary(await HealthRecord.find(scope));
    const healthRisks = latestHealthRecords.filter((record) => record.health_status !== 'normal');
    if (healthRisks.length > 0) {
      alerts.push({
        type: 'health',
        severity: 'high',
        message: `${healthRisks.length} children showing growth/health risks`,
        count: healthRisks.length
      });
    }

    // Vaccination due alerts
    const today = new Date();
    const dueVaccinations = await Vaccination.find({
      ...scope,
      next_due_date: { $lte: today },
      completed: { $ne: true }
    });
    if (dueVaccinations.length > 0) {
      alerts.push({
        type: 'vaccination',
        severity: 'medium',
        message: `${dueVaccinations.length} vaccinations due`,
        count: dueVaccinations.length
      });
    }

    // Use only each child's latest nutrition assessment.
    const latestNutritionRecords = latestRecordsByBeneficiary(await NutritionRecord.find(scope));
    const nutritionRisks = latestNutritionRecords.filter((record) => (
      ['underweight', 'stunted', 'wasted', 'thin'].includes(record.nutrition_status)
    ));
    if (nutritionRisks.length > 0) {
      alerts.push({
        type: 'nutrition',
        severity: 'high',
        message: `${nutritionRisks.length} children at nutrition risk`,
        count: nutritionRisks.length
      });
    }

    // Maternal high-risk alerts
    const latestMaternalRecords = latestRecordsByBeneficiary(await MaternalHealthRecord.find(scope));
    const maternalRisks = latestMaternalRecords.filter((record) => record.risk_level === 'high');
    if (maternalRisks.length > 0) {
      alerts.push({
        type: 'maternal',
        severity: 'high',
        message: `${maternalRisks.length} high-risk maternal checkup${maternalRisks.length === 1 ? '' : 's'} requiring ANM/doctor review`,
        count: maternalRisks.length
      });
    }

    // Calculate the actual attendance rate from records entered in the last 30 days.
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentAttendance = await Attendance.find({ ...scope, date: { $gte: thirtyDaysAgo } });
    if (recentAttendance.length > 0) {
      const attendanceUnits = recentAttendance.reduce((total, record) => (
        total + (record.status === 'present' ? 1 : record.status === 'half-day' ? 0.5 : 0)
      ), 0);
      const attendanceRate = Math.round((attendanceUnits / recentAttendance.length) * 100);
      if (attendanceRate < 80) {
        alerts.push({
          type: 'attendance',
          severity: 'medium',
          message: `Attendance is ${attendanceRate}% in the last 30 days`,
          count: recentAttendance.length
        });
      }
    }

    res.json(alerts);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Return the beneficiaries behind one alert so workers can act on it.
exports.getAlertDetails = async (req, res) => {
  try {
    const { type } = req.params;
    const allowedIds = await getScopedBeneficiaryIds(req.user);
    const scope = allowedIds ? { beneficiary_id: { $in: allowedIds } } : {};
    let title;
    let records;

    if (type === 'health') {
      const latestRecords = latestRecordsByBeneficiary(await HealthRecord.find(scope));
      records = latestRecords
        .filter((record) => record.health_status !== 'normal')
        .map((record) => ({ beneficiary_id: record.beneficiary_id, status: record.health_status, date: record.date }));
      title = 'Growth and Health Risk';
    } else if (type === 'nutrition') {
      const latestRecords = latestRecordsByBeneficiary(await NutritionRecord.find(scope));
      records = latestRecords
        .filter((record) => ['underweight', 'stunted', 'wasted', 'thin'].includes(record.nutrition_status))
        .map((record) => ({ beneficiary_id: record.beneficiary_id, status: record.nutrition_status, date: record.date }));
      title = 'Nutrition Risk';
    } else if (type === 'vaccination') {
      const today = new Date();
      const vaccinations = await Vaccination.find({
        ...scope,
        next_due_date: { $lte: today },
        completed: { $ne: true }
      });
      records = vaccinations.map((record) => ({
        beneficiary_id: record.beneficiary_id,
        status: `${record.vaccine} due`,
        date: record.next_due_date
      }));
      title = 'Vaccinations Due';
    } else if (type === 'attendance') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const attendance = await Attendance.find({ ...scope, date: { $gte: thirtyDaysAgo } });
      const byBeneficiary = attendance.reduce((summary, record) => {
        const current = summary.get(record.beneficiary_id) || { total: 0, units: 0, latestDate: record.date };
        current.total += 1;
        current.units += record.status === 'present' ? 1 : record.status === 'half-day' ? 0.5 : 0;
        if (new Date(record.date) > new Date(current.latestDate)) current.latestDate = record.date;
        summary.set(record.beneficiary_id, current);
        return summary;
      }, new Map());
      records = [...byBeneficiary.entries()]
        .map(([beneficiary_id, summary]) => ({
          beneficiary_id,
          status: `Attendance ${Math.round((summary.units / summary.total) * 100)}%`,
          date: summary.latestDate,
          rate: (summary.units / summary.total) * 100
        }))
        .filter((record) => record.rate < 80);
      title = 'Low Attendance';
    } else if (type === 'maternal') {
      const latestRecords = latestRecordsByBeneficiary(await MaternalHealthRecord.find(scope));
      records = latestRecords
        .filter((record) => record.risk_level === 'high')
        .map((record) => ({
          beneficiary_id: record.beneficiary_id,
          status: (record.risk_factors || []).join('; ') || 'High-risk maternal checkup',
          date: record.date
        }));
      title = 'High-Risk Maternal Health';
    } else {
      return res.status(400).json({ message: 'Invalid alert type' });
    }

    const beneficiaryIds = records.map((record) => record.beneficiary_id);
    const beneficiaries = await Beneficiary.find({ beneficiary_id: { $in: beneficiaryIds } });
    const beneficiaryById = new Map(beneficiaries.map((beneficiary) => [beneficiary.beneficiary_id, beneficiary]));
    const details = records.map((record) => ({
      ...record,
      beneficiary: beneficiaryById.get(record.beneficiary_id) || null
    }));

    res.json({ type, title, records: details });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
