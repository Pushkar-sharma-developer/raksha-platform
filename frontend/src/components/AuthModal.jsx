import React, { useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';

export default function AuthModal({ initialPane = 'login', onClose, onSuccess }) {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const [pane, setPane] = useState(initialPane); // login | signup | otp | forgot | reset
  const [flow, setFlow] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const otpRefs = useRef([]);

  function resetOtp(hint = '') {
    setOtpDigits(['', '', '', '']);
    setDevOtpHint(hint || '');
    setError('');
  }

  function handleOtpChange(index, value) {
    const clean = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && otpRefs.current[index + 1]) {
      otpRefs.current[index + 1].focus();
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError(
        isHi
          ? 'अपना नाम, सही ईमेल और कम से कम 8 अक्षरों का पासवर्ड लिखें।'
          : 'Enter your name, a valid email, and a password of at least 8 characters.'
      );
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/signup', {
        method: 'POST',
        body: { name: name.trim(), email: email.trim(), password }
      });
      setFlow('signup');
      resetOtp(data.devOtp ? `Dev OTP: ${data.devOtp}` : '');
      setPane('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(isHi ? 'अपना ईमेल और पासवर्ड डालें।' : 'Enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password }
      });
      setFlow('login');
      resetOtp(data.devOtp ? `Dev OTP: ${data.devOtp}` : '');
      setPane('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpSubmit(e) {
    e.preventDefault();
    setError('');
    const otp = otpDigits.join('');
    if (otp.length < 4) {
      setError(isHi ? '4-अंकों का OTP डालें।' : 'Enter the 4-digit OTP code.');
      return;
    }
    setLoading(true);
    try {
      const endpoint = flow === 'signup' ? '/api/auth/signup/verify' : '/api/auth/login/verify';
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: { email: email.trim(), otp }
      });
      onSuccess({ token: data.token, name: data.name, email: data.email });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError(isHi ? 'अपना पंजीकृत ईमेल डालें।' : 'Enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() }
      });
      resetOtp(data.devOtp ? `Reset Code: ${data.devOtp}` : '');
      setPane('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setError('');
    const otp = otpDigits.join('');
    if (otp.length < 4 || newPassword.length < 8) {
      setError(isHi ? '4-अंकों का कोड और कम से कम 8 अक्षरों का नया पासवर्ड लिखें।' : 'Enter the 4-digit code and a new password (min 8 characters).');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { email: email.trim(), otp, newPassword }
      });
      setNewPassword('');
      resetOtp('');
      setPane('login');
      setError(isHi ? 'पासवर्ड अपडेट हो गया! अब आप लॉगिन कर सकते हैं।' : 'Password updated! You can log in now.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box auth-modal-box">
        <button type="button" className="modal-close" aria-label="Close auth modal" onClick={onClose}>
          ✕
        </button>

        <div className="auth-illustration">
          <div>
            <div style={{ fontFamily: 'Fraunces, serif', fontSize: 17, fontWeight: 600 }}>R.A.K.S.H.A</div>
            <span style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9FB4CE' }}>
              {isHi ? 'साइबर सहायता मंच' : 'Cyber Harassment Support'}
            </span>
          </div>

          <div className="auth-guardian">
            <div className="auth-ring" />
            <div className="auth-ring2" />
            <div className="auth-glow" />
            <div className="auth-orbit">
              <div className="auth-particle" />
            </div>
            <div className="auth-orbit o2">
              <div className="auth-particle" />
            </div>
            <svg className="auth-shield" viewBox="0 0 100 100" fill="none">
              <defs>
                <linearGradient id="authShieldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#12A3A1" />
                  <stop offset="100%" stopColor="#0A5C5B" />
                </linearGradient>
              </defs>
              <path
                d="M50 6 L89 21 V50 C89 76 71 91 50 99 C29 91 11 76 11 50 V21 Z"
                fill="url(#authShieldGrad)"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1.5"
              />
              <path
                d="M33 51 L45 63 L69 36"
                stroke="#fff"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </div>

          <div style={{ textAlign: 'center' }}>
            <h3 style={{ fontSize: 17, color: '#fff', margin: '0 0 6px' }}>
              {isHi ? 'आप यहाँ पूरी तरह सुरक्षित हैं।' : "You're safe here."}
            </h3>
            <p style={{ fontSize: 12, color: '#B9C6DA', margin: 0 }}>
              {isHi
                ? 'आप बिना लॉगिन के भी अपनी पहचान छिपाकर शिकायत दर्ज और ट्रैक कर सकते हैं।'
                : 'Note: You can also file and track complaints without logging in.'}
            </p>
          </div>
        </div>

        <div className="auth-form-wrap">
          {error && (
            <div className="alert-banner" style={{ marginBottom: 14, padding: '10px 12px', fontSize: 12.5 }}>
              {error}
            </div>
          )}

          {pane === 'login' && (
            <form onSubmit={handleLogin}>
              <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{isHi ? 'लॉगिन करें' : 'Log in'}</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 18px' }}>
                {isHi ? 'अपना पंजीकृत ईमेल और पासवर्ड दर्ज करें।' : 'Enter your registered email and password.'}
              </p>
              <div className="field">
                <label>{isHi ? 'ईमेल पता' : 'Email address'}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" required />
              </div>
              <div className="field">
                <label>{isHi ? 'पासवर्ड' : 'Password'}</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isHi ? 'आपका पासवर्ड' : 'Your password'} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? (isHi ? 'OTP भेजा जा रहा है...' : 'Sending OTP...') : (isHi ? 'आगे बढ़ें' : 'Continue')}
              </button>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 14 }}>
                {isHi ? 'नए उपयोगकर्ता हैं?' : 'New here?'}{' '}
                <button type="button" onClick={() => { setError(''); setPane('signup'); }} style={{ background: 'none', border: 'none', color: 'var(--teal-dark)', fontWeight: 700, padding: 0 }}>
                  {isHi ? 'नया अकाउंट बनाएं' : 'Create an account'}
                </button>
              </p>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
                {isHi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}{' '}
                <button type="button" onClick={() => { setError(''); setPane('forgot'); }} style={{ background: 'none', border: 'none', color: 'var(--teal-dark)', fontWeight: 700, padding: 0 }}>
                  {isHi ? 'रीसेट करें' : 'Reset it'}
                </button>
              </p>
            </form>
          )}

          {pane === 'signup' && (
            <form onSubmit={handleSignup}>
              <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{isHi ? 'अकाउंट बनाएं' : 'Create account'}</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 18px' }}>
                {isHi ? 'डैशबोर्ड सहेजने के लिए OTP से सत्यापित करें।' : 'Optional — verify via OTP for a saved dashboard.'}
              </p>
              <div className="field">
                <label>{isHi ? 'नाम / उपनाम' : 'Display name'}</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={isHi ? 'नाम या उपनाम' : 'Name or alias'} required />
              </div>
              <div className="field">
                <label>{isHi ? 'ईमेल पता' : 'Email address'}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" required />
              </div>
              <div className="field">
                <label>{isHi ? 'पासवर्ड बनाएं (न्यूनतम 8 अक्षर)' : 'Create password (min 8 characters)'}</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isHi ? 'मजबूत पासवर्ड चुनें' : 'Choose a strong password'} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? (isHi ? 'OTP भेजा जा रहा है...' : 'Sending OTP...') : (isHi ? 'OTP भेजें' : 'Send OTP')}
              </button>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 14 }}>
                {isHi ? 'पहले से अकाउंट है?' : 'Already have an account?'}{' '}
                <button type="button" onClick={() => { setError(''); setPane('login'); }} style={{ background: 'none', border: 'none', color: 'var(--teal-dark)', fontWeight: 700, padding: 0 }}>
                  {isHi ? 'लॉगिन करें' : 'Log in'}
                </button>
              </p>
            </form>
          )}

          {pane === 'otp' && (
            <form onSubmit={handleOtpSubmit}>
              <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{isHi ? 'OTP सत्यापित करें' : 'Verify OTP'}</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 14px' }}>
                {isHi ? <><strong>{email}</strong> पर भेजा गया 4-अंकों का कोड डालें</> : <>Enter the 4-digit code sent to <strong>{email}</strong></>}
              </p>
              {devOtpHint && (
                <div className="safety-banner" style={{ padding: '10px 12px', fontSize: 12.5, marginBottom: 12 }}>
                  {devOtpHint}
                </div>
              )}
              <div className="otp-boxes">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpRefs.current[idx] = el)}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                  />
                ))}
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? (isHi ? 'सत्यापित हो रहा है...' : 'Verifying...') : (isHi ? 'सत्यापित करें और आगे बढ़ें' : 'Verify & Continue')}
              </button>
            </form>
          )}

          {pane === 'forgot' && (
            <form onSubmit={handleForgot}>
              <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{isHi ? 'पासवर्ड रीसेट करें' : 'Reset password'}</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 18px' }}>
                {isHi ? 'अपना पंजीकृत ईमेल डालें — हम 4-अंकों का कोड भेजेंगे।' : "Enter your registered email — we'll send a 4-digit reset code."}
              </p>
              <div className="field">
                <label>{isHi ? 'ईमेल पता' : 'Email address'}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? (isHi ? 'भेजा जा रहा है...' : 'Sending...') : (isHi ? 'रीसेट कोड भेजें' : 'Send Reset Code')}
              </button>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginTop: 14 }}>
                {isHi ? 'याद आ गया?' : 'Remembered it?'}{' '}
                <button type="button" onClick={() => { setError(''); setPane('login'); }} style={{ background: 'none', border: 'none', color: 'var(--teal-dark)', fontWeight: 700, padding: 0 }}>
                  {isHi ? 'लॉगिन पर लौटें' : 'Back to Login'}
                </button>
              </p>
            </form>
          )}

          {pane === 'reset' && (
            <form onSubmit={handleReset}>
              <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{isHi ? 'नया पासवर्ड सेट करें' : 'Set a new password'}</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 14px' }}>
                {isHi ? <><strong>{email}</strong> पर भेजा गया 4-अंकों का कोड डालें</> : <>Enter the 4-digit code sent to <strong>{email}</strong></>}
              </p>
              {devOtpHint && (
                <div className="safety-banner" style={{ padding: '10px 12px', fontSize: 12.5, marginBottom: 12 }}>
                  {devOtpHint}
                </div>
              )}
              <div className="otp-boxes">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpRefs.current[idx] = el)}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                  />
                ))}
              </div>
              <div className="field">
                <label>{isHi ? 'नया पासवर्ड' : 'New password'}</label>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={isHi ? 'न्यूनतम 8 अक्षर' : 'Minimum 8 characters'} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                {loading ? (isHi ? 'अपडेट हो रहा है...' : 'Updating...') : (isHi ? 'पासवर्ड रीसेट करें' : 'Reset Password')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
