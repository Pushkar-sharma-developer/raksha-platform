import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { apiRequest, safeLocal, setClientCsrfToken } from './lib/api';
import { applyRouteSeo } from './lib/seo';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AuthModal from './components/AuthModal';
import ChatWidget from './components/ChatWidget';
import LocationBanner from './components/LocationBanner';

import HomePage from './pages/HomePage';
import FileComplaintPage from './pages/FileComplaintPage';
import TakedownHubPage from './pages/TakedownHubPage';
import TrackCasePage from './pages/TrackCasePage';
import DashboardPage from './pages/DashboardPage';
import HelplinesPage from './pages/HelplinesPage';
import GuidesPage from './pages/GuidesPage';
import TeamPage from './pages/TeamPage';
import AssociatesPage from './pages/AssociatesPage';
import SupportPage from './pages/SupportPage';
import AgentPortalPage from './pages/AgentPortalPage';
import AdminPortalPage from './pages/AdminPortalPage';
import LegalPage from './pages/LegalPage';

const LEGACY_VIEW_MAP = {
  home: '/',
  file: '/file',
  dashboard: '/dashboard',
  helplines: '/helplines',
  associates: '/associates',
  team: '/team',
  guides: '/guides',
  donate: '/support',
  admin: '/admin',
  agent: '/agent'
};

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { language } = useLanguage();

  const [authModalPane, setAuthModalPane] = useState(null);
  const [user, setUser] = useState({ authenticated: false, name: '', email: '' });
  const [sessionReady, setSessionReady] = useState(false);

  // Restore user session cleanly via HttpOnly cookie probe (also initializes CSRF)
  useEffect(() => {
    let active = true;
    apiRequest('/api/session')
      .then((res) => {
        if (!active) return;
        if (res?.csrfToken) setClientCsrfToken(res.csrfToken);
        if (res?.user?.authenticated) {
          setUser({ authenticated: true, name: res.user.name || '', email: res.user.email || '' });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync canonical URL, meta description, Open Graph tags, and <html lang> per route
  useEffect(() => {
    if (!location.pathname.startsWith('/guides')) {
      applyRouteSeo({ pathname: location.pathname, language });
    }
  }, [location.pathname, language]);

  // Handle legacy /?view=... URLs from bookmarks or external links
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const legacyView = params.get('view');
    if (legacyView && LEGACY_VIEW_MAP[legacyView]) {
      navigate(LEGACY_VIEW_MAP[legacyView], { replace: true });
    }
  }, [location.search, navigate]);

  // Privacy-safe page visit logging after session/CSRF bootstrap finishes
  useEffect(() => {
    if (!sessionReady) return;
    let visitorId = safeLocal.get('raksha_visitor_id');
    if (!visitorId) {
      visitorId = `v_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      safeLocal.set('raksha_visitor_id', visitorId);
    }
    apiRequest('/api/analytics/visit', {
      method: 'POST',
      body: { path: location.pathname, visitorId }
    }).catch(() => {});
  }, [location.pathname, sessionReady]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  function handleAuthSuccess(nextUser) {
    setUser({ authenticated: true, name: nextUser.name || '', email: nextUser.email || '' });
    setAuthModalPane(null);
    navigate('/dashboard');
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser({ authenticated: false, name: '', email: '' });
  }

  return (
    <>
      <Navbar user={user} onOpenAuth={(pane) => setAuthModalPane(pane)} onLogout={handleLogout} />

      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/file" element={<FileComplaintPage user={user} />} />
          <Route path="/takedown" element={<TakedownHubPage />} />
          <Route path="/track" element={<TrackCasePage />} />
          <Route
            path="/dashboard"
            element={
              <DashboardPage
                user={user}
                onOpenAuth={(pane) => setAuthModalPane(pane)}
                onAccountDeleted={() => setUser({ authenticated: false, name: '', email: '' })}
              />
            }
          />
          <Route path="/helplines" element={<HelplinesPage />} />
          <Route path="/guides" element={<GuidesPage />} />
          <Route path="/guides/:slug" element={<GuidesPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/associates" element={<AssociatesPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/donate" element={<Navigate to="/support" replace />} />
          <Route path="/agent" element={<AgentPortalPage />} />
          <Route path="/admin" element={<AdminPortalPage />} />
          <Route path="/legal" element={<LegalPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <Footer />
      <ChatWidget />
      <LocationBanner />

      {authModalPane && (
        <AuthModal
          initialPane={authModalPane}
          onClose={() => setAuthModalPane(null)}
          onSuccess={handleAuthSuccess}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
