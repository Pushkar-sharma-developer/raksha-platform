import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, FileDown, Share2 } from 'lucide-react';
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
  const [posterBusy, setPosterBusy] = useState(false);

  const posterSiteUrl = 'https://raksha.website/?utm_source=hostel_qr&utm_medium=poster';

  useEffect(() => {
    QRCode.toDataURL(UPI_URI, { width: 190, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
    QRCode.toDataURL(posterSiteUrl, { width: 360, margin: 1 })
      .then(setSiteQrDataUrl)
      .catch(() => {});
  }, []);

  function downloadQrPng() {
    if (!siteQrDataUrl) return;
    const link = document.createElement('a');
    link.href = siteQrDataUrl;
    link.download = 'raksha-website-qr.png';
    link.click();
  }

  async function downloadA4PosterPdf() {
    if (!siteQrDataUrl || posterBusy) return;
    setPosterBusy(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const W = 210;

      // Clean Navy Header
      doc.setFillColor(18, 30, 56);
      doc.rect(0, 0, W, 48, 'F');
      doc.setFillColor(14, 124, 123);
      doc.rect(0, 48, W, 3, 'F');

      doc.setTextColor(143, 212, 200);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('CONFIDENTIAL CYBER HELP  |  FREE SERVICE  |  INDIA', W / 2, 16, { align: 'center' });

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(28);
      doc.text('R.A.K.S.H.A', W / 2, 30, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.text('Reporting Assistance for Kids, Survivors, Harassment & Abuse', W / 2, 39, { align: 'center' });

      // Main Headline
      doc.setTextColor(18, 30, 56);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(21);
      doc.text('Online Blackmail ya Photo Leak ki Dhamki?', W / 2, 70, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(13);
      doc.setTextColor(55, 65, 81);
      doc.text('Darro mat. Galti aapki nahi hai. Chup mat raho.', W / 2, 80, { align: 'center' });

      // Bullet guidance box
      doc.setFillColor(246, 248, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(20, 92, 170, 52, 3, 3, 'FD');

      doc.setTextColor(18, 30, 56);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Important Immediate Steps:', 28, 104);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(31, 41, 55);
      doc.text('1. Never pay the blackmailer - payment does not stop demands.', 28, 114);
      doc.text('2. Do NOT delete chats, call logs, or account links (preserve proof).', 28, 123);
      doc.text('3. Hide your real name if needed - talk in Hindi, English, or Hinglish.', 28, 132);
      doc.text('4. Female agent option & StopNCII photo takedown guidance available.', 28, 141);

      // QR Centerpiece
      doc.setDrawColor(14, 124, 123);
      doc.setLineWidth(0.6);
      doc.roundedRect(62, 155, 86, 98, 4, 4, 'S');
      doc.addImage(siteQrDataUrl, 'PNG', 73, 163, 64, 64);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(14, 124, 123);
      doc.text('SCAN OR VISIT:', W / 2, 236, { align: 'center' });
      doc.setFontSize(15);
      doc.setTextColor(18, 30, 56);
      doc.text('raksha.website', W / 2, 245, { align: 'center' });

      // Emergency Helpline Footer Band
      doc.setFillColor(217, 166, 65);
      doc.roundedRect(20, 263, 170, 20, 3, 3, 'F');
      doc.setTextColor(58, 44, 12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('National Cyber Helpline: 1930   |   Emergency: 112   |   cybercrime.gov.in', W / 2, 275.5, { align: 'center' });

      doc.save('RAKSHA-Hostel-Campus-Awareness-Poster.pdf');
    } finally {
      setPosterBusy(false);
    }
  }

  function copy(key, text) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  }

  const whatsappShareText =
    language === 'hi'
      ? 'अगर कोई आपको ऑनलाइन ब्लैकमेल कर रहा है, प्राइवेट फ़ोटो लीक करने की धमकी दे रहा है या साइबर उत्पीड़न हो रहा है — आप अकेले नहीं हैं।\n\nR.A.K.S.H.A एक बिल्कुल मुफ़्त और गोपनीय सहायता प्लेटफ़ॉर्म है जहाँ आप हिंदी/अंग्रेज़ी में प्रशिक्षित एजेंट से मदद ले सकते हैं: https://raksha.website/?utm_source=whatsapp_share\nआपातकालीन साइबर हेल्पलाइन: 1930'
      : 'Agar koi aapko online blackmail kar raha hai, private photos leak karne ki dhamki de raha hai, ya cyber harassment ho raha hai — aap akele nahi ho.\n\nR.A.K.S.H.A ek bilkul FREE aur confidential platform hai jahan aap bina dar ke Hindi/English/Hinglish mein trained agents se madad le sakte ho: https://raksha.website/?utm_source=whatsapp_share\nNational Cyber Helpline: 1930';

  const instagramBioText =
    'Free & confidential help against cyber blackmail, leaked/morphed photos & online harassment in India (Hindi/English/Hinglish). Talk to trained agents: https://raksha.website/?utm_source=ig_share';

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
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '10px 0 0', lineHeight: 1.5 }}>
              {isHi
                ? 'नोट: यह स्वैच्छिक व्यक्तिगत सहयोग है (संस्थापक होस्टिंग व टूल खर्च हेतु; 80G कर-छूट लागू नहीं)। संस्थागत/CSR साझेदारी के लिए अलग अनुबंध होता है।'
                : 'Note: Voluntary personal contribution toward hosting/API costs (non-80G tax-exempt; CSR/NGO grants require separate institutional onboarding).'}
            </p>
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
              <div style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
                  <img src={siteQrDataUrl} alt="raksha.website QR code" style={{ width: 84, height: 84, borderRadius: 6 }} />
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    <strong style={{ color: 'var(--navy)', display: 'block', marginBottom: 2 }}>
                      {isHi ? 'कॉलेज / हॉस्टल नोटिसबोर्ड के लिए QR और पोस्टर' : 'Print QR or A4 Poster for College / Hostel Noticeboards'}
                    </strong>
                    {isHi
                      ? 'यह QR कोड (raksha.website) और मुफ़्त A4 पोस्टर छात्रावास, स्कूल और कॉलेजों में जागरूकता के लिए प्रिंट करें।'
                      : "Download high-res QR or printable A4 awareness poster for girls' hostels, campus wellness rooms, and awareness drives."}
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="btn btn-outline" style={{ fontSize: 12.5, padding: '6px 12px' }} onClick={downloadQrPng}>
                    <Download size={14} /> {isHi ? 'QR PNG डाउनलोड करें' : 'Download QR PNG'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12.5, padding: '6px 12px' }}
                    onClick={downloadA4PosterPdf}
                    disabled={posterBusy}
                  >
                    <FileDown size={14} /> {posterBusy ? (isHi ? 'बन रहा है...' : 'Generating...') : isHi ? 'A4 पोस्टर PDF डाउनलोड करें' : 'Download A4 Poster PDF'}
                  </button>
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
