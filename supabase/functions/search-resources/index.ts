// search-resources: YouTube videos for an equipment model.
//
// Manuals and web pages are searched in the browser with Google's Programmable
// Search widget (Google closed its Custom Search JSON API to new projects in
// 2026), so this function only calls the YouTube Data API v3 (free default quota).
//
// Flow
//   1. Require a signed-in caller (gateway-verified JWT, forwarded so RLS applies).
//   2. Build the query from the model (or use the tech's edited query).
//   3. Search YouTube (broadening to the product name if the model number finds
//      fewer than 3 videos); one extra call fetches durations.
//   4. Without GOOGLE_API_KEY, return 'unavailable' so the app keeps working.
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

  // Supabase's gateway verifies the JWT signature before this runs (verify_jwt),
  // and the database re-checks it on every query below (RLS: signed-in users only).
  // We deliberately don't call auth.getUser(): it also requires the session row
  // to exist, which `db reset` wipes while browsers still hold valid tokens.
  const authorization = req.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'Sign in required' }, 401);
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  });

  const { modelId, query } = await req.json().catch(() => ({}));
  if (typeof modelId !== 'string') return json({ error: 'modelId is required' }, 400);

  const { data: model } = await supabase
    .from('equipment_models')
    .select('manufacturer, model_number, display_name')
    .eq('id', modelId)
    .maybeSingle();
  if (!model) return json({ error: 'Unknown equipment model' }, 404);

  const base = typeof query === 'string' && query.trim() ? query.trim().slice(0, 200) : `${model.manufacturer} ${model.model_number}`;

  const key = Deno.env.get('GOOGLE_API_KEY');
  if (!key) {
    return json({ status: 'unavailable', query: base, message: 'Video search isn’t connected yet (GOOGLE_API_KEY is not set).' });
  }

  try {
    let videos = await youtube(key, `${base} how to`);
    // Exact model numbers often have few videos; broaden to the product name
    // ("Amana PTAC 12k BTU Heat Pump") when the default query finds fewer than 3.
    const custom = typeof query === 'string' && query.trim() !== '';
    if (videos.length < 3 && !custom) {
      const seen = new Set(videos.map((v) => v.url));
      const broader = await youtube(key, `${model.manufacturer} ${model.display_name}`);
      videos = [...videos, ...broader.filter((v) => !seen.has(v.url))].slice(0, 6);
    }
    return json({ status: 'ok', query: base, videos });
  } catch (e) {
    console.error('search-resources youtube failed', e);
    return json({ status: 'unavailable', query: base, message: 'Video search failed. Try again in a moment.' });
  }
});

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
