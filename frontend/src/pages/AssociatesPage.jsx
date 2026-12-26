import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { safeExternalUrl } from '../lib/security';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

const TIER_STYLES = {
  Gold: { bg: '#FFF3D6', color: '#8A6100' },
  Silver: { bg: '#EEF1F4', color: '#556070' },
  Bronze: { bg: '#F5E3D6', color: '#8A4B1E' },
  Partner: { bg: '#E1F0EF', color: '#0A5C5B' }
};

export default function AssociatesPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).associates;
  const isHi = language === 'hi';

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/api/associates')
      .then((data) => setList(Array.isArray(data) ? data : []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="page-container">
      <section className="section">
        <div className="section-head">
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 36 }}>
            {isHi ? 'पार्टनर्स लोड हो रहे हैं...' : 'Loading partners...'}
          </div>
        ) : list.length === 0 ? (
          <div className="card" style={{ marginBottom: 24 }}>
            <h3 style={{ margin: '0 0 8px', color: 'var(--navy)' }}>
              {isHi ? '₹0 खर्च में R.A.K.S.H.A के साथ जुड़ें' : 'Partner with R.A.K.S.H.A at ₹0 Cost'}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-muted)' }}>
              {isHi
                ? 'कॉलेज NSS/NCC क्लब, महिला सुरक्षा सेल और युवा समुदाय कैंपस व जिलों में जागरूकता फैलाने के लिए हमसे जुड़ सकते हैं।'
                : "College NSS/NCC clubs, women's safety cells, legal aid societies, and youth communities can partner with us to spread awareness across campuses and districts."}
            </p>
            <a className="btn btn-primary" href="mailto:raksha.india.support@gmail.com?subject=R.A.K.S.H.A%20Campus%20/%20NGO%20Partnership">
              {isHi ? 'पार्टनर / कैंपस एंबेसडर बनें' : 'Become a Partner / Campus Ambassador'}
            </a>
          </div>
        ) : (
          <div className="grid-3">
            {list.map((a) => {
              const tier = TIER_STYLES[a.tier] || TIER_STYLES.Partner;
              const logo = a.logoUrl && (a.logoUrl.startsWith('data:image/') ? a.logoUrl : safeExternalUrl(a.logoUrl));
              const site = safeExternalUrl(a.websiteUrl);
              return (
                <div className="card card-hover" key={a._id} style={{ textAlign: 'center' }}>
                  {logo ? (
                    <img
                      src={logo}
                      alt={a.name}
                      style={{ width: 56, height: 56, borderRadius: 12, objectFit: 'cover', margin: '0 auto 12px' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 12,
                        background: 'var(--navy)',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: 'Fraunces, serif',
                        fontWeight: 700,
                        fontSize: 18,
                        margin: '0 auto 12px'
                      }}
                    >
                      {(a.name || '?').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: 10.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      padding: '3px 10px',
                      borderRadius: 10,
                      background: tier.bg,
                      color: tier.color,
                      marginBottom: 8
                    }}
                  >
                    {a.tier || 'Partner'}
                  </span>
                  <h3 style={{ fontSize: 16, margin: '0 0 6px', color: 'var(--navy)' }}>{a.name}</h3>
                  <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>{a.description}</p>
                  {site && (
                    <a href={site} target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{ fontSize: 12.5, padding: '7px 12px' }}>
                      {isHi ? 'वेबसाइट देखें' : 'Visit Website'} <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
