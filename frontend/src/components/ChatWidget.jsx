import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Headphones, LifeBuoy, MessageCircle, Send, X } from 'lucide-react';
import { apiRequest, createRoleSocket } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';

const CHAT_TEXT = {
  en: {
    talkToAi: 'Talk to AI',
    talkToAgent: 'Talk to Agent',
    helpLabel: 'Help',
    headerTitle: 'R.A.K.S.H.A Support',
    aiSub: 'AI Assistant (English / Hindi / Hinglish)',
    waitingSub: 'Waiting for a trained human agent...',
    liveSub: 'Connected to Trained Human Agent',
    welcome:
      'Hi — you are safe here. Tell me in your own words what happened (blackmail, leaked/morphed photos, stalking, or hacked account), or tap "Talk to Agent" anytime.',
    placeholder: 'Write in English, Hindi, or Hinglish...',
    quick: ['Someone is threatening to leak my photos', 'Can I stay anonymous?', 'I need emergency help']
  },
  hi: {
    talkToAi: 'AI से बात करें',
    talkToAgent: 'एजेंट से बात करें',
    helpLabel: 'मदद',
    headerTitle: 'R.A.K.S.H.A सहायता',
    aiSub: 'AI सहायक (हिंदी / अंग्रेज़ी / हिंग्लिश)',
    waitingSub: 'प्रशिक्षित एजेंट से जुड़ने की प्रतीक्षा...',
    liveSub: 'प्रशिक्षित ह्यूमन एजेंट से जुड़े हैं',
    welcome:
      'नमस्ते — आप यहाँ पूरी तरह सुरक्षित हैं। अपनी भाषा में बताएं कि क्या हुआ (ब्लैकमेल, फ़ोटो लीक होने की धमकी, स्टॉकिंग या हैक अकाउंट), या कभी भी "एजेंट से बात करें" पर क्लिक करें।',
    placeholder: 'अपनी समस्या हिंदी या अंग्रेज़ी में लिखें...',
    quick: ['मेरी फ़ोटो लीक करने की धमकी दे रहा है', 'क्या मैं अपनी पहचान छिपा सकती हूँ?', 'इमरजेंसी मदद चाहिए']
  },
  hinglish: {
    talkToAi: 'Talk to AI',
    talkToAgent: 'Talk to Agent',
    helpLabel: 'Help',
    headerTitle: 'R.A.K.S.H.A Support',
    aiSub: 'AI Assistant (EN / HI / Hinglish)',
    waitingSub: 'Trained human agent ka wait ho raha hai...',
    liveSub: 'Trained Human Agent connected',
    welcome:
      'Hi — aap yahan bilkul safe ho. Apni language mein batao kya problem hai (photo leak ki dhamki, blackmail, stalking ya hacked ID), ya kabhi bhi "Talk to Agent" dabao.',
    placeholder: 'English, Hindi ya Hinglish mein likho...',
    quick: ['Meri photo leak karne ki dhamki de raha hai', 'Kya main apna naam hide rakh sakti hoon?', 'Emergency help chahiye']
  }
};

function renderFormattedText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function ChatWidget() {
  const { language } = useLanguage();
  const copy = CHAT_TEXT[language] || CHAT_TEXT.en;
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [chatMode, setChatMode] = useState('ai'); // ai | waiting | live
  const [connState, setConnState] = useState('idle');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    { messageId: 'welcome', sender: 'bot', text: copy.welcome, actions: [] }
  ]);

  const socketRef = useRef(null);
  const bodyRef = useRef(null);
  const mobileWrapRef = useRef(null);

  useEffect(() => {
    function isTextInputFocused() {
      const el = document.activeElement;
      if (!el || el.closest?.('.mobile-help-wrap')) return false;
      const tag = (el.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'select' || el.isContentEditable) return true;
      if (tag === 'input') {
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return !['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'hidden'].includes(type);
      }
      return false;
    }

    function updateKeyboardState() {
      const mobileViewport = window.innerWidth < 768;
      setIsMobile(mobileViewport);
      if (!mobileViewport) {
        setKeyboardOpen(false);
        setMobileMenuOpen(false);
        return;
      }
      const vv = window.visualViewport;
      const viewportShrunk = Boolean(vv && vv.height < window.innerHeight * 0.78);
      const nextOpen = viewportShrunk || isTextInputFocused();
      setKeyboardOpen(nextOpen);
      if (nextOpen) setMobileMenuOpen(false);
    }

    let blurTimer = null;
    function handleFocusOut() {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(updateKeyboardState, 120);
    }

    updateKeyboardState();
    window.addEventListener('resize', updateKeyboardState);
    window.visualViewport?.addEventListener('resize', updateKeyboardState);
    document.addEventListener('focusin', updateKeyboardState);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      clearTimeout(blurTimer);
      window.removeEventListener('resize', updateKeyboardState);
      window.visualViewport?.removeEventListener('resize', updateKeyboardState);
      document.removeEventListener('focusin', updateKeyboardState);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    function handleOutside(e) {
      if (mobileWrapRef.current && !mobileWrapRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.messageId === 'welcome' ? { ...m, text: copy.welcome } : m))
    );
  }, [copy.welcome]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, []);

  function appendUniqueMessage(msg) {
    setMessages((prev) => {
      if (msg.messageId && prev.some((m) => m.messageId === msg.messageId)) {
        return prev;
      }
      return [...prev, msg];
    });
  }

  async function initVerifiedChatSocket() {
    await apiRequest('/api/chat/session', { method: 'POST' });

    if (socketRef.current && socketRef.current.connected) {
      return socketRef.current;
    }

    setConnState('connecting');
    const socket = socketRef.current || createRoleSocket('visitor');

    if (!socketRef.current) {
      socket.on('connect', () => {
        setConnState('connected');
        apiRequest('/api/chat/my-history')
          .then((hist) => {
            if (hist.session?.status === 'active') setChatMode('live');
            if (hist.session?.status === 'waiting') setChatMode('waiting');
            if (Array.isArray(hist.messages) && hist.messages.length > 0) {
              hist.messages.forEach((m) =>
                appendUniqueMessage({
                  messageId: m.messageId,
                  sender: m.sender === 'user' ? 'user' : 'bot',
                  text: m.text,
                  createdAt: m.createdAt
                })
              );
            }
          })
          .catch(() => {});
      });

      socket.on('disconnect', () => setConnState('disconnected'));
      socket.on('connect_error', () => setConnState('disconnected'));

      socket.on('chat:accepted', ({ agentName }) => {
        setChatMode('live');
        appendUniqueMessage({
          messageId: `sys-accepted-${Date.now()}`,
          sender: 'bot',
          text:
            language === 'hi'
              ? `**${agentName || 'हमारे प्रशिक्षित एजेंट'}** चैट से जुड़ गए हैं। अब आप सीधे बात कर सकते हैं।`
              : `**${agentName || 'A trained R.A.K.S.H.A Agent'}** has joined the chat. You are now talking directly with a human.`
        });
      });

      socket.on('chat:message', (payload) => {
        appendUniqueMessage({
          messageId: payload.messageId,
          sender: payload.sender === 'user' ? 'user' : 'bot',
          senderName: payload.senderName,
          text: payload.text,
          createdAt: payload.createdAt
        });
      });

      socket.on('chat:closed', () => {
        setChatMode('ai');
        appendUniqueMessage({
          messageId: `sys-closed-${Date.now()}`,
          sender: 'bot',
          text:
            language === 'hi'
              ? 'एजेंट ने यह चैट समाप्त की है। ज़रूरत हो तो AI सहायक यहाँ उपलब्ध है।'
              : 'The agent ended this live session. The AI assistant is still here whenever you need.'
        });
      });

      socketRef.current = socket;
    }

    if (!socket.connected) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Socket timeout')), 6000);
        socket.once('connect', () => {
          clearTimeout(timer);
          resolve();
        });
        socket.once('connect_error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });
    }

    return socket;
  }

  async function sendText(rawText) {
    const text = rawText.trim();
    if (!text || sending) return;

    setInput('');

    if (chatMode === 'live') {
      setSending(true);
      try {
        const sock = await initVerifiedChatSocket();
        sock.emit('chat:message', { text }, (ack) => {
          setSending(false);
          if (!ack?.ok) {
            appendUniqueMessage({
              messageId: `err-${Date.now()}`,
              sender: 'bot',
              text: ack?.error || 'Could not deliver message. Please retry.'
            });
          }
        });
      } catch {
        setSending(false);
        appendUniqueMessage({
          messageId: `err-${Date.now()}`,
          sender: 'bot',
          text: 'Live connection interrupted. Reconnecting automatically...'
        });
      }
      return;
    }

    appendUniqueMessage({ messageId: `local-u-${Date.now()}`, sender: 'user', text });
    setSending(true);
    try {
      const data = await apiRequest('/api/ai/assist', {
        method: 'POST',
        body: {
          message: text,
          language,
          history: messages.slice(-6).map((m) => ({ sender: m.sender === 'user' ? 'user' : 'bot', text: m.text }))
        }
      });
      appendUniqueMessage({
        messageId: `local-b-${Date.now()}`,
        sender: 'bot',
        text: data.reply,
        actions: data.actions || []
      });
    } catch {
      appendUniqueMessage({
        messageId: `local-err-${Date.now()}`,
        sender: 'bot',
        text: 'Connection issue — open File Complaint or call 1930 / 181 / 112.',
        actions: [{ label: language === 'hi' ? 'शिकायत दर्ज करें' : 'File Complaint', to: '/file' }]
      });
    } finally {
      setSending(false);
    }
  }

  async function handleTalkToAgent() {
    setMobileMenuOpen(false);
    setOpen(true);
    if (chatMode === 'live' || chatMode === 'waiting') return;
    try {
      const sock = await initVerifiedChatSocket();
      sock.emit('chat:start', { language }, (ack) => {
        if (!ack?.ok) {
          appendUniqueMessage({
            messageId: `err-start-${Date.now()}`,
            sender: 'bot',
            text: ack?.error || 'Could not join live queue. Please try again.'
          });
          return;
        }
        setChatMode('waiting');
        appendUniqueMessage({
          messageId: `sys-wait-${Date.now()}`,
          sender: 'bot',
          text:
            language === 'hi'
              ? 'हमारे प्रशिक्षित ह्यूमन एजेंट को सूचना भेज दी गई है और जुड़ने में थोड़ा समय लग सकता है। कृपया यही टैब खुला रखें। अत्यावश्यक सहायता या वित्तीय धोखाधड़ी के लिए Cyber Crime Helpline **1930** (या खतरे में **112**) पर कॉल करें।'
              : language === 'hinglish'
              ? 'Humare trained human agent ko notify kar diya gaya hai aur judne mein thoda samay lag sakta hai. Yeh tab khula rakhein. Urgent help ke liye Cyber Crime Helpline **1930** (ya khatre mein **112**) par call karein.'
              : 'Our trained human agent has been notified and may take some time to respond. Keep this tab open. If this is urgent or involves money loss, call the National Cyber Crime Helpline **1930** (or **112** in immediate danger).'
        });
      });
    } catch {
      appendUniqueMessage({
        messageId: `err-conn-${Date.now()}`,
        sender: 'bot',
        text: 'Could not reach live agent chat right now. You can still file on /file or call 1930 / 181.'
      });
    }
  }

  return (
    <>
      {!isMobile && (
        <div className="floating-support-dock desktop-only-dock" role="region" aria-label="Quick support actions">
          <button
            type="button"
            className="support-dock-btn ai-btn"
            onClick={() => setOpen((v) => !v)}
          >
            <MessageCircle size={18} />
            <span>{copy.talkToAi}</span>
          </button>

          <button
            type="button"
            className="support-dock-btn agent-btn"
            onClick={handleTalkToAgent}
          >
            <Headphones size={18} />
            <span>{copy.talkToAgent}</span>
          </button>
        </div>
      )}

      {isMobile && !open && !keyboardOpen && (
        <div className="mobile-help-wrap" ref={mobileWrapRef} role="region" aria-label="Quick support menu">
          {mobileMenuOpen && (
            <div className="mobile-help-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="mobile-help-item ai"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setOpen(true);
                }}
              >
                <MessageCircle size={16} />
                <span>{copy.talkToAi}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="mobile-help-item human"
                onClick={handleTalkToAgent}
              >
                <Headphones size={16} />
                <span>{copy.talkToAgent}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            className="mobile-help-fab"
            aria-label={copy.helpLabel}
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? (
              <X size={20} />
            ) : (
              <>
                <LifeBuoy size={18} strokeWidth={2.2} />
                <span className="mobile-help-fab-text">{copy.helpLabel}</span>
              </>
            )}
          </button>
        </div>
      )}

      {open && (
        <div className="chat-panel" role="dialog" aria-label={copy.headerTitle}>
          <div className="chat-head">
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{copy.headerTitle}</div>
              <div style={{ fontSize: 11, color: '#9FB4CE' }}>
                {chatMode === 'live'
                  ? `● ${copy.liveSub} (${connState})`
                  : chatMode === 'waiting'
                  ? `● ${copy.waitingSub} (${connState})`
                  : copy.aiSub}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 'none', color: '#fff', padding: 4 }}
              aria-label="Close chat"
            >
              <X size={18} />
            </button>
          </div>

          {chatMode === 'waiting' && (
            <div
              style={{
                background: '#FFF8E6',
                borderBottom: '1px solid #F2D98A',
                color: '#7A5B00',
                padding: '7px 12px',
                fontSize: 11.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap'
              }}
            >
              <span>
                {language === 'hi'
                  ? 'एजेंट को सूचित किया गया है — उत्तर आने में थोड़ा समय लग सकता है।'
                  : 'Agent notified — may take some time.'}
              </span>
              <a
                href="tel:1930"
                style={{
                  background: '#16233F',
                  color: '#fff',
                  padding: '3px 8px',
                  borderRadius: 6,
                  fontWeight: 700,
                  fontSize: 11,
                  whiteSpace: 'nowrap'
                }}
              >
                1930 Helpline
              </a>
            </div>
          )}

          <div className="chat-body" ref={bodyRef}>
            {messages.map((m, idx) => (
              <div key={m.messageId || idx} className={`msg ${m.sender === 'user' ? 'user' : 'bot'}`}>
                <div>{renderFormattedText(m.text)}</div>
                {m.actions?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {m.actions.map((act) => (
                      <button
                        key={act.to}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(act.to);
                        }}
                        style={{
                          background: 'var(--teal-tint)',
                          color: 'var(--teal-dark)',
                          border: '1px solid #B7DEDB',
                          borderRadius: 6,
                          padding: '5px 9px',
                          fontSize: 11.5,
                          fontWeight: 700
                        }}
                      >
                        {act.label} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {chatMode === 'ai' && (
            <>
              <div className="chat-quick">
                {copy.quick.map((q) => (
                  <button key={q} type="button" onClick={() => sendText(q)}>
                    {q}
                  </button>
                ))}
              </div>
              <div className="talk-agent-bar">
                <button type="button" onClick={handleTalkToAgent}>
                  {copy.talkToAgent}
                </button>
              </div>
            </>
          )}

          <form
            className="chat-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              sendText(input);
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={copy.placeholder}
            />
            <button type="submit" disabled={sending} aria-label="Send message">
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
