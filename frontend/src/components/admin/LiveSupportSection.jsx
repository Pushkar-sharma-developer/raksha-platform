import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { apiRequest, createRoleSocket } from '../../lib/api';

export default function LiveSupportSection({ onQueueChange }) {
  const [connState, setConnState] = useState('connecting');
  const [pendingChats, setPendingChats] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const socketRef = useRef(null);
  const activeSessionRef = useRef('');
  const bodyRef = useRef(null);

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    onQueueChange?.(pendingChats.length);
  }, [pendingChats.length]);

  useEffect(() => {
    const sock = createRoleSocket('admin');
    sock.on('connect', () => {
      setConnState('connected');
      if (activeSessionRef.current) {
        apiRequest(`/api/chat/${activeSessionRef.current}/messages`)
          .then((list) => setMessages(Array.isArray(list) ? list : []))
          .catch(() => {});
      }
    });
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
        setMessages((prev) => {
          if (msg.messageId && prev.some((m) => m.messageId === msg.messageId)) return prev;
          return [...prev, msg];
        });
      }
    });
    sock.on('chat:closed', ({ sessionId }) => {
      if (sessionId === activeSessionRef.current) {
        setMessages((prev) => [
          ...prev,
          { messageId: `sys-closed-${Date.now()}`, sender: 'system', text: 'Visitor left the chat.', createdAt: new Date().toISOString() }
        ]);
      }
    });

    socketRef.current = sock;
    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, []);

  function acceptChat(sessionId) {
    setError('');
    socketRef.current?.emit('chat:accept', { sessionId }, async (ack) => {
      if (!ack?.ok) {
        setError(ack?.error || 'Could not accept chat.');
        return;
      }
      setActiveSessionId(sessionId);
      setPendingChats((prev) => prev.filter((c) => c.sessionId !== sessionId));
      setLoadingHistory(true);
      try {
        const hist = await apiRequest(`/api/chat/${sessionId}/messages`);
        setMessages(Array.isArray(hist) ? hist : []);
      } catch {
        setMessages([]);
      } finally {
        setLoadingHistory(false);
      }
    });
  }

  function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || !activeSessionId) return;
    setInput('');
    socketRef.current?.emit('chat:message', { sessionId: activeSessionId, text }, (ack) => {
      if (!ack?.ok) setError(ack?.error || 'Delivery failed.');
    });
  }

  function handleCloseSession() {
    if (!activeSessionId) return;
    socketRef.current?.emit('chat:close', { sessionId: activeSessionId });
    setActiveSessionId('');
    setMessages([]);
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {error && <div className="alert-banner">{error}</div>}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="admin-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Pending Chat Queue</h3>
            <span className={`status-pill ${connState === 'connected' ? 'status-filed' : 'status-pending'}`}>
              {connState}
            </span>
          </div>

          {pendingChats.length === 0 ? (
            <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--adm-muted)', fontSize: 13.5 }}>
              No survivors waiting in the live support queue.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {pendingChats.map((q) => (
                <div
                  key={q.sessionId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 10,
                    background: 'var(--adm-surface-alt)',
                    border: '1px solid var(--adm-border)'
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 13.5 }}>Survivor ({(q.language || 'en').toUpperCase()})</strong>
                    <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                      Requested {new Date(q.createdAt || Date.now()).toLocaleString()}
                    </div>
                  </div>
                  <button type="button" className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => acceptChat(q.sessionId)}>
                    Accept &amp; Chat
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="chat-head">
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                {activeSessionId ? `Active Session — ${activeSessionId}` : 'No Active Conversation'}
              </div>
              <div style={{ fontSize: 11, color: '#9FB4CE' }}>
                Server-verified Socket.IO · Delivery acknowledgements active
              </div>
            </div>
            {activeSessionId && (
              <button type="button" onClick={handleCloseSession} style={{ background: 'none', border: 'none', color: '#fff' }} aria-label="Close session">
                <X size={18} />
              </button>
            )}
          </div>

          <div className="chat-body" ref={bodyRef} style={{ height: 340 }}>
            {!activeSessionId ? (
              <div style={{ margin: 'auto', color: '#64748B', fontSize: 13, textAlign: 'center', padding: 20 }}>
                Select a pending survivor request from the queue to start live support.
              </div>
            ) : loadingHistory ? (
              <div style={{ margin: 'auto', color: '#64748B', fontSize: 13 }}>Syncing message history...</div>
            ) : (
              messages.map((m, idx) => (
                <div key={m.messageId || idx} className={`msg ${m.sender === 'user' ? 'bot' : 'user'}`}>
                  <div style={{ fontSize: 10.5, opacity: 0.75, marginBottom: 2 }}>
                    {m.senderName || m.sender} · {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}
                  </div>
                  <div>{m.text}</div>
                </div>
              ))
            )}
          </div>

          <form className="chat-input-row" onSubmit={handleSend}>
            <input
              type="text"
              value={input}
              disabled={!activeSessionId}
              onChange={(e) => setInput(e.target.value)}
              placeholder={activeSessionId ? 'Write supportive response...' : 'Accept a chat first...'}
            />
            <button type="submit" disabled={!activeSessionId} aria-label="Send message">
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
