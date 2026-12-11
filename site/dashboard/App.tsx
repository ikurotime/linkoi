import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { signInWithGitHub, signOut, useSession } from './auth';
import { DashboardLayout } from './components/DashboardLayout';
import { Login } from './components/Login';
import { StatusMessage } from './components/StatusMessage';
import { KeysPage } from './pages/KeysPage';
import { LogsPage } from './pages/LogsPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsagePage } from './pages/UsagePage';

export function App() {
  const { session, loading, error } = useSession();
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  async function signIn(): Promise<void> {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGitHub();
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : 'Could not sign in.');
      setSigningIn(false);
    }
  }

  if (session) {
    return (
      <BrowserRouter basename="/dashboard">
        <Routes>
          <Route element={<DashboardLayout session={session} onSignOut={signOut} />}>
            <Route index element={<OverviewPage />} />
            <Route path="keys" element={<KeysPage />} />
            <Route path="usage" element={<UsagePage />} />
            <Route path="logs" element={<LogsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    );
  }

  const message = authError ?? error ?? (loading ? 'Connecting…' : '');

  return (
    <>
      <header>
        <a className="brand" href="/">
          <img src="/koi.svg" alt="" width="32" height="32" />
          linkoi <span>console</span>
        </a>
        <nav aria-label="Main">
          <a href="/docs/">Docs ↗</a>
        </nav>
      </header>

      <main id="main">
        <StatusMessage message={message} reference={null} error={Boolean(authError ?? error)} />
        {loading ? null : <Login onSignIn={() => void signIn()} busy={signingIn} />}
      </main>

      <footer>
        <img src="/koi.svg" width="22" height="22" alt="" /> Linkoi · Built for the links you keep.
      </footer>
    </>
  );
}
