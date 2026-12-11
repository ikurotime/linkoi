import { expect, it } from 'bun:test';
import type { Session } from '@supabase/supabase-js';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from './DashboardLayout';

const session = {
  user: {
    email: 'tester@example.com',
    user_metadata: { user_name: 'tester' },
  },
} as unknown as Session;

it('renders the dashboard shell and active route', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter basename="/dashboard" initialEntries={['/dashboard/keys']}>
      <Routes>
        <Route element={<DashboardLayout session={session} onSignOut={async () => {}} />}>
          <Route path="keys" element={<div>Keys content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(html).toContain('API keys');
  expect(html).toContain('Keys content');
  expect(html).toContain('href="/dashboard/keys"');
  expect(html).toContain('href="/dashboard/usage"');
  expect(html).toContain('href="/dashboard/logs"');
});
