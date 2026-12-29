const { getScopedBeneficiaryIds } = require('../middleware/auth');
const Beneficiary = require('../models/Beneficiary');
const Centre = require('../models/AnganwadiCentre');
const Vaccination = require('../models/Vaccination');
const Attendance = require('../models/Attendance');
const AIService = require('./aiService');

async function dashboard(user) {
  const ids = await getScopedBeneficiaryIds(user);
  const scope = ids ? { beneficiary_id: { $in: ids } } : {};
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  const start = new Date(today);
  const [profiles, summary, doses, present, centres] = await Promise.all([
    Beneficiary.find(scope).select('beneficiary_id name dob gender beneficiary_type anganwadi_id').lean(),
    AIService.getRiskSummary(ids),
    Vaccination.find({ ...scope, completed: { $ne: true }, next_due_date: { $ne: null } }).sort({ next_due_date: 1 }).lean(),
    Attendance.distinct('beneficiary_id', { ...scope, status: 'present', date: { $gte: start, $lt: new Date(+start + 86400000) } }),
    user.role === 'supervisor' ? Centre.find().select('centre_id name').lean() : [],
  ]);
  const byId = new Map(profiles.map(p => [p.beneficiary_id, p]));
  const schedule = doses.filter(d => byId.has(d.beneficiary_id)).map(d => ({
    id: d._id, beneficiaryId: d.beneficiary_id, name: byId.get(d.beneficiary_id).name,
    vaccine: d.vaccine, due: d.next_due_date.toISOString().slice(0, 10),
  }));
  const alerts = summary.riskCounts.high + summary.riskCounts.critical;
  return {
    today, totalBeneficiaries: profiles.length, todayAttendance: present.filter(id => byId.has(id)).length,
    vaccinationDue: schedule.filter(d => d.due <= today).length, healthAlerts: alerts,
    overdue: schedule.filter(d => d.due < today).length,
    upcoming: schedule.filter(d => d.due > today).length,
    schedule, totalCentres: centres.length,
    centres: centres.map(c => {
      const members = profiles.filter(p => p.anganwadi_id === c.centre_id);
      return { id: c.centre_id, name: c.name, registered: members.length,
        present: members.filter(p => present.includes(p.beneficiary_id)).length };
    }),
    ...(user.role === 'parent' ? { child: profiles[0] || null, assessment: summary.assessments?.[0] || null } : {}),
  };
}
module.exports = dashboard;
