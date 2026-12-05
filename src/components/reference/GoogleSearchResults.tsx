import { useEffect, useId, useRef, useState } from 'react';

// Google Programmable Search Element (the free, embeddable widget).
// We use it for manuals and web pages because Google's Custom Search JSON API
// is closed to new projects. Google renders the results itself, so links found
// here are attached or saved through the "Add a link" box instead of buttons.
//
// The engine ID (cx) is public by design; set VITE_GOOGLE_CSE_ID.

type CseElement = { execute: (query: string) => void };
type GoogleCse = {
  search: {
    cse: {
      element: {
        render: (opts: { div: string; tag: string; gname: string; attributes?: Record<string, unknown> }) => void;
        getElement: (gname: string) => CseElement | undefined;
      };
    };
  };
};
declare global {
  interface Window {
    google?: GoogleCse;
    __gcse?: { parsetags: 'explicit'; callback: () => void };
  }
}

const CX = import.meta.env.VITE_GOOGLE_CSE_ID as string | undefined;
let loader: Promise<void> | null = null;

/** Loads cse.js once per page, in explicit mode so we control where results render. */
function loadCse(cx: string): Promise<void> {
  if (window.google?.search?.cse) return Promise.resolve();
  loader ??= new Promise((resolve, reject) => {
    window.__gcse = { parsetags: 'explicit', callback: () => resolve() };
    const s = document.createElement('script');
    s.src = `https://cse.google.com/cse.js?cx=${encodeURIComponent(cx)}`;
    s.async = true;
    s.onerror = () => {
      loader = null;
      reject(new Error('Couldn’t load Google search.'));
    };
    document.head.appendChild(s);
  });
  return loader;
}

/** Results-only Google widget that runs `query` whenever `runKey` changes. */
export function GoogleSearchResults({ query, runKey }: { query: string; runKey: number }) {
  const id = useId().replace(/:/g, '');
  const gname = `manuals-${id}`;
  const rendered = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!CX || runKey === 0) return;
    let cancelled = false;
    loadCse(CX)
      .then(() => {
        if (cancelled || !window.google) return;
        const el = window.google.search.cse.element;
        if (!rendered.current) {
          el.render({ div: `gcse-${id}`, tag: 'searchresults-only', gname, attributes: { linkTarget: '_blank' } });
          rendered.current = true;
        }
        el.getElement(gname)?.execute(query);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
    };
    // Re-run only when the user searches again (runKey), not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  if (!CX) return <p className="muted small">Google search isn’t configured (VITE_GOOGLE_CSE_ID is not set).</p>;
  return (
    <>
      {error && <p className="error-text small">{error}</p>}
      <div id={`gcse-${id}`} className="gcse-box" />
    </>
  );
}
