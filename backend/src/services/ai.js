import { env } from '../config/env.js';
import { canUseFreeTier, recordFreeTierUse, tripFreeTierLimit } from './freeTierGuard.js';

function getLanguageInstruction(lang) {
  if (lang === 'hi') {
    return 'Respond in warm, respectful, simple Hindi (Devanagari script). Keep technical legal/portal terms simple and easy to understand.';
  }
  if (lang === 'hinglish') {
    return 'Respond in warm, calm, supportive Hinglish (natural conversational Hindi written in Roman script, like an understanding elder brother or sister).';
  }
  return 'Respond in warm, calm, reassuring, plain English.';
}

function buildSystemPrompt(language) {
  return [
    'You are the R.A.K.S.H.A AI Support Assistant in India.',
    'Mission: Help victims of cyber harassment, sextortion, leaked/morphed intimate photos, stalking, or hacked accounts feel safe, never judged, and guided step-by-step.',
    getLanguageInstruction(language),
    'Core safety and legal rules:',
    '1. First reassure them: "You are not at fault, you are safe here, and you do not have to pay blackmailers or face this alone."',
    '2. NEVER ask the user to upload or send raw nude/intimate photos to R.A.K.S.H.A (only ask for chat/call/profile screenshots as proof).',
    '3. For leaked/morphed intimate photos or sextortion: immediately recommend https://stopncii.org (explain the photo stays on their phone and only a hash is created), saving chat/call/profile screenshots, blocking without paying, and filing on https://cybercrime.gov.in or calling 1930.',
    '4. Remind them R.A.K.S.H.A has trained human agents available via "Talk to Agent", and female agents can be requested on the complaint form.',
    '5. Keep answers structured, concise (under 180 words unless asked for full steps), practical, and deeply empathetic.'
  ].join('\n');
}

async function callGemini(prompt, systemPrompt, history = []) {
  if (!env.GEMINI_API_KEY || !canUseFreeTier('gemini')) return null;
  try {
    const contents = [
      ...history.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: String(m.text || '').slice(0, 800) }]
      })),
      { role: 'user', parts: [{ text: prompt }] }
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        env.GEMINI_API_KEY
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 450 }
        })
      }
    );

    if (res.status === 402 || res.status === 429) {
      tripFreeTierLimit('gemini', `http_${res.status}`);
      return null;
    }
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) recordFreeTierUse('gemini');
    return text ? text.trim() : null;
  } catch {
    return null;
  }
}

async function callGroq(prompt, systemPrompt, history = []) {
  if (!env.GROQ_API_KEY || !canUseFreeTier('groq')) return null;
  try {
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: String(m.text || '').slice(0, 800)
      })),
      { role: 'user', content: prompt }
    ];

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages,
        temperature: 0.4,
        max_tokens: 450
      })
    });

    if (res.status === 402 || res.status === 429) {
      tripFreeTierLimit('groq', `http_${res.status}`);
      return null;
    }
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (text) recordFreeTierUse('groq');
    return text ? text.trim() : null;
  } catch {
    return null;
  }
}

function detectIntent(message = '') {
  const m = message.toLowerCase();
  if (/(danger|suicide|hurt|kill|immediate|threat to life|ghar aa raha|marne|mar ja|khudkushi|emergency|112|इमरजेंसी)/.test(m)) {
    return 'emergency';
  }
  if (/(nude|nudes|photo|video|morph|deepfake|leak|viral|intimate|blackmail|sextort|dhamki|paison|paise|sex|zabardasti|majboor|blakmail|फ़ोटो|लीक|ब्लैकमेल)/.test(m)) {
    return 'ncii_sextortion';
  }
  if (/(stopncii|hash|hataye|hatao|delete|remove|takedown|uthao)/.test(m)) {
    return 'takedown';
  }
  if (/(hack|hacked|password|otp|instagram|facebook|account chori|id hack)/.test(m)) {
    return 'hacked';
  }
  if (/(anonymous|naam|name|pechan|identity|ghar wale|family|dar|scared|chup|privacy|पहचान)/.test(m)) {
    return 'anonymity';
  }
  if (/(cyber|portal|1930|complaint|file|darj|register|police|fir|शिकायत)/.test(m)) {
    return 'filing';
  }
  if (/(track|status|pin|ref|cc-)/.test(m)) {
    return 'track';
  }
  if (/(money|fraud|upi|bank|scam|paisa gaya|paise kat)/.test(m)) {
    return 'financial';
  }
  return 'general';
}

function getActionsForIntent(intent, lang) {
  if (lang === 'hi') {
    switch (intent) {
      case 'ncii_sextortion':
      case 'takedown':
        return [
          { label: 'फ़ोटो हटवाने की गाइड (StopNCII)', to: '/takedown' },
          { label: 'शिकायत दर्ज करें', to: '/file' }
        ];
      case 'hacked':
        return [
          { label: 'हैक अकाउंट गाइड', to: '/guides/instagram-account-hacked' },
          { label: 'शिकायत दर्ज करें', to: '/file' }
        ];
      case 'track':
        return [{ label: 'केस ट्रैक करें', to: '/track' }];
      case 'emergency':
        return [{ label: 'राष्ट्रीय हेल्पलाइन (1930 / 181 / 112)', to: '/helplines' }];
      default:
        return [
          { label: 'शिकायत दर्ज करें', to: '/file' },
          { label: 'फ़ोटो हटवाने का केंद्र', to: '/takedown' }
        ];
    }
  }

  switch (intent) {
    case 'ncii_sextortion':
    case 'takedown':
      return [
        { label: 'Photo Takedown & StopNCII Hub', to: '/takedown' },
        { label: 'File Confidential Case', to: '/file' }
      ];
    case 'hacked':
      return [
        { label: 'Hacked Account Guide', to: '/guides/instagram-account-hacked' },
        { label: 'File Confidential Case', to: '/file' }
      ];
    case 'track':
      return [{ label: 'Track Case with Ref ID + PIN', to: '/track' }];
    case 'emergency':
      return [{ label: 'National Helplines (1930 / 181 / 112)', to: '/helplines' }];
    default:
      return [
        { label: 'File Complaint', to: '/file' },
        { label: 'Photo Takedown Hub', to: '/takedown' }
      ];
  }
}

const FALLBACK_RESPONSES = {
  en: {
    emergency:
      'If you are in immediate physical danger, please call **112** (Police), **1930** (Cyber Crime Helpline), **181** (Women Helpline), or **14416** (24x7 counseling) right away. Tap **Talk to Agent** anytime to speak directly with a trained human agent.',
    ncii_sextortion:
      'First, take a deep breath: **you are not at fault**, and do NOT pay money or comply with blackmail. Here is what to do:\n1. **Block uploads via StopNCII.org**: Open our Takedown Hub and create a private hash on your own phone (your photo never leaves your device).\n2. **Save chat/call/profile screenshots**: Keep screenshots of threats, usernames, phone numbers, and UPI demands (never upload private nude photos here).\n3. **Submit your complaint on R.A.K.S.H.A**: You can hide your name, select a **female agent** if needed, and provide a contact source so our trained agent reaches out quickly. You can also call **1930** or visit **cybercrime.gov.in**.',
    takedown:
      'You can request removal immediately:\n• Use **StopNCII.org** for intimate photos/videos (works locally on your phone).\n• Open our **Takedown Hub** (`/takedown`) for direct official reporting links (Instagram, WhatsApp, Telegram, Google Search) and ready-made notices.',
    hacked:
      'Act fast in this order:\n1. Try "Forgot Password" first.\n2. If email/phone was changed, use the platform\'s official **"Hacked Account Recovery"** form.\n3. Warn close contacts on another app.\n4. File a complaint on R.A.K.S.H.A with screenshots and the hacked ID so our trained agent can guide you.',
    anonymity:
      'You can hide your name and personal identity details on R.A.K.S.H.A — just share one confidential contact source so our trained agents can reach you quickly, plus you can request a **female agent** if preferred.',
    filing:
      'Go to **File Complaint**, choose the platform, enter the suspect ID/number, upload at least one chat/call/profile screenshot as proof, and add a contact source. Our trained agents review your case and help you file safely. You can also reach **1930** or **cybercrime.gov.in** directly.',
    track:
      'Check your case anytime on **Track Case** using your Reference ID (`CC-XXXXXX`) and 6-digit Tracking PIN.',
    financial:
      'If money was demanded or sent, **call 1930 immediately** (within 24 hours gives the best chance to freeze accounts), keep UPI/transaction screenshots, and file your complaint.',
    general:
      'You are safe here. Tell me in your own words what happened — or tap **Talk to Agent** to speak directly with one of our trained human agents.'
  },
  hi: {
    emergency:
      'अगर आपको तुरंत खतरा है या घबराहट हो रही है, तो तुरंत **1930** (साइबर क्राइम हेल्पलाइन), **112** (पुलिस इमरजेंसी), या **181** (महिला हेल्पलाइन) पर कॉल करें। आप **एजेंट से बात करें** पर क्लिक करके हमारे प्रशिक्षित एजेंट से भी जुड़ सकते हैं।',
    ncii_sextortion:
      'सबसे पहले शांत हो जाएं — **इसमें आपकी कोई गलती नहीं है**। ब्लैकमेलर को पैसे बिल्कुल न दें:\n1. **StopNCII.org से फ़ोटो रोकें**: फ़ोटो आपके फ़ोन से बाहर नहीं जाती, सिर्फ़ हैश बनता है जो Instagram/Facebook पर अपलोड रोक देता है।\n2. **चैट/कॉल/प्रोफ़ाइल के स्क्रीनशॉट सेव करें**: सबूत के तौर पर चैट, कॉल लॉग या प्रोफ़ाइल के स्क्रीनशॉट लगाएं (यहाँ निजी/न्यूड फ़ोटो कभी न डालें)।\n3. **शिकायत दर्ज करें**: आप अपनी पहचान/नाम छिपा सकते हैं, चाहें तो **महिला एजेंट** चुन सकते हैं, और बस एक संपर्क स्रोत दें ताकि हमारी टीम तुरंत मदद कर सके। आप **1930** और **cybercrime.gov.in** पर भी संपर्क कर सकते हैं।',
    takedown:
      'फ़ोटो/वीडियो हटवाने के लिए हमारे **फ़ोटो हटवाने का केंद्र (`/takedown`)** पर जाएं — वहाँ StopNCII.org गाइड और Instagram/WhatsApp/Google Search पर रिपोर्ट करने के डायरेक्ट लिंक और नोटिस ड्राफ्ट मिल जाएंगे।',
    hacked:
      'तुरंत ये कदम उठाएं:\n1. "Forgot Password" आज़माएं।\n2. नंबर/ईमेल बदल गया हो तो आधिकारिक "Hacked Account Recovery" फॉर्म भरें।\n3. दूसरे ऐप से दोस्तों को सावधान करें और स्क्रीनशॉट के साथ R.A.K.S.H.A पर शिकायत दर्ज करें।',
    anonymity:
      'हाँ, आप अपनी पहचान और नाम छिपा सकते हैं। बस एक संपर्क का तरीका दें ताकि हमारे प्रशिक्षित एजेंट ज़रूरत पड़ने पर आपसे जुड़ सकें। लड़कियाँ चाहें तो **महिला एजेंट** का विकल्प भी चुन सकती हैं।',
    filing:
      'शिकायत पेज पर प्लेटफॉर्म चुनें, संदिग्ध की ID या नंबर लिखें, चैट/कॉल/प्रोफ़ाइल का कम से कम एक स्क्रीनशॉट अपलोड करें और संपर्क जानकारी दें। ज़रूरत हो तो **1930** पर कॉल करें या **cybercrime.gov.in** पर जाएं।',
    track:
      'आप **केस ट्रैक करें** पेज पर अपनी Reference ID (`CC-XXXXXX`) और 6-अंकों के PIN से केस की स्थिति देख सकते हैं।',
    financial:
      'अगर पैसे भेजे गए हैं तो **तुरंत 1930 पर कॉल करें** और UPI/बैंक रसीद के स्क्रीनशॉट सुरक्षित रखें।',
    general:
      'आप यहाँ पूरी तरह सुरक्षित हैं। अपनी भाषा में बताएं कि क्या हुआ — या सीधे हमारे प्रशिक्षित एजेंट से बात करने के लिए **एजेंट से बात करें** पर क्लिक करें।'
  },
  hinglish: {
    emergency:
      'Agar turant khatra hai toh please abhi **1930** (Cyber Crime), **112** (Police), ya **181** (Women Helpline) par call karein. Aap **Talk to Agent** dabakar humare trained human agent se directly baat kar sakte ho.',
    ncii_sextortion:
      'Sabse pehle shant ho jaao — **isme aapki koi galti nahi hai**. Blackmailer ko paise bilkul mat dena:\n1. **StopNCII.org use karo**: Aapki photo aapke phone se bahar nahi jaati, bas hash banta hai jo Instagram/Facebook par upload block kar deta hai.\n2. **Chat/call/profile ka screenshot save karo**: Proof ke liye threat chat, call log ya profile screenshot upload karo (yahan private nude photos kabhi upload mat karna).\n3. **Complaint file karo**: Aap apna naam hide rakh sakte ho, chaho toh **female agent** select kar sakte ho, aur bas ek contact source do taaki team jaldi reach out kar sake. Saath mein **1930** aur **cybercrime.gov.in** bhi available hai.',
    takedown:
      'Photos hatwane ke liye humare **Photo Takedown Hub (`/takedown`)** par jaao — wahan StopNCII.org steps aur Instagram/WhatsApp/Telegram/Google removal ke direct links + notices mil jayenge.',
    hacked:
      'Turant yeh steps follow karo:\n1. "Forgot Password" try karo.\n2. Email/phone change ho gaya ho toh official "Hacked Account" form bharo.\n3. Doston ko warn karo aur proof screenshots ke saath R.A.K.S.H.A par complaint submit karo.',
    anonymity:
      'Haan, aap apna naam aur personal details hide kar sakte ho — bas ek contact source do taaki humara trained agent zaroorat padne par aapse contact karke jaldi help kar sake. Girls chaahein toh **female agent** request kar sakti hain.',
    filing:
      'Complaint page par platform select karo, suspect ki ID/number likho, kam se kam ek chat/call/profile screenshot upload karo aur apna contact source do. Aap **1930** ya **cybercrime.gov.in** par bhi report kar sakte ho.',
    track:
      'Aap **Track Case** page par Reference ID (`CC-XXXXXX`) aur 6-digit PIN daalkar status dekh sakte ho.',
    financial:
      'Agar blackmail mein paise transfer hue hain toh **turant 1930 par call karo** aur transaction screenshots save rakho.',
    general:
      'Aap yahan bilkul safe ho. Apni language mein batao kya problem hai — ya **Talk to Agent** par click karke trained human agent se baat karo.'
  }
};

export async function generateAssistantReply({ message, language = 'en', history = [] }) {
  const lang = ['en', 'hi', 'hinglish'].includes(language) ? language : 'en';
  const intent = detectIntent(message);
  const actions = getActionsForIntent(intent, lang);
  const systemPrompt = buildSystemPrompt(lang);

  const aiReply =
    (await callGemini(message, systemPrompt, history)) ||
    (await callGroq(message, systemPrompt, history));

  if (aiReply) {
    return { reply: aiReply, source: 'llm', intent, actions };
  }

  const dict = FALLBACK_RESPONSES[lang] || FALLBACK_RESPONSES.en;
  return {
    reply: dict[intent] || dict.general,
    source: 'built-in',
    intent,
    actions
  };
}
