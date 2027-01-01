const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  user_id: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  sessionVersion: { type: Number, default: 0 },
  resetHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
  resetAttempts: { type: Number, select: false },
  resetSent: { type: Date, select: false },
  role: {
    type: String,
    enum: ['worker', 'supervisor', 'parent', 'other_beneficiary'],
    required: true
  },
  workerId: { type: String, trim: true, sparse: true, unique: true },
  centreId: { type: String, trim: true },
  approvalStatus: { type: String, enum: ['pending', 'approved'] },
  approvedBy: String,
  approvedAt: Date,
  category: { type: String, enum: ['Pregnant woman', 'Lactating mother', 'Elderly person', 'Teenager', 'Other'] },
  address: { type: String, maxlength: 300 },
  dateOfBirth: String,
  profileComplete: Boolean,
  followUp: {
    topic: String,
    requestedAt: Date,
    reviewedAt: Date,
  },
  gender: String,
  locality: String,
  emergencyName: String,
  emergencyPhone: String,
  conditions: String,
  allergies: String,
  medicines: String,
  supportNeeds: String,
  expectedDelivery: String,
  deliveryDate: String,
  beneficiaryId: { type: String, trim: true, sparse: true, unique: true },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('User', userSchema);
