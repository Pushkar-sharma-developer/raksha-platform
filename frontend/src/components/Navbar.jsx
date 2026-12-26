import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export default function Navbar({ user, onOpenAuth, onLogout }) {
  const { language, setLanguage, t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [chipOpen, setChipOpen] = useState(false);
  const chipRef = useRef(null);
  const moreRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleOutside(e) {
      if (chipRef.current && !chipRef.current.contains(e.target)) {
        setChipOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    }
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, []);

  const primaryItems = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/file', label: t.nav.file },
    { to: '/takedown', label: t.nav.takedown },
    { to: '/track', label: t.nav.track },
    { to: '/helplines', label: t.nav.helplines },
    { to: '/guides', label: t.nav.guides },
    { to: '/support', label: t.nav.support }
  ];

  const moreItems = [
    { to: '/dashboard', label: t.nav.dashboard },
    { to: '/team', label: t.nav.team },
    { to: '/associates', label: t.nav.associates },
    { to: '/agent', label: t.nav.agent },
    { to: '/admin', label: t.nav.admin },
    { to: '/legal', label: t.nav.legal }
  ];

  function initials(name) {
    if (!name) return '?';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
          <button
            type="button"
            className="hamburger-btn"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
            <svg width="30" height="30" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <path d="M20 3 L34 9 V19 C34 28 28 34.5 20 37 C12 34.5 6 28 6 19 V9 Z" fill="#0E7C7B" />
              <path d="M20 3 L34 9 V19 C34 28 28 34.5 20 37" fill="#0A5C5B" />
              <path
                d="M13 20.5 L18 25.5 L27.5 15"
                stroke="#fff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
            <div>
              <div className="brand-name">R.A.K.S.H.A</div>
              <div className="brand-tag">{t.brandTag}</div>
            </div>
          </Link>
        </div>

        <nav className={`tabs ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
          {primaryItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'active' : '')}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}

          {/* Desktop "More" dropdown */}
          <div className="nav-more-wrap" ref={moreRef}>
            <button
              type="button"
              className="nav-more-btn"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
            >
              <span>{t.nav.more}</span>
              <ChevronDown size={14} />
            </button>
            {moreOpen && (
              <div className="nav-more-menu">
                {moreItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={() => {
                      setMoreOpen(false);
                      setMenuOpen(false);
                    }}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          {/* Mobile flat links for the remaining routes */}
          <div className="mobile-extra-links">
            {moreItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => (isActive ? 'active' : '')}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="topbar-right">
          <select
            className="lang-select"
            aria-label="Choose language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">EN</option>
            <option value="hi">हिन्दी</option>
            <option value="hinglish">Hinglish</option>
          </select>

          {user?.authenticated ? (
            <div className="user-chip" ref={chipRef}>
              <button
                type="button"
                className="user-chip-btn"
                onClick={() => setChipOpen((v) => !v)}
              >
                <span className="user-chip-avatar">{initials(user.name)}</span>
                <span>{user.name || 'Account'}</span>
              </button>
              {chipOpen && (
                <div className="user-chip-menu">
                  <button
                    type="button"
                    onClick={() => {
                      setChipOpen(false);
                      navigate('/dashboard');
                    }}
                  >
                    {t.nav.dashboard}
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      setChipOpen(false);
                      onLogout();
                      navigate('/');
                    }}
                  >
                    {t.auth.logout}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button type="button" className="auth-btn" onClick={() => onOpenAuth('login')}>
              <span className="auth-btn-full">{t.auth.loginBtn}</span>
              <span className="auth-btn-short">{t.auth.loginShort}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
