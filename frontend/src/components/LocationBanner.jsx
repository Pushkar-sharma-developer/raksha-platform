import React, { useEffect, useState } from 'react';
import { apiRequest, safeLocal } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';

export default function LocationBanner() {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!safeLocal.get('raksha_location_consent_seen')) {
      setOpen(true);
    }
  }, []);

  if (!open) return null;

  function handleDeny() {
    safeLocal.set('raksha_location_consent_seen', '1');
    setOpen(false);
  }

  function handleAllow() {
    safeLocal.set('raksha_location_consent_seen', '1');
    setOpen(false);
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        apiRequest('/api/analytics/location', {
          method: 'POST',
          body: {
            consentConfirmed: true,
            purpose: 'Regional Awareness & Helpline Language Planning',
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            path: window.location.pathname
          }
        }).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  const isHi = language === 'hi';

  return (
    <div className="location-consent" role="dialog" aria-label="Optional location sharing">
      <div style={{ flex: '1 1 240px' }}>
        <strong style={{ display: 'block', fontSize: 14, marginBottom: 3 }}>
          {isHi ? 'क्षेत्रीय सहायता बेहतर बनाने में मदद करें' : 'Help improve regional R.A.K.S.H.A reach'}
        </strong>
        <span style={{ fontSize: 12, color: '#B9C6DA', lineHeight: 1.5, display: 'block' }}>
          {isHi
            ? 'वैकल्पिक: अपनी सामान्य लोकेशन साझा करें ताकि हम जान सकें किस क्षेत्र में हिंदी सहायता की अधिक ज़रूरत है। मना करने से कोई प्रभाव नहीं पड़ेगा।'
            : 'Optional: share general location once (retained max 30 days) so we know which regions need local-language support. Declining affects nothing.'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-primary" style={{ padding: '8px 14px', fontSize: 12.5 }} onClick={handleAllow}>
          {isHi ? 'अनुमति दें' : 'Allow'}
        </button>
        <button
          type="button"
          className="btn"
          style={{
            padding: '8px 14px',
            fontSize: 12.5,
            background: 'transparent',
            color: '#B9C6DA',
            border: '1px solid rgba(255,255,255,0.25)'
          }}
          onClick={handleDeny}
        >
          {isHi ? 'नहीं, धन्यवाद' : 'No thanks'}
        </button>
      </div>
    </div>
  );
}
