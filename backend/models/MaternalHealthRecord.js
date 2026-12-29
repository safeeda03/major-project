const mongoose = require('mongoose');

const maternalHealthRecordSchema = new mongoose.Schema({
  beneficiary_id: {
    type: String,
    required: true,
    index: true,
  },
  stage: {
    type: String,
    enum: ['pregnant', 'lactating'],
    required: true,
  },
  anc_visit_number: {
    type: Number,
    min: 1,
    max: 12,
  },
  lmp_date: { type: Date },
  edd_date: { type: Date },
  gestational_weeks: {
    type: Number,
    min: 0,
    max: 45,
  },
  weight: {
    type: Number,
    min: 20,
    max: 200,
  },
  blood_pressure_systolic: {
    type: Number,
    min: 50,
    max: 260,
  },
  blood_pressure_diastolic: {
    type: Number,
    min: 30,
    max: 160,
  },
  hemoglobin: {
    type: Number,
    min: 2,
    max: 22,
  },
  ifa_tablets_given: {
    type: Number,
    min: 0,
    default: 0,
  },
  tt_dose: {
    type: String,
    enum: ['', 'TT1', 'TT2', 'TT Booster', 'Completed'],
    default: '',
  },
  supplements: { type: String, trim: true },
  complications: { type: String, trim: true },
  next_anc_date: { type: Date },
  risk_level: {
    type: String,
    enum: ['low', 'moderate', 'high'],
    default: 'low',
  },
  risk_factors: [{ type: String }],
  recommendations: { type: String, trim: true },
  notes: { type: String, trim: true },
  date: {
    type: Date,
    required: true,
    default: Date.now,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

maternalHealthRecordSchema.index({ beneficiary_id: 1, date: -1 });
maternalHealthRecordSchema.index({ risk_level: 1, date: -1 });

module.exports = mongoose.model('MaternalHealthRecord', maternalHealthRecordSchema);
