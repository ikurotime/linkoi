import { StrictMode } from 'react';
import { onCLS, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { errorDetails, log } from './logger';
import './dashboard.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 0,
    },
  },
});

function reportWebVital(metric: Metric): void {
  log('info', 'dashboard.web_vital', {
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    metric_id: metric.id,
  });
}

onCLS(reportWebVital);
onINP(reportWebVital);
onLCP(reportWebVital);
onTTFB(reportWebVital);

window.addEventListener('error', (event) => {
  log('error', 'dashboard.window.error', { error: errorDetails(event.error ?? event.message) });
});

window.addEventListener('unhandledrejection', (event) => {
  log('error', 'dashboard.window.unhandled_rejection', { error: errorDetails(event.reason) });
});

const root = document.getElementById('root');
if (!root) throw new Error('Dashboard root element is missing');

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
