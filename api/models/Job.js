const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    location: { type: String, default: 'Remote', trim: true },
    status: {
      type: String,
      enum: ['Open', 'Paused', 'Closed'],
      default: 'Open',
    },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Job || mongoose.model('Job', jobSchema);
