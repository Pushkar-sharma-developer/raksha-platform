import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { apiRequest, createRoleSocket } from '../lib/api';
import CaseDetailModal from '../components/CaseDetailModal';

export default function AgentPortalPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState(null); // { name, role, agentId }
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState('cases');

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);

  // Live chat
  const [connState, setConnState] = useState('disconnected');
  const [pendingChats, setPendingChats] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [chatMsgs, setChatMsgs] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const socketRef = useRef(null);
  const activeSessionRef = useRef('');

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    apiRequest('/api/session')
      .then((res) => {
        if (res.agent?.authenticated) setSession(res.agent);
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    loadCases();
    connectSocket();
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [session?.agentId]);

  async function loadCases() {
    setLoading(true);
    try {
      const data = await apiRequest('/api/complaints/assigned');
      setCases(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) handleLogout();
    } finally {
      setLoading(false);
    }
  }

  function appendUniqueChatMsg(msg) {
    setChatMsgs((prev) => {
      if (msg.messageId && prev.some((m) => m.messageId === msg.messageId)) return prev;
      return [...prev, msg];
    });
  }

  function connectSocket() {
    if (socketRef.current) return;
    setConnState('connecting');
    const sock = createRoleSocket('agent');

    sock.on('connect', () => setConnState('connected'));
    sock.on('disconnect', () => setConnState('disconnected'));
    sock.on('connect_error', () => setConnState('disconnected'));

    sock.on('chat:pending-list', (list) => setPendingChats(Array.isArray(list) ? list : []));
    sock.on('chat:new-request', (req) =>
      setPendingChats((prev) => [...prev.filter((x) => x.sessionId !== req.sessionId), req])
    );
    sock.on('chat:taken', ({ sessionId }) =>
      setPendingChats((prev) => prev.filter((c) => c.sessionId !== sessionId))
    );
    sock.on('chat:message', (msg) => {
      if (msg.sessionId === activeSessionRef.current) {
        appendUniqueChatMsg(msg);
      }
    });
    sock.on('chat:closed', ({ sessionId }) => {
      if (sessionId === activeSessionRef.current) {
        appendUniqueChatMsg({
          messageId: `sys-closed-${Date.now()}`,
          sender: 'system',
          text: 'Survivor left the chat.'
        });
      }
    });

    socketRef.current = sock;
  }

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiRequest('/api/agents/login', {
        method: 'POST',
        body: { username: username.trim(), password }
      });
      setPassword('');
      setSession(res);
    } catch (err) {
      setLoginError(err.message);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/agents/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSession(null);
    setCases([]);
    setPendingChats([]);
    setActiveSessionId('');
    setChatMsgs([]);
  }

  async function acceptChat(sessionId) {
    setChatError('');
    socketRef.current?.emit('chat:accept', { sessionId }, async (ack) => {
      if (!ack?.ok) {
        setChatError(ack?.error || 'Could not accept chat.');
        return;
      }
      setActiveSessionId(sessionId);
      setPendingChats((prev) => prev.filter((c) => c.sessionId !== sessionId));
      try {
        const hist = await apiRequest(`/api/chat/${sessionId}/messages`);
        setChatMsgs(Array.isArray(hist) ? hist : []);
      } catch {
        setChatMsgs([]);
      }
    });
  }

  function sendChatMsg(e) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || !activeSessionId) return;
    setChatInput('');
    socketRef.current?.emit('chat:message', { sessionId: activeSessionId, text }, (ack) => {
      if (!ack?.ok) {
        setChatError(ack?.error || 'Failed to deliver message.');
      }
    });
  }

  function closeActiveChat() {
    if (activeSessionId) {
      socketRef.current?.emit('chat:close', { sessionId: activeSessionId });
    }
    setActiveSessionId('');
    setChatMsgs([]);
  }

  if (!authChecked) {
    return (
      <div className="page-container">
        <div className="card" style={{ maxWidth: 400, margin: '48px auto', textAlign: 'center', color: 'var(--text-muted)' }}>
          Checking agent session...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page-container">
        <section className="section">
          <div className="card" style={{ maxWidth: 400, margin: '30px auto', textAlign: 'center', padding: 32 }}>
            <span className="eyebrow-dark">Support Agent Portal</span>
            <h1 style={{ fontSize: 22, margin: '0 0 6px', color: 'var(--navy)' }}>Agent Login</h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 18px' }}>
              Sign in with the username and password provided by your admin.
            </p>
            {loginError && (
              <div className="alert-banner" style={{ marginBottom: 12, padding: '8px 10px', textAlign: 'left', fontSize: 12.5 }}>
                {loginError}
              </div>
            )}
            <form onSubmit={handleLogin}>
              <div className="field" style={{ textAlign: 'left' }}>
                <label>Username</label>
                <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
              </div>
              <div className="field" style={{ textAlign: 'left' }}>
                <label>Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Log In
              </button>
            </form>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-container">
      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div>
            <span className="eyebrow-dark">Support Agent Workspace</span>
            <h1 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>Welcome, {session.name}</h1>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
              {cases.length} assigned case{cases.length === 1 ? '' : 's'} · {pendingChats.length} chat request{pendingChats.length === 1 ? '' : 's'} waiting · Live status: <strong>{connState}</strong>
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-outline" onClick={loadCases}>
              Refresh
            </button>
            <button type="button" className="btn btn-danger-soft" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
          <button type="button" className={`btn ${tab === 'cases' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('cases')}>
            Assigned Cases ({cases.length})
          </button>
          <button type="button" className={`btn ${tab === 'chat' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('chat')}>
            <MessageSquare size={15} /> Live Survivor Chats ({pendingChats.length})
          </button>
        </div>

        {tab === 'cases' && (
          <div className="table-wrap">
            {loading ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading assigned cases...</div>
            ) : cases.length === 0 ? (
              <div style={{ padding: 46, textAlign: 'center', color: 'var(--text-muted)' }}>
                No cases are assigned to you yet.
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Priority</th>
                    <th>Type</th>
                    <th>Platform</th>
                    <th>Identity</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((c) => {
                    const prio = c.automation?.priorityLevel || 'Standard';
                    return (
                      <tr key={c.refId}>
                        <td className="ref">{c.refId}</td>
                        <td>
                          <span className={`status-pill priority-${prio.toLowerCase()}`}>{prio}</span>
                          {c.isMinor && <span className="status-pill priority-critical" style={{ marginLeft: 6 }}>U-18</span>}
                        </td>
                        <td>{c.incidentType}</td>
                        <td>{c.platform || '—'}</td>
                        <td>{c.anonymous ? <span className="badge-anon">Anonymous</span> : c.name || 'Named'}</td>
                        <td>{c.status}</td>
                        <td>{new Date(c.submittedAt).toLocaleDateString()}</td>
                        <td>
                          <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setSelectedCase(c)}>
                            Open Case
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div>
            {chatError && (
              <div className="alert-banner" style={{ marginBottom: 14 }}>
                {chatError}
              </div>
            )}
            <div className="grid-2" style={{ alignItems: 'start' }}>
              <div className="card">
                <h3 style={{ margin: '0 0 12px', color: 'var(--navy)' }}>Waiting Queue</h3>
                {pendingChats.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>No survivors waiting in live chat queue.</p>
                ) : (
                  pendingChats.map((q) => (
                    <div
                      key={q.sessionId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '12px 0',
                        borderBottom: '1px solid var(--border)'
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 13.5, color: 'var(--navy)' }}>
                          Survivor ({(q.language || 'en').toUpperCase()})
                        </strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {new Date(q.createdAt || Date.now()).toLocaleString()}
                        </div>
                      </div>
                      <button type="button" className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => acceptChat(q.sessionId)}>
                        Accept Chat
                      </button>
                    </div>
                  ))
                )}
              </div>

              {activeSessionId && (
                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div className="chat-head">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>Live Session — {activeSessionId}</div>
                      <div style={{ fontSize: 11, color: '#9FB4CE' }}>Status: {connState} · End cleanly when finished</div>
                    </div>
                    <button type="button" onClick={closeActiveChat} style={{ background: 'none', border: 'none', color: '#fff' }} aria-label="End chat">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="chat-body" style={{ height: 300 }}>
                    {chatMsgs.map((m, idx) => (
                      <div key={m.messageId || idx} className={`msg ${m.sender === 'user' ? 'bot' : 'user'}`}>
                        <div style={{ fontSize: 10.5, opacity: 0.75, marginBottom: 2 }}>
                          {m.senderName || m.sender} · {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}
                        </div>
                        <div>{m.text}</div>
                      </div>
                    ))}
                  </div>
                  <form className="chat-input-row" onSubmit={sendChatMsg}>
                    <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Type empathetic guidance..." />
                    <button type="submit" aria-label="Send reply">
                      <Send size={15} />
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {selectedCase && (
        <CaseDetailModal
          complaint={selectedCase}
          role="agent"
          onClose={() => setSelectedCase(null)}
          onUpdated={(updated) => {
            setSelectedCase(updated);
            setCases((prev) => prev.map((x) => (x.refId === updated.refId ? updated : x)));
          }}
        />
      )}
    </div>
  );
}
