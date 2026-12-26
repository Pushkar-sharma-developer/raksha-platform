import React, { createContext, useContext, useState } from 'react';
import { translations } from './translations';

const LanguageContext = createContext({
  language: 'en',
  setLanguage: () => {},
  t: translations.en
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem('raksha_lang');
      return ['en', 'hi', 'hinglish'].includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  function setLanguage(next) {
    const valid = ['en', 'hi', 'hinglish'].includes(next) ? next : 'en';
    setLanguageState(valid);
    try {
      localStorage.setItem('raksha_lang', valid);
    } catch {
      // Ignore storage errors in private browsing
    }
  }

  const t = translations[language] || translations.en;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
