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
    enum: ['worker', 'supervisor', 'parent'],
    required: true
  },
  workerId: { type: String, trim: true, sparse: true, unique: true },
  centreId: { type: String, trim: true },
  beneficiaryId: { type: String, trim: true, sparse: true, unique: true },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('User', userSchema);
