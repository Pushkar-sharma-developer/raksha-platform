import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

export default function Footer() {
  const { language, t } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).footer;

  return (
    <>
      <section className="contact-section">
        <div className="contact-inner">
          <h3>{c.connectTitle}</h3>
          <p className="sub">{c.connectSub}</p>
          <div className="contact-links">
            <a className="contact-link" href="mailto:raksha.india.support@gmail.com">
              <span className="ic">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M4 6H20V18H4V6Z" stroke="#fff" strokeWidth="1.6" />
                  <path d="M4 6L12 13L20 6" stroke="#fff" strokeWidth="1.6" />
                </svg>
              </span>
              Email
            </a>
            <a
              className="contact-link"
              href="https://whatsapp.com/channel/0029VbCx2K2LtOj8ok0iWf3r"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="ic">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4 20L5.5 15.5C4.6 14 4 12.3 4 10.5C4 5.8 8.3 2 12.5 2C16.7 2 20 5.5 20 10C20 14.5 16.5 18 12.3 18C10.7 18 9.2 17.6 8 16.9L4 20Z"
                    stroke="#fff"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              WhatsApp
            </a>
            <a
              className="contact-link"
              href="https://t.me/raksha_ind_support"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="ic">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M21 4L2 11.5L9 13.5M21 4L17.5 20L9 13.5M21 4L9 13.5"
                    stroke="#fff"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              Telegram
            </a>
            <a
              className="contact-link"
              href="https://www.facebook.com/share/14nvBf5DEey/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="ic">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M15 4H13C11 4 10 5.5 10 7.5V10H8V13H10V20H13V13H15.5L16 10H13V8C13 7.2 13.3 6.8 14.2 6.8H16V4Z"
                    fill="#fff"
                  />
                </svg>
              </span>
              Facebook
            </a>
            <a
              className="contact-link"
              href="https://x.com/PushkarSharmaRA"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="ic">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path d="M4 4L20 20M20 4L4 20" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              X
            </a>
            <a
              className="contact-link"
              href="https://www.instagram.com/pushkar.sharma__?igsh=bGZ2NDM0czR6bjVs"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="ic">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <rect x="4" y="4" width="16" height="16" rx="5" stroke="#fff" strokeWidth="1.6" />
                  <circle cx="12" cy="12" r="3.5" stroke="#fff" strokeWidth="1.6" />
                  <circle cx="16.2" cy="7.8" r="1" fill="#fff" />
                </svg>
              </span>
              Instagram
            </a>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div>{c.tag}</div>
        <div className="fnames">Founder &amp; CEO: Pushkar Sharma (IBR Achiever) · Co-Founder: Harsh Sharma</div>
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Link to="/legal" style={{ color: '#9FB4CE', textDecoration: 'underline' }}>
            {t.nav.legal}
          </Link>
          <Link to="/support" style={{ color: '#9FB4CE', textDecoration: 'underline' }}>
            {t.nav.support}
          </Link>
          <Link to="/takedown" style={{ color: '#9FB4CE', textDecoration: 'underline' }}>
            {t.nav.takedown}
          </Link>
        </div>
      </footer>
    </>
  );
}
