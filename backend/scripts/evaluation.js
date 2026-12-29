// Dedicated local demonstration. Never read or reset the configured app database.
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const uri = 'mongodb://127.0.0.1:27017/poshanai_evaluation1';
process.env.MONGODB_URI = uri;
process.env.POSHAN_OFFLINE = '1';
process.env.JWT_SECRET = randomUUID();
process.env.POSHAN_DEMO = '1';
const User = require('../models/User');
const Centre = require('../models/AnganwadiCentre');
const Beneficiary = require('../models/Beneficiary');
const Health = require('../models/HealthRecord');
const Maternal = require('../models/MaternalHealthRecord');
const Nutrition = require('../models/NutritionRecord');
const Dose = require('../models/Vaccination');
const Attendance = require('../models/Attendance');
const AI = require('../services/aiService');
const { evaluateMaternalRisk } = require('../controllers/maternalController');
const { today } = require('../services/recordValidation');

async function seed() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  if (await User.exists({ user_id: 'DEMO-W' })) return;
  if ((await mongoose.connection.db.listCollections().toArray()).some(c => c.type === 'collection' && !mongoose.modelNames().some(n => mongoose.model(n).collection.name === c.name))) {
    throw Error('Unexpected collections in demo database. No records reset.');
  }
  for (const model of [User, Centre, Beneficiary, Health, Maternal, Nutrition, Dose, Attendance]) {
    if (await model.exists({})) throw Error('Demo database already contains records. No data reset.');
  }
  const date = offset => new Date(Date.parse(today()) + offset * 86400000);
  const password = await bcrypt.hash('DemoOnly!2027', 10);
  await Centre.create({ centre_id: 'TEST01', name: 'Evaluation Centre', worker_name: 'Demo Worker',
    worker_id: 'DEMO01', worker_phone: '9000000101', latitude: 11.25, longitude: 75.78 });
  const common = { anganwadi_id: 'TEST01', parent_id: 'PENDING' };
  const [child] = await Beneficiary.create([
    { ...common, beneficiary_id: 'BEN001', name: 'Demo Child One', gender: 'female', dob: date(-900), parent_id: 'DEMO-P' },
    { ...common, beneficiary_id: 'BEN002', name: 'Demo Child Two', gender: 'male', dob: date(-500) },
    { ...common, beneficiary_id: 'BEN003', name: 'Demo Mother', gender: 'female', dob: '1997-05-12', beneficiary_type: 'pregnant_woman' },
  ]);
  for (const [offset, height, weight] of [[-35, 89, 12], [-1, 90, 12.3]]) {
    const measurement = { height, weight, date: date(offset) };
    const result = await AI.classifyGrowth({ ...measurement, gender: child.gender, dob: child.dob });
    await Health.create({ ...measurement, beneficiary_id: child.beneficiary_id, bmi: result.bmi,
      age_months: result.age_months, standard_used: result.standard_used, z_scores: result.z_scores,
      health_status: result.health_status, who_classification: result.who_classification,
      growth_flags: result.growth_flags, risk_level: result.riskLevel, risk_score: result.riskScore });
  }
  await Nutrition.create({ beneficiary_id: 'BEN001', nutrition_status: 'normal', meals: 'Demo meal', date: date(-1) });
  await Dose.create([{ beneficiary_id: 'BEN001', vaccine: 'Demo dose A', date: date(-30), next_due_date: date(21) },
    { beneficiary_id: 'BEN002', vaccine: 'Demo dose B', date: date(-40), next_due_date: date(-3) }]);
  await Attendance.create({ beneficiary_id: 'BEN001', status: 'present', date: date(0) });
  const visit = { beneficiary_id: 'BEN003', date: date(-2), stage: 'pregnant', weight: 60,
    blood_pressure_systolic: 120, blood_pressure_diastolic: 80, hemoglobin: 11, next_anc_date: date(14) };
  await Maternal.create({ ...visit, ...evaluateMaternalRisk(visit) });
  await User.create([
    { user_id: 'DEMO-W', role: 'worker', name: 'Demo Worker', email: 'worker@example.test', phone: '9000000101', password, centreId: 'TEST01', workerId: 'DEMO01' },
    { user_id: 'DEMO-P', role: 'parent', name: 'Demo Parent', email: 'parent@example.test', phone: '9000000102', password, beneficiaryId: 'BEN001' },
    { user_id: 'DEMO-S', role: 'supervisor', name: 'Demo Supervisor', email: 'supervisor@example.test', phone: '9000000103', password },
  ]);
}

seed().then(async () => {
  await mongoose.disconnect();
  console.log('Synthetic demo database ready. Existing app records are separate.');
  require('../server');
}).catch(async error => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
