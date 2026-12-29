const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const User = require('./models/User');
const Beneficiary = require('./models/Beneficiary');
const AnganwadiCentre = require('./models/AnganwadiCentre');

const normalizePhone = (value) => String(value || '').replace(/[\s()-]/g, '');

// Early demo databases predate the centre's worker fields. Only repair the
// known seed pair on explicit request, and never overwrite an assignment.
async function repairDemoWorker() {
  const worker = await User.findOne({
    user_id: 'USR001', role: 'worker', name: 'Rajesh Kumar', phone: '9876543210',
  });
  const centre = await AnganwadiCentre.findOne({
    centre_id: 'ANG001', name: 'Anganwadi Centre A', latitude: 28.6139, longitude: 77.209,
  });
  if (!worker || !centre) throw new Error('Demo worker or centre does not match seed data.');
  const assignment = { worker_id: 'AWW001', worker_name: worker.name, worker_phone: worker.phone };
  if (Object.entries(assignment).some(([key, value]) => centre[key] && centre[key] !== value) ||
      (worker.centreId && worker.centreId !== centre.centre_id) ||
      (worker.workerId && worker.workerId !== assignment.worker_id) ||
      await User.exists({ _id: { $ne: worker._id }, $or: [{ workerId: assignment.worker_id }, { role: 'worker', centreId: centre.centre_id }] }) ||
      await AnganwadiCentre.exists({ _id: { $ne: centre._id }, $or: [{ worker_id: assignment.worker_id }, { worker_phone: worker.phone }] })) {
    throw new Error('Conflicting assignment. No demo records changed.');
  }
  Object.assign(centre, assignment);
  await centre.save();
  worker.centreId = centre.centre_id;
  worker.workerId = centre.worker_id;
  await worker.save();
  console.log('Verified demo worker USR001 at ANG001.');
}

async function migrateAuthLinks() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/poshanai');
  if (process.argv.includes('--repair-demo-worker')) return repairDemoWorker();
  let linkedWorkers = 0;
  let linkedParents = 0;

  const workers = await User.find({ role: 'worker' });
  for (const worker of workers) {
    if (worker.centreId && worker.workerId) continue;
    const centre = await AnganwadiCentre.findOne({ worker_phone: normalizePhone(worker.phone) });
    if (!centre) continue;
    if (!centre.worker_id) {
      const suffix = String(centre.centre_id || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
      centre.worker_id = `AWW-${suffix}`;
      await centre.save();
    }
    worker.centreId = worker.centreId || centre.centre_id;
    worker.workerId = worker.workerId || centre.worker_id;
    await worker.save();
    linkedWorkers += 1;
  }

  const parents = await User.find({ role: 'parent', $or: [{ beneficiaryId: { $exists: false } }, { beneficiaryId: '' }] });
  for (const parent of parents) {
    const children = await Beneficiary.find({ parent_id: parent.user_id, beneficiary_type: 'child' }).limit(2);
    if (children.length !== 1) continue;
    parent.beneficiaryId = children[0].beneficiary_id;
    await parent.save();
    linkedParents += 1;
  }

  console.log(`Authentication links migrated: ${linkedWorkers} worker(s), ${linkedParents} parent(s).`);
  console.log('Supervisor accounts require no centre or beneficiary links.');
}

migrateAuthLinks().catch((error) => {
  console.error('Could not migrate authentication links:', error.message);
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
});
