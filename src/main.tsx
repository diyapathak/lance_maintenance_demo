import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// Vite inlines env vars at build time. If they were missing during the build,
// show a readable message instead of a blank page.
const configured = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const App = lazy(() => import('./App').then((m) => ({ default: m.App })));

function MissingConfig() {
  return (
    <div className="state state--error" role="alert">
      <p>
        This build is missing <code>VITE_SUPABASE_URL</code> or <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
      </p>
      <p>Set them in .env.local (local) or the host’s environment variables, then rebuild.</p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <Suspense fallback={null}>
        <App />
      </Suspense>
    ) : (
      <MissingConfig />
    )}
  </StrictMode>,
);
