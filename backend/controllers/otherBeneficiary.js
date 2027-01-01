const User = require('../models/User');
const Centre = require('../models/AnganwadiCentre');
const { Notice, Visit } = require('../models/BeneficiaryCare');
const extras = ['gender', 'locality', 'emergencyName', 'emergencyPhone', 'conditions', 'allergies',
  'medicines', 'supportNeeds', 'expectedDelivery', 'deliveryDate'];
const fields = 'user_id name phone email centreId category address dateOfBirth approvalStatus createdAt profileComplete -_id ' + extras.join(' ');
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function handle(action) {
  return async (req, res) => {
    try {
      if (!req.user.centreId) return res.status(403).json({ message: 'No centre assigned.' });
      await action(req, res);
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ message: 'Phone number already registered.' });
      res.status(500).json({ message: 'Could not process this request. Please try again.' });
    }
  };
}

exports.list = handle(async ({ user }, res) => {
  const rows = await User.find({ role: 'other_beneficiary', centreId: user.centreId })
    .select(fields + ' followUp').sort({ approvalStatus: -1, 'followUp.requestedAt': -1, createdAt: -1 }).lean();
  res.json(rows);
});

exports.approve = handle(async ({ user, params }, res) => {
  const approved = await User.findOneAndUpdate({
    user_id: params.id, role: 'other_beneficiary', centreId: user.centreId, approvalStatus: 'pending',
  }, { $set: { approvalStatus: 'approved', approvedBy: user.user_id, approvedAt: new Date() } },
  { new: true }).select(fields);
  if (!approved) return res.status(404).json({ message: 'No pending application at your centre. Refresh the list.' });
  res.json(approved);
});

exports.read = handle(async ({ user }, res) => {
  res.json(await User.findById(user._id).select(fields));
});

exports.save = handle(async ({ user, body }, res) => {
  const { name, category, phone, address = '', dateOfBirth = '' } = body;
  const normalized = typeof phone === 'string' ? phone.replace(/[\s()-]/g, '') : '';
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
      !/^\+?[0-9]{7,15}$/.test(normalized) || typeof address !== 'string' || address.length > 300 ||
      !User.schema.path('category').enumValues.includes(category)) {
    return res.status(400).json({ message: 'Check your name, phone, address and category.' });
  }
  if (!address.trim() || !validDay(dateOfBirth) || dateOfBirth > today()) {
    return res.status(400).json({ message: 'Enter your address and a valid birth date through today (YYYY-MM-DD).' });
  }
  const details = {};
  for (const key of extras) {
    const value = body[key] ?? '';
    if (typeof value !== 'string' || value.length > 500) return res.status(400).json({ message: 'Limit each additional detail to 500 characters.' });
    details[key] = value.trim();
  }
  if (category !== 'Pregnant woman') details.expectedDelivery = '';
  if (category !== 'Lactating mother') details.deliveryDate = '';
  if ((details.emergencyPhone && !/^\+?[0-9]{7,15}$/.test(details.emergencyPhone.replace(/[\s()-]/g, ''))) ||
      (details.expectedDelivery && (!validDay(details.expectedDelivery) || details.expectedDelivery <= dateOfBirth)) ||
      (details.deliveryDate && (!validDay(details.deliveryDate) || details.deliveryDate <= dateOfBirth || details.deliveryDate > today()))) {
    return res.status(400).json({ message: 'Check the emergency phone number and delivery date.' });
  }
  const saved = await User.findOneAndUpdate({ _id: user._id, role: 'other_beneficiary', approvalStatus: 'approved' },
    { $set: { ...details, name: name.trim(), phone: normalized, category, address: address.trim(), dateOfBirth, profileComplete: true } },
    { new: true, runValidators: true }).select(fields);
  if (!saved) return res.status(403).json({ message: 'Approval required.' });
  res.json(saved);
});

const approved = user => ({ role: 'other_beneficiary', centreId: user.centreId, approvalStatus: 'approved' });
const visits = (centreId, recipient) => Visit.find({ centreId, recipient }).select('-recipient -centreId -__v')
  .sort({ date: -1, createdAt: -1 }).lean();

exports.notify = handle(async ({ user, body }, res) => {
  const { recipient, category, message } = body;
  if (typeof message !== 'string' || !message.trim() || message.length > 1000 ||
      (!!recipient === !!category) || (recipient && typeof recipient !== 'string') ||
      (category && !User.schema.path('category').enumValues.includes(category))) {
    return res.status(400).json({ message: 'Choose one person or category and enter a message up to 1000 characters.' });
  }
  const recipients = await User.distinct('user_id', { ...approved(user), ...(recipient ? { user_id: recipient } : { category }) });
  if (!recipients.length) return res.status(404).json({ message: 'No approved recipients at this centre.' });
  await Notice.create({ centreId: user.centreId, worker: user.name, recipients, message: message.trim() });
  res.status(201).json({ count: recipients.length });
});

exports.dashboard = handle(async ({ user }, res) => {
  const [messages, history, centre] = await Promise.all([
    Notice.find({ centreId: user.centreId, recipients: user.user_id }).sort({ createdAt: -1 })
      .select('worker message createdAt readBy').lean(),
    visits(user.centreId, user.user_id),
    Centre.findOne({ centre_id: user.centreId }).select('name address worker_name worker_phone -_id').lean(),
  ]);
  res.json({ centre, followUp: user.followUp, history, messages: messages.map(({ readBy, ...notice }) => ({ ...notice, read: readBy.includes(user.user_id) })) });
});

exports.requestFollowUp = handle(async ({ user, body }, res) => {
  const topic = body?.topic;
  if (!['Checkup', 'Nutrition support', 'Profile assistance', 'Home visit', 'Other support'].includes(topic)) {
    return res.status(400).json({ message: 'Choose a support topic.' });
  }
  const result = await User.findOneAndUpdate({ _id: user._id, ...approved(user),
    $or: [{ 'followUp.requestedAt': null }, { 'followUp.reviewedAt': { $type: 'date' } }],
  }, { $set: { followUp: { topic, requestedAt: new Date() } } }, { new: true }).select('followUp');
  if (!result) return res.status(409).json({ message: 'You already have a pending request. Refresh for its status.' });
  res.json(result.followUp);
});

exports.reviewFollowUp = handle(async ({ user, params, body }, res) => {
  const stamp = body?.requestedAt;
  if (typeof stamp !== 'string' || !Number.isFinite(Date.parse(stamp))) return res.status(400).json({ message: 'Select a request.' });
  const result = await User.findOneAndUpdate({ ...approved(user), user_id: params.id,
    'followUp.requestedAt': new Date(stamp), 'followUp.reviewedAt': null,
  }, { $set: { 'followUp.reviewedAt': new Date() } }, { new: true }).select('followUp');
  if (!result) return res.status(404).json({ message: 'Request unavailable. Refresh the list.' });
  res.json(result.followUp);
});

exports.markRead = handle(async ({ user, params }, res) => {
  const found = /^[a-f\d]{24}$/i.test(params.id) && await Notice.updateOne(
    { _id: params.id, centreId: user.centreId, recipients: user.user_id }, { $addToSet: { readBy: user.user_id } });
  if (!found?.matchedCount) return res.status(404).json({ message: 'Notification unavailable.' });
  res.json({ read: true });
});

exports.history = handle(async ({ user, params, method, body }, res) => {
  const person = await User.findOne({ ...approved(user), user_id: params.id }).select('dateOfBirth');
  if (!person) return res.status(404).json({ message: 'Beneficiary unavailable.' });
  if (method === 'POST') {
    const { date, nextVisit = '', notes = '' } = body;
    if (!validDay(date) || date > today() || date < (person.dateOfBirth || '') ||
        (nextVisit !== '' && (!validDay(nextVisit) || nextVisit <= date)) ||
        typeof notes !== 'string' || notes.length > 1000) {
      return res.status(400).json({ message: 'Check visit dates and keep notes within 1000 characters.' });
    }
    const values = {};
    for (const key of ['weight', 'height', 'hemoglobin', 'systolic', 'diastolic']) {
      const value = body[key];
      if (value == null || value === '') continue;
      if (!['string','number'].includes(typeof value) || !Number.isFinite(+value) || +value <= 0) {
        return res.status(400).json({ message: 'Measurements must be positive numbers.' });
      }
      values[key] = +value;
    }
    if ((!notes.trim() && !Object.keys(values).length) ||
        ((values.systolic || values.diastolic) && !(values.systolic > values.diastolic))) {
      return res.status(400).json({ message: 'Add measurements or notes. For blood pressure, enter both values with systolic higher.' });
    }
    await Visit.create({ ...values, date, nextVisit, notes: notes.trim(), recipient: params.id, worker: user.name, centreId: user.centreId });
  }
  res.json(await visits(user.centreId, params.id));
});
