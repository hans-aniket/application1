const mongoose = require('mongoose');

const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Rejected'];

const candidateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, default: '', trim: true },
    stage: {
      type: String,
      enum: STAGES,
      default: 'Applied',
    },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
    jobTitle: { type: String, default: 'General', trim: true },
    notes: { type: String, default: '' },
    source: { type: String, default: 'Manual', trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Candidate || mongoose.model('Candidate', candidateSchema);
module.exports.STAGES = STAGES;
