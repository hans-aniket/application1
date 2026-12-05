const { parse } = require('csv-parse/sync');
const { STAGES } = require('../models/Candidate');

const HEADER_ALIASES = {
  name: ['name', 'full name', 'fullname', 'candidate', 'candidate name', 'applicant', 'applicant name'],
  email: ['email', 'e-mail', 'e mail', 'email address', 'mail', 'contact email', 'email id'],
  phone: ['phone', 'phone number', 'mobile', 'tel', 'contact', 'phone no', 'cell'],
  stage: ['stage', 'status', 'hiring stage', 'pipeline', 'current stage', 'step'],
  jobTitle: ['job', 'role', 'position', 'job title', 'applied for'],
  notes: ['notes', 'note', 'comments', 'comment', 'remarks', 'feedback'],
};

const STAGE_ALIASES = {
  applied: 'Applied',
  new: 'Applied',
  'application received': 'Applied',
  screen: 'Screening',
  screening: 'Screening',
  'phone screen': 'Screening',
  interview: 'Interview',
  interviewing: 'Interview',
  technical: 'Interview',
  onsite: 'Interview',
  offer: 'Offer',
  offered: 'Offer',
  hired: 'Offer',
  reject: 'Rejected',
  rejected: 'Rejected',
  declined: 'Rejected',
};

function mapHeader(rawHeader) {
  const normalized = String(rawHeader || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(normalized)) return canonical;
  }
  return null;
}

function cleanPhone(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^\d+]/g, '');
  if (digits.length < 7) return '';
  return digits;
}

function cleanEmail(raw) {
  if (!raw) return '';
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+/g, '');
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(cleaned) ? cleaned : '';
}

function cleanStage(raw) {
  if (!raw) return 'Applied';
  const key = String(raw).trim().toLowerCase();
  if (STAGE_ALIASES[key]) return STAGE_ALIASES[key];
  const exact = STAGES.find((s) => s.toLowerCase() === key);
  return exact || 'Applied';
}

function toTitleCase(str) {
  return String(str)
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

/**
 * Parses and cleans a deliberately messy CSV string.
 * Returns { cleaned: [...], skipped: [...], report: { ... } }
 */
function parseAndCleanCSV(csvText) {
  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    ltrim: true,
    trim: false,
  });

  const report = {
    totalRows: records.length,
    importedCount: 0,
    skippedCount: 0,
    whitespaceTrimmed: 0,
    emailsFixed: 0,
    phonesFixed: 0,
    stagesNormalized: 0,
    duplicatesRemoved: 0,
    warnings: [],
  };

  const seenEmails = new Set();
  const cleaned = [];
  const skipped = [];

  records.forEach((row, idx) => {
    const mapped = {};
    for (const [rawKey, rawVal] of Object.entries(row)) {
      const canonical = mapHeader(rawKey);
      if (canonical) {
        const val = rawVal == null ? '' : String(rawVal);
        if (val !== val.trim()) report.whitespaceTrimmed++;
        mapped[canonical] = val.trim();
      }
    }

    const rawName = mapped.name || '';
    const name = toTitleCase(rawName);
    const email = cleanEmail(mapped.email);
    const phone = cleanPhone(mapped.phone);
    const stage = cleanStage(mapped.stage);
    const jobTitle = mapped.jobTitle ? toTitleCase(mapped.jobTitle) : 'General';
    const notes = (mapped.notes || '').replace(/\s+/g, ' ').trim();

    if (mapped.email && email && mapped.email !== email) report.emailsFixed++;
    if (mapped.phone && phone && mapped.phone !== phone) report.phonesFixed++;
    if (mapped.stage && mapped.stage !== stage) report.stagesNormalized++;

    if (!name || !email) {
      report.skippedCount++;
      const reason = !name ? 'Missing name' : 'Invalid or missing email';
      skipped.push({ row: idx + 2, raw: row, reason });
      report.warnings.push(`Row ${idx + 2}: skipped (${reason})`);
      return;
    }

    if (seenEmails.has(email)) {
      report.duplicatesRemoved++;
      report.skippedCount++;
      skipped.push({ row: idx + 2, raw: row, reason: `Duplicate email (${email})` });
      report.warnings.push(`Row ${idx + 2}: skipped duplicate email ${email}`);
      return;
    }

    seenEmails.add(email);
    cleaned.push({
      name,
      email,
      phone,
      stage,
      jobTitle,
      notes,
      source: 'CSV Import',
    });
  });

  report.importedCount = cleaned.length;
  return { cleaned, skipped, report };
}

const SAMPLE_MESSY_CSV = `Full Name, e-mail , Phone_No , current_stage , applied_for , comments
  priya   sharma , PRIYA.SHARMA@GMAIL.COM , +91 98765-43210 , phone screen , Full Stack Intern , "Strong React + Node"
rahul verma, rahul.v @outlook.com , (555) 234-5678 , interviewing , AI Engineer Intern , "Built RAG chatbot"
  ananya   iyer , ananya.iyer@yahoo.com , 9876543211 , NEW , Full Stack Intern , "Good portfolio"
PRIYA SHARMA, priya.sharma@gmail.com, 9876543210, applied, Full Stack Intern, "Duplicate row"
, missing.name@test.com, 1234567890, applied, Full Stack Intern, "No name provided"
kabir mehta, kabir.mehta@gmail.com, +1-415-555-0199, offered, Product Designer, "Portfolio approved"
sneha patel, not-an-email, 9988776655, screening, Full Stack Intern, "Bad email format"`;

module.exports = { parseAndCleanCSV, SAMPLE_MESSY_CSV };
