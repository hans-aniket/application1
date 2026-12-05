const mongoose = require('mongoose');

const chunkSchema = new mongoose.Schema({
  chunkIndex: { type: Number, required: true },
  heading: { type: String, default: '' },
  content: { type: String, required: true },
});

const policyDocSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, trim: true },
    rawText: { type: String, required: true },
    chunks: [chunkSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.models.PolicyDoc || mongoose.model('PolicyDoc', policyDocSchema);
