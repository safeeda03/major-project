const mongoose = require('mongoose');
const { Schema } = mongoose;

const common = {
  centreId: { type: String, required: true },
  worker: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
};
// Capture the audience at send time. Later category changes must not expose old messages.
const notice = new Schema({
  ...common, recipients: [String], readBy: [String], message: String,
});
notice.index({ centreId: 1, recipients: 1, createdAt: -1 });
const visit = new Schema({
  ...common, recipient: String, date: String, nextVisit: String, notes: String,
  weight: Number, height: Number, hemoglobin: Number, systolic: Number, diastolic: Number,
});
visit.index({ centreId: 1, recipient: 1, date: -1, createdAt: -1 });
exports.Notice = mongoose.model('BeneficiaryNotice', notice);
exports.Visit = mongoose.model('BeneficiaryVisit', visit);
