const mongoose = require('mongoose');

const nutritionRecordSchema = new mongoose.Schema({
  beneficiary_id: {
    type: String,
    required: true
  },
  nutrition_status: {
    type: String,
    enum: ['normal', 'underweight', 'overweight', 'stunted', 'thin', 'obese', 'at_risk', 'wasted', 'unassessed'],
    required: true
  },
  source_health_id: { type: mongoose.Schema.Types.ObjectId, ref: 'HealthRecord' },
  assessment_date: Date,
  assessment_label: String,
  guidance: [String],
  meals: {
    type: String
  },
  recommendations: {
    type: String
  },
  date: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Snapshot the most recent measurement available on the meal date, including imported records.
nutritionRecordSchema.pre('validate', async function () {
  if (!this.isNew && !this.isModified('beneficiary_id') && !this.isModified('date') && !this.isModified('nutrition_status')) return;
  const Health = require('./HealthRecord');
  const Beneficiary = require('./Beneficiary');
  const AI = require('../services/aiService');
  const end = new Date(this.date);
  end.setUTCHours(23,59,59,999);
  const key = { beneficiary_id: this.beneficiary_id };
  const [record, child] = await Promise.all([
    Health.findOne({ ...key, date: { $lte: end } }).sort({date:-1, createdAt:-1}).lean(),
    Beneficiary.findOne(key).lean(),
  ]);
  const result = record && child ? await AI.classifyGrowth({
    ...record, dob: child.dob, gender: child.gender, beneficiary_type: child.beneficiary_type,
  }) : null;
  this.source_health_id = record?._id;
  this.assessment_date = record?.date;
  this.nutrition_status = result?.health_status || 'unassessed';
  this.assessment_label = result?.who_classification || 'No measurement recorded';
  this.guidance = result?.recommendations || ['Arrange a growth measurement with a health worker.'];
});

nutritionRecordSchema.index({ beneficiary_id: 1, date: -1 });

module.exports = mongoose.model('NutritionRecord', nutritionRecordSchema);