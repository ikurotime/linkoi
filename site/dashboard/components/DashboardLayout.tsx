import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

export interface DashboardContext {
  session: Session;
  signOut: () => Promise<void>;
}

const titles: Record<string, string> = {
  '/': 'Overview',
  '/keys': 'API keys',
  '/usage': 'Usage',
  '/logs': 'Logs',
  '/settings': 'Settings',
};

const navItems = [
  { to: '/', label: 'Overview', end: true },
  { to: '/keys', label: 'API keys', end: false },
  { to: '/usage', label: 'Usage', end: false },
  { to: '/logs', label: 'Logs', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

export function DashboardLayout({ session, onSignOut }: { session: Session; onSignOut: () => Promise<void> }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const location = useLocation();
  const path = location.pathname.replace(/^\/dashboard/, '') || '/';
  const title = titles[path] ?? 'Overview';
  const user = session.user;
  const metadata = user.user_metadata ?? {};
  const displayName =
    typeof metadata.user_name === 'string'
      ? metadata.user_name
      : typeof metadata.full_name === 'string'
        ? metadata.full_name
        : user.email ?? 'Signed in with GitHub';
  const avatarUrl = typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null;

  useEffect(() => {
    document.title = `${title} · Linkoi`;
  }, [title]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  async function signOut(): Promise<void> {
    setSignOutError(null);
    try {
      await onSignOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }

  return (
    <div className="app-shell">
      {menuOpen ? (
        <button className="app-backdrop" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />
      ) : null}
      <aside id="dashboard-navigation" className={`app-sidebar${menuOpen ? ' open' : ''}`} aria-label="Dashboard">
        <a className="side-brand" href="/">
          <img src="/koi.svg" alt="" width="32" height="32" />
          linkoi <span>console</span>
        </a>
        <nav className="app-nav" aria-label="Dashboard sections">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              {item.label}
            </NavLink>
          ))}
          <a href="/docs/" onClick={() => setMenuOpen(false)}>
            Docs ↗
          </a>
        </nav>
        <div className="side-footer">
          <a href="/">Website ↗</a>
          <span>Developer preview</span>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            className="menu-button"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="dashboard-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Menu
          </button>
          <div className="topbar-title">
            <span className="eyebrow">Developer console</span>
            <h1>{title}</h1>
          </div>
          <div className="topbar-user">
            {avatarUrl ? (
              <img className="avatar" src={avatarUrl} alt="" width="30" height="30" />
            ) : (
              <span className="avatar avatar-fallback" aria-hidden="true">
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="topbar-name">{displayName}</span>
            <button type="button" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
          {signOutError ? (
            <p className="topbar-error" role="alert">
              {signOutError}
            </p>
          ) : null}
        </header>

        <main id="main">
          <Outlet context={{ session, signOut: onSignOut } satisfies DashboardContext} />
        </main>

        <footer>
          <img src="/koi.svg" width="22" height="22" alt="" /> Linkoi · Built for the links you keep.
        </footer>
      </div>
    </div>
  );
}
