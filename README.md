# Defitex Recruiting ATS · Agentic AI Full Stack Intern Assignment

**Live App:** https://client-nine-sage-71.vercel.app/

A small, clean MERN recruitment app built for the Defitex Agentic AI Full Stack Intern assignment—featuring Jobs & Candidates CRUD, a deterministic messy-CSV cleaner, policy-document RAG with citations, and an AI assistant whose write actions are strictly approval-gated.

## Stack & Architecture
- **Frontend:** React + Vite (`client/`)
- **Backend:** Express mounted as a single Vercel Serverless Function (`api/index.js` + `server/`)
- **Database:** MongoDB Atlas via Mongoose (`Job`, `Candidate`, `PolicyDoc`)
- **LLM:** Groq API (`openai/gpt-oss-120b`) with native tool calling

## Key Features & Design Decisions
1. **Single Integrated Deployment:** Express runs under `/api/*` alongside the static Vite build in one Vercel project, so reviewers open one URL with zero setup.
2. **Auto-Seeded Demo Data:** On first run, the backend seeds sample jobs, candidates, and `Defitex_Hiring_Policy.md` if empty.
3. **Messy CSV Cleaner (`server/utils/csvCleaner.js`):** Maps inconsistent header aliases (`Full Name`, `e-mail`, `current_stage`), trims whitespace, normalizes emails/phones/stages, deduplicates by email, skips invalid rows, and returns a transparent cleaning report. Also includes a one-click **Load Sample Messy CSV** demo button.
4. **Source-Cited RAG (`server/utils/rag.js`):** Policy documents are chunked by Markdown headings and scored by keyword overlap; the agent cites exact chunks (`[Defitex_Hiring_Policy.md §2: 2. Response Time SLA]`) and explicitly states when it doesn't know.
5. **Approval-Gated Safe Actions (`server/utils/agent.js`):** Write tools (`propose_move_candidate_stage`, `propose_update_candidate_notes`) never mutate the database directly—they return a `pendingAction` card that only executes via `POST /api/chat/approve` when the user clicks **Approve**.

## Tests
```bash
npm test
```
Runs Vitest unit tests (`tests/core.test.js`) for messy CSV normalization and RAG chunking/citations.
