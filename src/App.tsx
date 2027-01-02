import React, { useState, useEffect } from 'react';
import { Version1App } from './Version1App';
import { Version2App } from './Version2App';
import { LegalDocType, LegalPage } from './components/LegalPage';

export type ThemeMode = 'dark' | 'light';

function getLegalDocFromLocation(): LegalDocType | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (path === '/privacy' || path === '/privacy-policy' || path === '/privacy.html') {
    return 'privacy';
  }
  if (path === '/terms' || path === '/terms-of-service' || path === '/terms.html') {
    return 'terms';
  }
  const params = new URLSearchParams(window.location.search);
  const page = (params.get('page') || '').toLowerCase();
  if (page === 'privacy' || page === 'privacy-policy') return 'privacy';
  if (page === 'terms' || page === 'terms-of-service') return 'terms';
  return null;
}

function getInitialVersion(): 'v1' | 'v2' {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const ver = params.get('version') || params.get('v');
    if (ver === '1' || ver === 'v1') {
      return 'v1';
    }
  }
  return 'v2';
}

function getInitialTheme(): ThemeMode {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('tsg_theme');
      if (saved === 'light' || saved === 'dark') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
  }
  return 'light';
}

export default function App() {
  const [version, setVersion] = useState<'v1' | 'v2'>(getInitialVersion);
  const [initialTab, setInitialTab] = useState<'queue' | 'gamemaker'>('queue');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(getLegalDocFromLocation);

  useEffect(() => {
    const handlePopState = () => {
      setLegalDoc(getLegalDocFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('tsg_theme', theme);
    } catch {
      // ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#090a0d' : '#f6f4ef');
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  if (legalDoc) {
    return (
      <LegalPage
        docType={legalDoc}
        onNavigateDoc={(next) => {
          setLegalDoc(next);
          window.history.pushState({}, '', next === 'privacy' ? '/privacy' : '/terms');
        }}
        onBackToApp={() => {
          setLegalDoc(null);
          window.history.pushState({}, '', '/');
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (version === 'v1') {
    return (
      <Version1App
        initialTab={initialTab}
        onSwitchToV2={() => {
          setInitialTab('gamemaker');
          setVersion('v2');
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  return (
    <Version2App
      initialTab={initialTab}
      onSwitchToV1={() => {
        setInitialTab('gamemaker');
        setVersion('v1');
      }}
      theme={theme}
      onToggleTheme={handleToggleTheme}
    />
  );
}
