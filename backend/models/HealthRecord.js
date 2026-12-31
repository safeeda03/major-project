const mongoose = require('mongoose');

const healthRecordSchema = new mongoose.Schema({
  beneficiary_id: {
    type: String,
    required: true,
    index: true
  },
  position: { type: String, enum: ['auto', 'lying', 'standing'], default: 'auto' },
  height: {
    type: Number,
    required: true,
    min: 20,
    max: 250
  },
  weight: {
    type: Number,
    required: true,
    min: 0.5,
    max: 250
  },
  bmi: {
    type: Number
  },
  age_months: {
    type: Number
  },
  standard_used: {
    type: String,
    enum: ['who_lms_0_60m', 'who_2007', 'adult_bmi', 'unavailable'],
    default: 'adult_bmi'
  },
  z_scores: {
    waz: { type: Number, default: null },
    haz: { type: Number, default: null },
    whz: { type: Number, default: null },
    baz: { type: Number, default: null }
  },
  who_classification: {
    type: String,
    default: ''
  },
  growth_flags: [{ type: String }],
  risk_level: {
    type: String,
    enum: ['low', 'moderate', 'high', 'critical', 'unassessed'],
    default: 'low'
  },
  risk_score: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  health_status: {
    type: String,
    enum: ['normal', 'underweight', 'overweight', 'stunted', 'thin', 'obese', 'at_risk', 'wasted', 'unassessed'],
    default: 'normal'
  },
  date: {
    type: Date,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

healthRecordSchema.index({ beneficiary_id: 1, date: -1 });

module.exports = mongoose.model('HealthRecord', healthRecordSchema);