require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { connectDB } = require('../server/db');
const { seedIfEmpty } = require('../server/seed');
const Job = require('../server/models/Job');
const Candidate = require('../server/models/Candidate');
const PolicyDoc = require('../server/models/PolicyDoc');
const { parseAndCleanCSV, SAMPLE_MESSY_CSV } = require('../server/utils/csvCleaner');
const { chunkDocument } = require('../server/utils/rag');
const { runAgentChat, executeApprovedAction } = require('../server/utils/agent');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Ensure DB connection & seed data on API requests
let seeded = false;
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectDB();
    if (!seeded) {
      await seedIfEmpty();
      seeded = true;
    }
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, groqConfigured: Boolean(process.env.GROQ_API_KEY) });
});

// --- JOBS ---
app.get('/api/jobs', async (req, res) => {
  const jobs = await Job.find().sort({ createdAt: -1 }).lean();
  res.json(jobs);
});

app.post('/api/jobs', async (req, res) => {
  try {
    const job = await Job.create(req.body);
    res.status(201).json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/jobs/:id', async (req, res) => {
  try {
    const job = await Job.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/jobs/:id', async (req, res) => {
  const job = await Job.findByIdAndDelete(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ deleted: true });
});

// --- CANDIDATES ---
app.get('/api/candidates', async (req, res) => {
  const filter = {};
  if (req.query.stage) filter.stage = req.query.stage;
  if (req.query.jobTitle) filter.jobTitle = req.query.jobTitle;
  const candidates = await Candidate.find(filter).sort({ updatedAt: -1 }).lean();
  res.json(candidates);
});

app.post('/api/candidates', async (req, res) => {
  try {
    const candidate = await Candidate.create(req.body);
    res.status(201).json(candidate);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/candidates/:id', async (req, res) => {
  try {
    const candidate = await Candidate.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
    res.json(candidate);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/candidates/:id', async (req, res) => {
  const candidate = await Candidate.findByIdAndDelete(req.params.id);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
  res.json({ deleted: true });
});

// --- MESSY CSV ---
app.get('/api/candidates/sample-csv', (req, res) => {
  res.json({ csvText: SAMPLE_MESSY_CSV });
});

app.post('/api/candidates/import-csv', upload.single('file'), async (req, res) => {
  try {
    const csvText = req.file ? req.file.buffer.toString('utf-8') : req.body.csvText;
    if (!csvText || !csvText.trim()) {
      return res.status(400).json({ error: 'No CSV content provided' });
    }

    const { cleaned, skipped, report } = parseAndCleanCSV(csvText);
    const saved = [];
    for (const item of cleaned) {
      const doc = await Candidate.findOneAndUpdate(
        { email: item.email },
        { $set: item },
        { upsert: true, new: true, runValidators: true }
      );
      saved.push(doc);
    }

    res.json({ report, skipped, imported: saved });
  } catch (err) {
    res.status(400).json({ error: `CSV parse error: ${err.message}` });
  }
});

// --- POLICY DOCS (RAG) ---
app.get('/api/policies', async (req, res) => {
  const docs = await PolicyDoc.find({}, { rawText: 0 }).sort({ createdAt: -1 }).lean();
  res.json(docs);
});

app.post('/api/policies', upload.single('file'), async (req, res) => {
  try {
    const filename = req.file ? req.file.originalname : req.body.filename || 'Uploaded_Policy.md';
    const rawText = req.file ? req.file.buffer.toString('utf-8') : req.body.text;
    if (!rawText || !rawText.trim()) {
      return res.status(400).json({ error: 'Document text is empty' });
    }
    const chunks = chunkDocument(rawText);
    const doc = await PolicyDoc.create({ filename, rawText, chunks });
    res.status(201).json({ _id: doc._id, filename: doc.filename, chunks: doc.chunks, createdAt: doc.createdAt });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/policies/:id', async (req, res) => {
  const doc = await PolicyDoc.findByIdAndDelete(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Policy document not found' });
  res.json({ deleted: true });
});

// --- AI AGENT CHAT & SAFE ACTIONS ---
app.post('/api/chat', async (req, res) => {
  try {
    const messages = Array.isArray(req.body.messages) ? req.body.messages : [];
    const result = await runAgentChat(messages);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/chat/approve', async (req, res) => {
  try {
    const updated = await executeApprovedAction(req.body.action);
    res.json({ approved: true, candidate: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = app;
