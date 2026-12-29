const mongoose = require('mongoose');

const vaccinationSchema = new mongoose.Schema({
  beneficiary_id: {
    type: String,
    required: true
  },
  vaccine: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    required: true
  },
  next_due_date: {
    type: Date
  },
  completed: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

vaccinationSchema.index({ beneficiary_id: 1, next_due_date: 1 });

module.exports = mongoose.model('Vaccination', vaccinationSchema);
