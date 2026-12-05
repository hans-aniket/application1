const Job = require('./models/Job');
const Candidate = require('./models/Candidate');
const PolicyDoc = require('./models/PolicyDoc');
const { chunkDocument } = require('./utils/rag');

const SAMPLE_POLICY = `# Defitex Hiring Policy & Interview Guide

## 1. Hiring Stages
Every candidate moves through five standard stages: Applied, Screening, Interview, Offer, and Rejected.
Recruiters must not skip the Screening stage unless the candidate was referred by a current team member.

## 2. Response Time SLA
All applicants must receive an initial response within 5 business days of applying.
Interview feedback must be logged in the system within 48 hours of the interview.

## 3. Internship Compensation & Remote Policy
Engineering and AI interns receive a monthly stipend, flexible remote hours, and mentorship from a senior engineer.
Candidates must have a working GitHub portfolio or a deployed side project to be considered for the Interview stage.

## 4. Safe Data & AI Assistant Rules
The AI recruiting assistant may read candidate records and policy documents to answer questions.
The AI assistant must NEVER modify candidate stages, delete records, or send offers without explicit human approval.`;

async function seedIfEmpty() {
  const jobCount = await Job.countDocuments();
  if (jobCount === 0) {
    const jobs = await Job.insertMany([
      {
        title: 'Agentic AI Full Stack Intern',
        department: 'Engineering',
        location: 'Remote',
        status: 'Open',
        description: 'Build CRUD apps with AI agent chatbots, tool calling, and RAG.',
      },
      {
        title: 'Backend Node.js Engineer',
        department: 'Engineering',
        location: 'Remote',
        status: 'Open',
        description: 'Design REST APIs, MongoDB schemas, and scalable services.',
      },
      {
        title: 'Product Designer',
        department: 'Design',
        location: 'Hybrid',
        status: 'Paused',
        description: 'Craft clean, accessible interfaces for recruitment workflows.',
      },
    ]);

    const candCount = await Candidate.countDocuments();
    if (candCount === 0) {
      await Candidate.insertMany([
        {
          name: 'Aarav Sharma',
          email: 'aarav.sharma@example.com',
          phone: '+919876543210',
          stage: 'Interview',
          jobId: jobs[0]._id,
          jobTitle: jobs[0].title,
          notes: 'Strong MERN + Groq tool calling demo.',
          source: 'Seeded',
        },
        {
          name: 'Meera Nair',
          email: 'meera.nair@example.com',
          phone: '+919812345678',
          stage: 'Screening',
          jobId: jobs[0]._id,
          jobTitle: jobs[0].title,
          notes: 'Clean GitHub history, good React skills.',
          source: 'Seeded',
        },
        {
          name: 'Rohan Das',
          email: 'rohan.das@example.com',
          phone: '+919900112233',
          stage: 'Applied',
          jobId: jobs[1]._id,
          jobTitle: jobs[1].title,
          notes: '3 years Express + MongoDB experience.',
          source: 'Seeded',
        },
      ]);
    }
  }

  const docCount = await PolicyDoc.countDocuments();
  if (docCount === 0) {
    await PolicyDoc.create({
      filename: 'Defitex_Hiring_Policy.md',
      rawText: SAMPLE_POLICY,
      chunks: chunkDocument(SAMPLE_POLICY),
    });
  }
}

module.exports = { seedIfEmpty };
