import { useEffect, useState } from 'react';

const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Rejected'];

export default function App() {
  const [tab, setTab] = useState('candidates');
  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);

  // Candidate form
  const [candForm, setCandForm] = useState({ name: '', email: '', phone: '', jobTitle: '', stage: 'Applied' });
  const [csvReport, setCsvReport] = useState(null);

  // Job form
  const [jobForm, setJobForm] = useState({ title: '', department: '', location: 'Remote', status: 'Open' });

  // Policy form
  const [policyForm, setPolicyForm] = useState({ filename: '', text: '' });

  // Chat state
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hi! Ask me about candidates, open jobs, or hiring policies. I cite my sources and will ask for your approval before making any changes.',
      sources: [],
      pendingActions: [],
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  async function refreshAll() {
    setLoading(true);
    try {
      const [cRes, jRes, pRes] = await Promise.all([
        fetch('/api/candidates'),
        fetch('/api/jobs'),
        fetch('/api/policies'),
      ]);
      setCandidates(await cRes.json());
      setJobs(await jRes.json());
      setPolicies(await pRes.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function addCandidate(e) {
    e.preventDefault();
    const res = await fetch('/api/candidates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(candForm),
    });
    if (res.ok) {
      setCandForm({ name: '', email: '', phone: '', jobTitle: '', stage: 'Applied' });
      refreshAll();
    }
  }

  async function updateStage(id, stage) {
    await fetch(`/api/candidates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage }),
    });
    refreshAll();
  }

  async function deleteCandidate(id) {
    await fetch(`/api/candidates/${id}`, { method: 'DELETE' });
    refreshAll();
  }

  async function loadSampleMessyCSV() {
    const sampleRes = await fetch('/api/candidates/sample-csv');
    const { csvText } = await sampleRes.json();
    const res = await fetch('/api/candidates/import-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText }),
    });
    const data = await res.json();
    setCsvReport(data.report);
    refreshAll();
  }

  async function uploadCSVFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/candidates/import-csv', { method: 'POST', body: formData });
    const data = await res.json();
    setCsvReport(data.report);
    refreshAll();
  }

  async function addJob(e) {
    e.preventDefault();
    const res = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobForm),
    });
    if (res.ok) {
      setJobForm({ title: '', department: '', location: 'Remote', status: 'Open' });
      refreshAll();
    }
  }

  async function addPolicy(e) {
    e.preventDefault();
    const res = await fetch('/api/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policyForm),
    });
    if (res.ok) {
      setPolicyForm({ filename: '', text: '' });
      refreshAll();
    }
  }

  async function sendChat(e) {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = { role: 'user', content: chatInput.trim() };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const apiMessages = nextHistory.map((m) => ({ role: m.role, content: m.content }));
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply || data.error || 'Error',
          sources: data.sources || [],
          pendingActions: data.pendingActions || [],
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  async function handleAction(msgIdx, action, approved) {
    if (approved) {
      await fetch('/api/chat/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      refreshAll();
    }
    setMessages((prev) =>
      prev.map((m, idx) =>
        idx === msgIdx
          ? {
              ...m,
              pendingActions: m.pendingActions.map((a) =>
                a.id === action.id ? { ...a, status: approved ? 'Approved' : 'Rejected' } : a
              ),
            }
          : m
      )
    );
  }

  return (
    <>
      <header className="topbar">
        <h1>Defitex Recruiting ATS</h1>
        <span>CRUD · Messy CSV Cleaner · Source-Cited AI Agent</span>
      </header>

      <main className="layout">
        <section>
          <div className="tabs">
            <button className={`tab ${tab === 'candidates' ? 'active' : ''}`} onClick={() => setTab('candidates')}>
              Candidates ({candidates.length})
            </button>
            <button className={`tab ${tab === 'jobs' ? 'active' : ''}`} onClick={() => setTab('jobs')}>
              Jobs ({jobs.length})
            </button>
            <button className={`tab ${tab === 'policies' ? 'active' : ''}`} onClick={() => setTab('policies')}>
              Policy Docs ({policies.length})
            </button>
          </div>

          {tab === 'candidates' && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>Candidates</h2>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button className="btn secondary" onClick={loadSampleMessyCSV}>
                    Load Sample Messy CSV
                  </button>
                  <label className="btn secondary" style={{ cursor: 'pointer' }}>
                    Upload CSV
                    <input type="file" accept=".csv" onChange={uploadCSVFile} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              {csvReport && (
                <div className="report-box">
                  <strong>CSV Cleaned & Imported:</strong> {csvReport.importedCount} imported, {csvReport.skippedCount} skipped
                  {' · '}Trimmed {csvReport.whitespaceTrimmed} fields, fixed {csvReport.emailsFixed} emails, normalized{' '}
                  {csvReport.stagesNormalized} stages, removed {csvReport.duplicatesRemoved} duplicates.
                </div>
              )}

              <form className="row-form" onSubmit={addCandidate}>
                <input
                  placeholder="Full name"
                  required
                  value={candForm.name}
                  onChange={(e) => setCandForm({ ...candForm, name: e.target.value })}
                />
                <input
                  placeholder="Email"
                  type="email"
                  required
                  value={candForm.email}
                  onChange={(e) => setCandForm({ ...candForm, email: e.target.value })}
                />
                <input
                  placeholder="Role (e.g. Full Stack Intern)"
                  value={candForm.jobTitle}
                  onChange={(e) => setCandForm({ ...candForm, jobTitle: e.target.value })}
                />
                <select value={candForm.stage} onChange={(e) => setCandForm({ ...candForm, stage: e.target.value })}>
                  {STAGES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button className="btn primary" type="submit">
                  Add Candidate
                </button>
              </form>

              {loading ? (
                <p>Loading...</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Stage</th>
                      <th>Source</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c) => (
                      <tr key={c._id}>
                        <td><strong>{c.name}</strong></td>
                        <td>{c.email}</td>
                        <td>{c.jobTitle}</td>
                        <td>
                          <select value={c.stage} onChange={(e) => updateStage(c._id, e.target.value)}>
                            {STAGES.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                        <td><span className="badge">{c.source}</span></td>
                        <td>
                          <button className="btn secondary sm" onClick={() => deleteCandidate(c._id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'jobs' && (
            <div className="card">
              <h2 style={{ marginTop: 0, fontSize: 16 }}>Open Jobs</h2>
              <form className="row-form" onSubmit={addJob}>
                <input
                  placeholder="Job title"
                  required
                  value={jobForm.title}
                  onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                />
                <input
                  placeholder="Department"
                  required
                  value={jobForm.department}
                  onChange={(e) => setJobForm({ ...jobForm, department: e.target.value })}
                />
                <input
                  placeholder="Location"
                  value={jobForm.location}
                  onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                />
                <button className="btn primary" type="submit">
                  Add Job
                </button>
              </form>
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Department</th>
                    <th>Location</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j._id}>
                      <td><strong>{j.title}</strong></td>
                      <td>{j.department}</td>
                      <td>{j.location}</td>
                      <td><span className="badge">{j.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'policies' && (
            <div className="card">
              <h2 style={{ marginTop: 0, fontSize: 16 }}>Hiring Policy Documents (RAG)</h2>
              <form onSubmit={addPolicy} style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
                <input
                  placeholder="Document filename (e.g. Interview_Rubric.md)"
                  required
                  value={policyForm.filename}
                  onChange={(e) => setPolicyForm({ ...policyForm, filename: e.target.value })}
                />
                <textarea
                  rows={4}
                  placeholder="Paste policy markdown or text..."
                  required
                  value={policyForm.text}
                  onChange={(e) => setPolicyForm({ ...policyForm, text: e.target.value })}
                />
                <button className="btn primary" type="submit" style={{ width: 'fit-content' }}>
                  Upload Policy Document
                </button>
              </form>
              {policies.map((p) => (
                <div key={p._id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                  <strong>{p.filename}</strong> · <span className="badge">{p.chunks?.length || 0} chunks</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="card chat-panel">
          <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>AI Recruiting Assistant</h2>
          <div className="chat-messages">
            {messages.map((m, idx) => (
              <div key={idx} className={`msg ${m.role}`}>
                <div>{m.content}</div>
                {m.sources?.length > 0 && (
                  <div className="sources">Sources: {m.sources.join(' · ')}</div>
                )}
                {m.pendingActions?.map((act) => (
                  <div key={act.id} className="action-card">
                    <strong>Approval Required:</strong> {act.summary}
                    {act.reason && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Reason: {act.reason}</div>}
                    {act.status ? (
                      <div style={{ marginTop: 6, fontWeight: 600, fontSize: 12 }}>Status: {act.status}</div>
                    ) : (
                      <div className="btns">
                        <button className="btn approve sm" onClick={() => handleAction(idx, act, true)}>
                          Approve
                        </button>
                        <button className="btn secondary sm" onClick={() => handleAction(idx, act, false)}>
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            {chatLoading && <div className="msg assistant">Thinking...</div>}
          </div>
          <form onSubmit={sendChat} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              placeholder="Ask about candidates, policy, or propose a stage move..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button className="btn primary" type="submit" disabled={chatLoading}>
              Send
            </button>
          </form>
        </aside>
      </main>
    </>
  );
}
