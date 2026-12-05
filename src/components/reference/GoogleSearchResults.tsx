import { useEffect, useId, useRef, useState } from 'react';

// Google Programmable Search Element (the free, embeddable widget).
// We use it for manuals and web pages because Google's Custom Search JSON API
// is closed to new projects. Google renders the results; its `rendered`
// callback hands us each result's element, and we add a 📌 Pin button to it.
//
// The engine ID (cx) is public by design; set VITE_GOOGLE_CSE_ID.

export type PinnedAs = 'manual' | 'team';
export type GoogleHit = { url: string; title: string };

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
type RenderedCallback = (gname: string, query: string, promoElts: Element[], resultElts: Element[]) => void;
declare global {
  interface Window {
    google?: GoogleCse;
    __gcse?: { parsetags: 'explicit'; callback: () => void; searchCallbacks?: { web?: { rendered?: RenderedCallback } } };
  }
}

const CX = import.meta.env.VITE_GOOGLE_CSE_ID as string | undefined;
let loader: Promise<void> | null = null;

/** One handler per mounted widget, keyed by its gname, so the global callback can route to it. */
const onRendered = new Map<string, (resultElts: Element[]) => void>();

/** Loads cse.js once per page, in explicit mode so we control where results render. */
function loadCse(cx: string): Promise<void> {
  if (window.google?.search?.cse) return Promise.resolve();
  loader ??= new Promise((resolve, reject) => {
    window.__gcse = {
      parsetags: 'explicit',
      callback: () => resolve(),
      searchCallbacks: { web: { rendered: (gname, _q, _promos, results) => onRendered.get(gname)?.(results) } },
    };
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

/** Reads the destination link and title from a rendered Google result. */
function hitFrom(el: Element): GoogleHit | null {
  const a = el.querySelector<HTMLAnchorElement>('a.gs-title');
  if (!a) return null;
  // Google may rewrite href to a redirect; data-ctorig keeps the original URL.
  const url = a.getAttribute('data-ctorig') || a.href;
  if (!url.startsWith('https://')) return null;
  return { url, title: (a.textContent ?? '').trim() || url };
}

/**
 * Results-only Google widget that runs `query` whenever `runKey` changes and
 * adds a 📌 Pin button to each result. `onPin` decides where the pin goes.
 */
export function GoogleSearchResults({
  query,
  runKey,
  onPin,
}: {
  query: string;
  runKey: number;
  /** Omit to show results without pin buttons (e.g. for front desk). */
  onPin?: (hit: GoogleHit) => Promise<PinnedAs>;
}) {
  const id = useId().replace(/:/g, '');
  const gname = `manuals-${id}`;
  const rendered = useRef(false);
  const pinRef = useRef(onPin);
  pinRef.current = onPin;
  const [error, setError] = useState<string | null>(null);

  // Add a Pin button to every result Google draws for this widget.
  useEffect(() => {
    onRendered.set(gname, (resultElts) => {
      if (!pinRef.current) return;
      for (const el of resultElts) {
        const hit = hitFrom(el);
        if (!hit || el.querySelector('.pin-btn')) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin-btn';
        btn.textContent = '📌 Pin';
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = 'Pinning…';
          try {
            const where = await pinRef.current!(hit);
            btn.textContent = where === 'manual' ? '📌 Pinned as manual' : '📌 Pinned for team';
            btn.classList.add('is-pinned');
          } catch (e) {
            btn.disabled = false;
            btn.textContent = '📌 Pin';
            setError(e instanceof Error ? e.message : 'Couldn’t pin that result.');
          }
        };
        el.appendChild(btn);
      }
    });
    return () => {
      onRendered.delete(gname);
    };
  }, [gname]);

  useEffect(() => {
    if (!CX || runKey === 0) return;
    let cancelled = false;
    setError(null);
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
