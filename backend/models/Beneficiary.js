const mongoose = require('mongoose');

const beneficiarySchema = new mongoose.Schema({
  beneficiary_id: {
    type: String,
    required: true,
    unique: true,
    default: () => `BEN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  },
  name: {
    type: String,
    required: true
  },
  dob: {
    type: Date,
    required: true
  },
  gender: {
    type: String,
    enum: ['male', 'female'],
    required: true
  },
  beneficiary_type: {
    type: String,
    enum: ['child', 'pregnant_woman', 'lactating_mother', 'elderly_person'],
    default: 'child'
  },
  contact_phone: String,
  notes: String,
  profile_photo: String,
  parent_id: {
    type: String,
    required: true
  },
  anganwadi_id: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

beneficiarySchema.index({ anganwadi_id: 1, beneficiary_type: 1 });
beneficiarySchema.index({ parent_id: 1 });

module.exports = mongoose.model('Beneficiary', beneficiarySchema);
