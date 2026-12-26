import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Share2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

const UPI_ID = 'founderpushkarsharma@fam';
const UPI_URI = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('R.A.K.S.H.A')}&cu=INR`;

export default function SupportPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).support;
  const isHi = language === 'hi';

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [siteQrDataUrl, setSiteQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    QRCode.toDataURL(UPI_URI, { width: 190, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
    QRCode.toDataURL('https://raksha.website', { width: 170, margin: 1 })
      .then(setSiteQrDataUrl)
      .catch(() => {});
  }, []);

  function copy(key, text) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  }

  const whatsappShareText =
    'Agar koi aapko online blackmail kar raha hai, private photos leak karne ki dhamki de raha hai, ya cyber harassment ho raha hai — aap akele nahi ho.\n\nR.A.K.S.H.A ek bilkul FREE aur confidential platform hai jahan aap bina dar ke Hindi/English/Hinglish mein trained agents se madad le sakte ho: https://raksha.website';

  const instagramBioText =
    'Free & confidential help against cyber blackmail, leaked/morphed photos & online harassment in India (Hindi/English). Talk to our trained agents: https://raksha.website';

  return (
    <div className="page-container">
      <section className="section">
        <div
          style={{
            background: 'linear-gradient(135deg, var(--gold-dark), var(--gold))',
            color: '#3A2C0C',
            borderRadius: 18,
            padding: '40px 26px',
            marginBottom: 30,
            textAlign: 'center'
          }}
        >
          <h1 style={{ margin: '0 0 10px', color: '#3A2C0C' }}>{c.heroTitle}</h1>
          <p style={{ margin: '0 auto 18px', maxWidth: 640 }}>{c.heroDesc}</p>
          <a href="#upiBox" className="btn" style={{ background: 'var(--navy)', color: '#fff' }}>
            {isHi ? 'UPI से सहयोग करें ↓' : 'Support via UPI ↓'}
          </a>
        </div>

        <div className="grid-2" style={{ alignItems: 'start', marginBottom: 34 }}>
          <div id="upiBox" className="card" style={{ textAlign: 'center' }}>
            <h2 style={{ color: 'var(--navy)', fontSize: 19, margin: '0 0 4px' }}>{c.upiTitle}</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '0 0 16px' }}>
              {isHi
                ? 'GPay, PhonePe, Paytm या किसी भी UPI ऐप से स्कैन करें।'
                : 'Scan with GPay, PhonePe, Paytm, Navi, or any UPI app.'}
            </p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="R.A.K.S.H.A UPI QR Code"
                style={{ width: 180, height: 180, margin: '0 auto 14px', borderRadius: 8 }}
              />
            )}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                background: '#F6F7F9',
                borderRadius: 8,
                padding: '10px 14px',
                marginBottom: 12
              }}
            >
              <span className="mono" style={{ fontSize: 13.5, color: 'var(--navy)' }}>
                {UPI_ID}
              </span>
              <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => copy('upi', UPI_ID)}>
                {copiedKey === 'upi' ? (isHi ? 'कॉपी हो गया!' : 'Copied!') : isHi ? 'कॉपी' : 'Copy'}
              </button>
            </div>
            <a href={UPI_URI} className="btn btn-primary" style={{ width: '100%' }}>
              {isHi ? 'UPI ऐप से भुगतान करें' : 'Pay via UPI App'}
            </a>
          </div>

          <div className="card">
            <span className="eyebrow-dark">{c.shareEyebrow}</span>
            <h2 style={{ color: 'var(--navy)', fontSize: 19, margin: '0 0 8px' }}>{c.shareTitle}</h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 16px' }}>
              {isHi
                ? 'आपका एक WhatsApp शेयर या हॉस्टल नोटिसबोर्ड QR किसी ज़रूरतमंद की मदद कर सकता है।'
                : 'One WhatsApp forward or college noticeboard QR code can reach someone silently suffering from blackmail right now.'}
            </p>

            <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(whatsappShareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                <Share2 size={15} /> {isHi ? 'WhatsApp पर शेयर करें' : 'Share Helpline Message on WhatsApp'}
              </a>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => copy('ig', instagramBioText)}
              >
                <Copy size={15} /> {copiedKey === 'ig' ? 'Copied Caption!' : isHi ? 'Instagram कैप्शन कॉपी करें' : 'Copy Instagram Story / Reel Caption'}
              </button>
            </div>

            {siteQrDataUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
                <img src={siteQrDataUrl} alt="raksha.website QR code" style={{ width: 78, height: 78, borderRadius: 6 }} />
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  <strong style={{ color: 'var(--navy)', display: 'block' }}>
                    {isHi ? 'कॉलेज / हॉस्टल नोटिसबोर्ड के लिए QR प्रिंट करें' : 'Print for College / Hostel Noticeboards'}
                  </strong>
                  {isHi
                    ? 'यह QR कोड (raksha.website) छात्रावास और कॉलेजों में जागरूकता के लिए लगाएं।'
                    : "Save this QR code (raksha.website) for girls' hostels, campus wellness rooms, and awareness drives."}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: 24 }}>
          {[
            [isHi ? 'समर्थक' : 'Supporter', '₹199', isHi ? 'एक दिन की सुरक्षित होस्टिंग और अलर्ट का खर्च।' : 'Covers one day of secure hosting and email alerts.'],
            [isHi ? 'रक्षक' : 'Champion', '₹999', isHi ? 'एक सप्ताह के एजेंट सहायता टूल्स का खर्च।' : 'Supports a week of survivor outreach and agent support tools.'],
            [isHi ? 'संरक्षक' : 'Guardian', '₹4,999', isHi ? 'एक महीने के सर्वर व डेटाबेस का खर्च।' : 'Funds a month of OTP, database & portal infrastructure.']
          ].map(([tier, amt, desc]) => (
            <div className="card card-hover" key={tier} style={{ textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tier}</div>
              <div className="display" style={{ fontSize: 28, color: 'var(--navy)', margin: '6px 0' }}>{amt}</div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>{desc}</p>
            </div>
          ))}
        </div>

        <div className="grid-3">
          {[
            ['40%', isHi ? 'सर्वर, AI व डेटाबेस होस्टिंग' : 'Server, AI & database hosting'],
            ['35%', isHi ? 'केस समीक्षा व सहायता एजेंट टूल्स' : 'Case review & support agent tools'],
            ['25%', isHi ? 'मुफ़्त जागरूकता अभियान' : 'Free campus & awareness outreach']
          ].map(([pct, label]) => (
            <div className="card" key={label} style={{ textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--teal-dark)' }}>{pct}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{label}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
