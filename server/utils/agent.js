const Groq = require('groq-sdk');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const { STAGES } = require('../models/Candidate');
const PolicyDoc = require('../models/PolicyDoc');
const { searchPolicyChunks } = require('./rag');

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_candidates',
      description: 'Search or list candidates from the live database, optionally filtered by stage or name/email.',
      parameters: {
        type: 'object',
        properties: {
          stage: { type: 'string', enum: STAGES, description: 'Optional hiring stage filter' },
          search: { type: 'string', description: 'Optional name, email, or job title substring' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_jobs',
      description: 'List all job openings from the live database.',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['Open', 'Paused', 'Closed'], description: 'Optional job status filter' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_policy_docs',
      description: 'Search uploaded hiring policy documents for rules, SLAs, stages, compensation, or guidelines.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_move_candidate_stage',
      description:
        'Propose moving a candidate to a new hiring stage. Does NOT execute immediately; requires user approval.',
      parameters: {
        type: 'object',
        properties: {
          candidateQuery: { type: 'string', description: 'Candidate name or email' },
          newStage: { type: 'string', enum: STAGES, description: 'Target hiring stage' },
          reason: { type: 'string', description: 'Short reason for the stage change' },
        },
        required: ['candidateQuery', 'newStage'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_update_candidate_notes',
      description:
        'Propose updating a candidate notes field. Does NOT execute immediately; requires user approval.',
      parameters: {
        type: 'object',
        properties: {
          candidateQuery: { type: 'string', description: 'Candidate name or email' },
          notes: { type: 'string', description: 'New notes text' },
        },
        required: ['candidateQuery', 'notes'],
      },
    },
  },
];

const SYSTEM_PROMPT = `You are Defitex's AI Recruiting Assistant.
Rules you MUST follow:
1. Always use your tools to check live candidate/job data or uploaded policy documents before answering.
2. When answering from policy documents or live records, explicitly cite your sources (e.g., [Defitex_Hiring_Policy.md §2: Response Time SLA] or [Live DB: Candidates]).
3. If neither the live database nor the uploaded policy documents contain the answer, clearly say "I don't know based on the available data and documents." Never invent facts.
4. You CANNOT modify any data directly. If the user asks to move a candidate's stage or update notes, call the corresponding propose_* tool so the user can approve or reject it in the UI.`;

async function findCandidate(query) {
  const q = String(query || '').trim();
  if (!q) return null;
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  return Candidate.findOne({ $or: [{ email: regex }, { name: regex }] }).lean();
}

async function runAgentChat(messages) {
  if (!process.env.GROQ_API_KEY) {
    return {
      reply:
        'GROQ_API_KEY is not configured on the server yet. Add your free Groq API key to .env (or Vercel Environment Variables) to enable the AI assistant.',
      sources: [],
      pendingActions: [],
    };
  }

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const conversation = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
  const sources = [];
  const pendingActions = [];

  for (let step = 0; step < 4; step++) {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: conversation,
      tools: TOOLS,
      tool_choice: 'auto',
      temperature: 0.2,
    });

    const msg = completion.choices[0].message;
    conversation.push(msg);

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      return {
        reply: msg.content || 'I could not generate a response.',
        sources: [...new Set(sources)],
        pendingActions,
      };
    }

    for (const tc of msg.tool_calls) {
      const fnName = tc.function.name;
      let args = {};
      try {
        args = JSON.parse(tc.function.arguments || '{}');
      } catch {
        args = {};
      }

      let toolResult;

      if (fnName === 'list_candidates') {
        const filter = {};
        if (args.stage) filter.stage = args.stage;
        if (args.search) {
          const regex = new RegExp(args.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          filter.$or = [{ name: regex }, { email: regex }, { jobTitle: regex }];
        }
        const rows = await Candidate.find(filter).sort({ updatedAt: -1 }).limit(30).lean();
        sources.push('Live DB: Candidates');
        toolResult = { count: rows.length, candidates: rows };
      } else if (fnName === 'list_jobs') {
        const filter = args.status ? { status: args.status } : {};
        const jobs = await Job.find(filter).sort({ createdAt: -1 }).lean();
        sources.push('Live DB: Jobs');
        toolResult = { count: jobs.length, jobs };
      } else if (fnName === 'search_policy_docs') {
        const docs = await PolicyDoc.find().lean();
        const matches = searchPolicyChunks(docs, args.query || '');
        matches.forEach((m) => sources.push(m.citation));
        toolResult = { matches };
      } else if (fnName === 'propose_move_candidate_stage') {
        const cand = await findCandidate(args.candidateQuery);
        if (!cand) {
          toolResult = { error: `No candidate found matching "${args.candidateQuery}".` };
        } else {
          const action = {
            id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'MOVE_STAGE',
            candidateId: String(cand._id),
            candidateName: cand.name,
            fromStage: cand.stage,
            toStage: args.newStage,
            reason: args.reason || 'Requested via AI assistant',
            summary: `Move ${cand.name} from ${cand.stage} → ${args.newStage}`,
          };
          pendingActions.push(action);
          toolResult = {
            status: 'PENDING_APPROVAL',
            message: 'Proposal created. Waiting for user approval in UI.',
            action,
          };
        }
      } else if (fnName === 'propose_update_candidate_notes') {
        const cand = await findCandidate(args.candidateQuery);
        if (!cand) {
          toolResult = { error: `No candidate found matching "${args.candidateQuery}".` };
        } else {
          const action = {
            id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'UPDATE_NOTES',
            candidateId: String(cand._id),
            candidateName: cand.name,
            notes: args.notes,
            summary: `Update notes for ${cand.name}`,
          };
          pendingActions.push(action);
          toolResult = {
            status: 'PENDING_APPROVAL',
            message: 'Proposal created. Waiting for user approval in UI.',
            action,
          };
        }
      } else {
        toolResult = { error: `Unknown tool: ${fnName}` };
      }

      conversation.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult),
      });
    }
  }

  return {
    reply: 'I reached the maximum tool-calling steps. Please try rephrasing your question.',
    sources: [...new Set(sources)],
    pendingActions,
  };
}

async function executeApprovedAction(action) {
  if (!action || !action.type || !action.candidateId) {
    throw new Error('Invalid action payload');
  }

  if (action.type === 'MOVE_STAGE') {
    if (!STAGES.includes(action.toStage)) {
      throw new Error(`Invalid stage: ${action.toStage}`);
    }
    const updated = await Candidate.findByIdAndUpdate(
      action.candidateId,
      { stage: action.toStage },
      { new: true }
    ).lean();
    if (!updated) throw new Error('Candidate not found');
    return updated;
  }

  if (action.type === 'UPDATE_NOTES') {
    const updated = await Candidate.findByIdAndUpdate(
      action.candidateId,
      { notes: String(action.notes || '') },
      { new: true }
    ).lean();
    if (!updated) throw new Error('Candidate not found');
    return updated;
  }

  throw new Error(`Unsupported action type: ${action.type}`);
}

module.exports = { runAgentChat, executeApprovedAction };
