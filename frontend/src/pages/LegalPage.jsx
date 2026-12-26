import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

export default function LegalPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).legal;
  const isHi = language === 'hi';

  return (
    <div className="article-container">
      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
        <Link to="/" style={{ textDecoration: 'underline' }}>{isHi ? 'होम' : 'Home'}</Link> / {isHi ? 'कानूनी और विश्वास' : 'Legal & Trust'}
      </div>
      <span className="eyebrow-dark">{c.eyebrow}</span>
      <h1 style={{ fontSize: 30, margin: '4px 0 10px', color: 'var(--navy)' }}>{c.title}</h1>
      <p style={{ fontSize: 15.5, color: 'var(--text-muted)', margin: '0 0 20px' }}>
        {isHi ? 'सरल और स्पष्ट भाषा में लिखित — R.A.K.S.H.A पर आपकी सुरक्षा और गोपनीयता सर्वोपरि है।' : 'Written in plain language on purpose. Safety and legality come first at R.A.K.S.H.A.'}
      </p>

      <div className="safety-banner" style={{ marginBottom: 22 }}>
        <ShieldCheck size={18} style={{ flex: 'none' }} />
        <div>
          <strong>{c.subtitle}</strong>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 30 }}>
        <a href="#disclaimer" className="btn btn-outline" style={{ padding: '7px 14px', fontSize: 13 }}>{isHi ? 'अस्वीकरण (Disclaimer)' : 'Disclaimer'}</a>
        <a href="#charter" className="btn btn-outline" style={{ padding: '7px 14px', fontSize: 13 }}>{isHi ? 'सुरक्षित मीडिया नीति' : 'Legal-Safe Media Charter'}</a>
        <a href="#privacy" className="btn btn-outline" style={{ padding: '7px 14px', fontSize: 13 }}>{isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}</a>
        <a href="#terms" className="btn btn-outline" style={{ padding: '7px 14px', fontSize: 13 }}>{isHi ? 'सेवा की शर्तें' : 'Terms of Service'}</a>
      </div>

      {isHi ? (
        <>
          <section id="disclaimer" style={{ marginBottom: 30 }}>
            <h2 style={{ color: 'var(--navy)' }}>1. अस्वीकरण — R.A.K.S.H.A क्या है और क्या नहीं</h2>
            <p>
              <strong>R.A.K.S.H.A एक मुफ़्त पीड़ित-सहायता, मार्गदर्शन और दस्तावेज़ सहायता मंच है। यह कोई लॉ फ़र्म, पुलिस एजेंसी या सरकारी संस्था नहीं है।</strong> हम राष्ट्रीय साइबर क्राइम पोर्टल (cybercrime.gov.in) या गृह मंत्रालय से संबद्ध नहीं हैं।
            </p>
            <p>
              हमारे प्रशिक्षित और शिक्षित मानव एजेंट पीड़ितों को कानूनी विकल्प समझने, शिकायत ड्राफ्ट तैयार करने और सुरक्षित रूप से रिपोर्ट दर्ज करने में मदद करते हैं। यदि आप किसी तत्काल शारीरिक खतरे में हैं, तो तुरंत <strong>112</strong> पर कॉल करें।
            </p>
          </section>

          <section id="charter" style={{ marginBottom: 30, paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>2. सुरक्षित मीडिया नीति (IT Act और POCSO अनुपालन)</h2>
            <p>
              भारत के IT Act (धारा 66E, 67, 67A) और POCSO कानून के अनुसार निजी/आपत्तिजनक छवियों को संग्रहीत या प्रसारित करना गंभीर गोपनीयता व कानूनी जोखिम है। इसलिए:
            </p>
            <ul>
              <li>R.A.K.S.H.A अपने सर्वर पर <strong>कच्ची न्यूड या निजी तस्वीरें/वीडियो कभी स्वीकार या स्टोर नहीं करता।</strong></li>
              <li>इसके बजाय हम पीड़ितों को <strong>StopNCII.org</strong> (18+) और <strong>TakeItDown.ncmec.org</strong> (18 से कम) का उपयोग करना सिखाते हैं, जहाँ फ़ोटो अपलोड हुए बिना आपके ही फ़ोन में सुरक्षित हैश बनता है।</li>
              <li>शिकायत के लिए केवल धमकी भरी चैट, कॉल लॉग या संदिग्ध प्रोफ़ाइल के स्क्रीनशॉट लिए जाते हैं ताकि एजेंट्स तुरंत कानूनी कार्रवाई में मदद कर सकें।</li>
            </ul>
          </section>

          <section id="privacy" style={{ marginBottom: 30, paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>3. गोपनीयता नीति और डेटा सुरक्षा</h2>
            <ul>
              <li><strong>आपका डेटा हमारे पास सुरक्षित है और इसका उपयोग केवल आपकी शिकायत के लिए किया जाता है।</strong></li>
              <li><strong>निःशुल्क सेवा और कोई SMS OTP नहीं:</strong> R.A.K.S.H.A केवल मुफ़्त (₹0) फ्री-टियर सेवाओं का उपयोग करता है (कोई क्रेडिट कार्ड या पेड सेवा नहीं)। SMS OTP का उपयोग नहीं किया जाता — जब तक आप ईमेल या Instagram से सत्यापन न करें, फ़ोन नंबर "Unverified" के रूप में सहेजा जाता है।</li>
              <li><strong>नाम छिपाने की सुविधा:</strong> आप बिना अकाउंट बनाए भी शिकायत दर्ज कर सकती हैं और अपना नाम व पहचान गुप्त रख सकती हैं (केवल संपर्क माध्यम लिया जाता है ताकि हमारी टीम ज़रूरत पड़ने पर आपसे जल्दी संपर्क कर सके)।</li>
              <li><strong>स्वयं डेटा हटाने का अधिकार:</strong> आप Track Case पेज से Reference ID + PIN द्वारा कभी भी अपना पूरा केस स्थायी रूप से डिलीट कर सकती हैं।</li>
              <li><strong>लोकेशन व सुरक्षा:</strong> बिना आपकी स्पष्ट अनुमति के लोकेशन नहीं ली जाती और न ही रॉ IP पता सेव किया जाता है।</li>
            </ul>
          </section>

          <section id="terms" style={{ paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>4. सेवा की शर्तें</h2>
            <p>R.A.K.S.H.A पूरी तरह मुफ़्त है। उपयोगकर्ता इस मंच का उपयोग किसी को परेशान करने या झूठी शिकायत करने के लिए न करें। यह मंच भारत के कानूनों के अधीन है। अंतिम अपडेट: 2026।</p>
          </section>
        </>
      ) : (
        <>
          <section id="disclaimer" style={{ marginBottom: 30 }}>
            <h2 style={{ color: 'var(--navy)' }}>1. Disclaimer — What R.A.K.S.H.A Is and Is Not</h2>
            <p>
              <strong>R.A.K.S.H.A is a free victim-support, guidance, and complaint assistance platform. It is not a law firm, not a government body, and not a police or law enforcement agency.</strong> We are not affiliated with the National Cyber Crime Reporting Portal (cybercrime.gov.in) or the Ministry of Home Affairs.
            </p>
            <p>
              Our trained human agents help survivors understand their options, prepare structured complaints and platform takedown notices, and navigate cyber crime reporting safely. If you are in immediate physical danger, <strong>call 112</strong> immediately.
            </p>
          </section>

          <section id="charter" style={{ marginBottom: 30, paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>2. Legal-Safe Intimate Media Policy (IT Act &amp; POCSO Compliance)</h2>
            <p>
              Under India’s Information Technology Act (Sections 66E, 67, 67A) and the POCSO Act (for minors under 18), storing or transmitting raw non-consensual intimate or explicit images poses severe privacy and legal risks. Therefore:
            </p>
            <ul>
              <li>R.A.K.S.H.A <strong>never collects, stores, or accepts raw nude or intimate photos/videos</strong> on its servers.</li>
              <li>Instead, we guide survivors to <strong>StopNCII.org</strong> (18+) and <strong>TakeItDown.ncmec.org</strong> (under 18), where images are hashed privately inside the survivor’s own device without ever being uploaded.</li>
              <li>For complaint review, survivors share only threat chat, call log, or suspect profile screenshots along with handles and details so our agents can assist quickly and legally.</li>
            </ul>
          </section>

          <section id="privacy" style={{ marginBottom: 30, paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>3. Privacy Policy &amp; Data Safety</h2>
            <ul>
              <li><strong>Your data is safe with us and is used only for your complaint.</strong></li>
              <li><strong>Zero Paid Services &amp; No SMS OTP:</strong> R.A.K.S.H.A operates strictly on free tiers with no credit card attached and stops automatically if daily free limits are reached. No SMS OTP is used; phone numbers are stored as <strong>Unverified</strong> unless verified via Email or Instagram.</li>
              <li><strong>Hide Name Option:</strong> You can hide your name and personal identity when filing, while sharing one contact source so our trained agents can reach out quickly if more information is needed.</li>
              <li><strong>No Unconsented Geolocation &amp; No Stored Raw IPs:</strong> Browser GPS is never requested unless you explicitly click &quot;Allow&quot; on the optional consent banner. Visit metrics do not store raw IP addresses.</li>
              <li><strong>Self-Serve Data Deletion:</strong> You can permanently delete any case anytime on the Track Case page (using your Ref ID + PIN), or permanently delete your entire account &amp; cases from My Dashboard.</li>
            </ul>
          </section>

          <section id="terms" style={{ paddingTop: 22, borderTop: '1px solid var(--border)' }}>
            <h2 style={{ color: 'var(--navy)' }}>4. Terms of Service</h2>
            <p>R.A.K.S.H.A is provided free of charge. Users agree not to submit knowingly fabricated reports or misuse the platform to harass anyone. Governed by the laws of India. Last updated: 2026.</p>
          </section>
        </>
      )}
    </div>
  );
}
