// search-resources: Google-style lookup of manuals, videos, and pages for an
// equipment model.
//
//   - Manuals & web pages: Google Custom Search JSON API (free: 100 queries/day).
//     The Programmable Search Engine (GOOGLE_CSE_ID) decides which sites are
//     searched, e.g. manufacturer domains plus manual libraries.
//   - Videos: YouTube Data API v3 search (free default quota).
//
// Flow
//   1. Verify the caller is signed in (their JWT is forwarded, so RLS applies).
//   2. Build the query from the model (or use the tech's edited query).
//   3. Run the searches. Results on the manufacturer's own domains
//      (manufacturer_sources) are marked official; only those can later be
//      attached as the verified manual.
//   4. Without GOOGLE_API_KEY, return 'unavailable' so the app keeps working.
//      Without GOOGLE_CSE_ID, videos still work.
//
// Only the search text is sent to Google. The key never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Result = {
  kind: 'pdf' | 'video' | 'web';
  title: string;
  url: string;
  snippet: string;
  host: string;
  official: boolean;
  thumbnail?: string;
  duration?: string;
  channel?: string;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'Sign in required' }, 401);

  const { modelId, query } = await req.json().catch(() => ({}));
  if (typeof modelId !== 'string') return json({ error: 'modelId is required' }, 400);

  const { data: model } = await supabase
    .from('equipment_models')
    .select('manufacturer, model_number')
    .eq('id', modelId)
    .maybeSingle();
  if (!model) return json({ error: 'Unknown equipment model' }, 404);

  const { data: source } = await supabase
    .from('manufacturer_sources')
    .select('domains')
    .eq('manufacturer', model.manufacturer)
    .maybeSingle();
  const officialDomains: string[] = source?.domains ?? [];
  const isOfficial = (host: string) => officialDomains.some((d) => host === d || host.endsWith(`.${d}`));

  const base = typeof query === 'string' && query.trim() ? query.trim().slice(0, 200) : `${model.manufacturer} ${model.model_number}`;

  const key = Deno.env.get('GOOGLE_API_KEY');
  const cx = Deno.env.get('GOOGLE_CSE_ID');
  if (!key) {
    return json({ status: 'unavailable', query: base, message: 'Search isn’t connected yet (GOOGLE_API_KEY is not set).' });
  }

  // Each source fails independently, so one quota or config problem doesn't blank the panel.
  const [pdfs, web, videos] = await Promise.all([
    cx ? customSearch(key, cx, `${base} manual`, { fileType: 'pdf' }).catch(logEmpty('pdf')) : [],
    cx ? customSearch(key, cx, `${base} manual`).catch(logEmpty('web')) : [],
    youtube(key, `${base} how to`).catch(logEmpty('youtube')),
  ]);

  const tag = (r: Result): Result => ({ ...r, official: r.kind !== 'video' && isOfficial(r.host) });
  const byOfficial = (a: Result, b: Result) => Number(b.official) - Number(a.official);
  const pdfUrls = new Set(pdfs.map((r) => r.url));

  return json({
    status: 'ok',
    query: base,
    pdfs: pdfs.map(tag).sort(byOfficial),
    web: web.filter((r) => !pdfUrls.has(r.url)).map(tag).sort(byOfficial).slice(0, 6),
    videos,
  });
});

function logEmpty(what: string) {
  return (e: unknown) => {
    console.error(`search-resources ${what} failed`, e);
    return [] as Result[];
  };
}

/** Google Custom Search JSON API. PDFs are detected by MIME type or file extension. */
async function customSearch(key: string, cx: string, q: string, extra: Record<string, string> = {}): Promise<Result[]> {
  const url = `https://www.googleapis.com/customsearch/v1?${new URLSearchParams({ key, cx, q, num: '8', safe: 'active', ...extra })}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Custom Search ${res.status}: ${await res.text()}`);
  const body = await res.json();
  type Item = { title: string; link: string; snippet?: string; displayLink?: string; mime?: string };
  return ((body.items ?? []) as Item[])
    .filter((i) => i.link?.startsWith('https://'))
    .map((i) => ({
      kind: i.mime === 'application/pdf' || /\.pdf($|\?)/i.test(i.link) ? 'pdf' : 'web',
      title: clean(i.title),
      url: i.link,
      snippet: clean(i.snippet ?? ''),
      host: (i.displayLink ?? hostOf(i.link)).replace(/^www\./, ''),
      official: false,
    }));
}

/** YouTube search (100 units) plus one videos.list call (1 unit) for durations. */
async function youtube(key: string, q: string): Promise<Result[]> {
  const search = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${new URLSearchParams({
      key, q, part: 'snippet', type: 'video', maxResults: '6', safeSearch: 'strict',
    })}`,
  );
  if (!search.ok) throw new Error(`YouTube search ${search.status}: ${await search.text()}`);
  type Item = {
    id: { videoId: string };
    snippet: { title: string; description: string; channelTitle: string; thumbnails: { medium?: { url: string } } };
  };
  const items = ((await search.json()).items ?? []) as Item[];
  if (items.length === 0) return [];

  const durations = new Map<string, string>();
  const details = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({
      key, part: 'contentDetails', id: items.map((i) => i.id.videoId).join(','),
    })}`,
  );
  if (details.ok) {
    for (const v of (await details.json()).items ?? []) durations.set(v.id, formatDuration(v.contentDetails?.duration));
  }

  return items.map((i) => ({
    kind: 'video',
    title: clean(i.snippet.title),
    url: `https://www.youtube.com/watch?v=${i.id.videoId}`,
    snippet: clean(i.snippet.description),
    host: 'youtube.com',
    official: false,
    thumbnail: i.snippet.thumbnails.medium?.url,
    duration: durations.get(i.id.videoId),
    channel: i.snippet.channelTitle,
  }));
}

/** ISO 8601 "PT1H2M10S" → "1:02:10"; "PT6M12S" → "6:12". */
function formatDuration(iso?: string) {
  const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return '';
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2] ?? 0), Number(m[3] ?? 0)];
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
}

/** Strip tags and decode the HTML entities Google and YouTube return. */
function clean(s: string) {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
