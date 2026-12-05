// find-manual: suggests official manufacturer guides for an equipment model.
//
// Flow
//   1. Verify the caller is signed in (their JWT is forwarded, so RLS applies).
//   2. Load manufacturer + exact model number, and that manufacturer's allowed domains.
//   3. If OPENAI_API_KEY is set, run a web search restricted to those domains and
//      return up to 3 candidates with evidence of model coverage.
//   4. Otherwise (or on failure), return the manufacturer's support page so the
//      tech can look manually. Nothing is ever attached automatically.
//
// Only the manufacturer name and model number are sent to the search provider.
// Saving a confirmed guide happens in the database (attach_model_document), which
// re-checks the domain, so this function can't be used to store arbitrary links.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Candidate = { title: string; url: string; evidence: string; modelConfirmed: boolean };
type Result =
  | { status: 'ok'; candidates: Candidate[]; supportUrl: string }
  | { status: 'unavailable' | 'unsupported'; message: string; supportUrl?: string };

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

  // Act as the caller so row-level security applies to every read.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: 'Sign in required' }, 401);

  const { modelId } = await req.json().catch(() => ({}));
  if (typeof modelId !== 'string') return json({ error: 'modelId is required' }, 400);

  const { data: model } = await supabase
    .from('equipment_models')
    .select('manufacturer, model_number')
    .eq('id', modelId)
    .maybeSingle();
  if (!model) return json({ error: 'Unknown equipment model' }, 404);

  const { data: source } = await supabase
    .from('manufacturer_sources')
    .select('domains, support_url')
    .eq('manufacturer', model.manufacturer)
    .maybeSingle();
  if (!source) {
    return json({
      status: 'unsupported',
      message: `Manual search doesn’t cover ${model.manufacturer} yet.`,
    } satisfies Result);
  }

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) {
    return json({
      status: 'unavailable',
      message: 'Live search isn’t configured. Check the manufacturer’s site.',
      supportUrl: source.support_url,
    } satisfies Result);
  }

  try {
    const candidates = await searchOfficialGuides(apiKey, model.manufacturer, model.model_number, source.domains);
    return json({ status: 'ok', candidates, supportUrl: source.support_url } satisfies Result);
  } catch (e) {
    console.error('find-manual search failed', e);
    return json({
      status: 'unavailable',
      message: 'Search failed. Check the manufacturer’s site.',
      supportUrl: source.support_url,
    } satisfies Result);
  }
});

/** OpenAI Responses API with web search limited to manufacturer-owned domains. */
async function searchOfficialGuides(
  apiKey: string,
  manufacturer: string,
  modelNumber: string,
  domains: string[],
): Promise<Candidate[]> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') ?? 'gpt-5-mini',
      tools: [{ type: 'web_search', filters: { allowed_domains: domains } }],
      input:
        `Find the official user guide or installation manual (preferably a PDF) for ${manufacturer} model ${modelNumber}. ` +
        `Guides often cover several models and list them inside the document. ` +
        `Reply with JSON only, no prose: {"candidates":[{"title":string,"url":string,"evidence":string}]}. ` +
        `"evidence" must say where "${modelNumber}" appears in or on the document. ` +
        `At most 3 candidates. If you cannot find the exact model, return {"candidates":[]}.`,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);

  // The REST response has no output_text helper; collect text parts from message items.
  const body = await res.json();
  const text: string = (body.output ?? [])
    .filter((item: { type: string }) => item.type === 'message')
    .flatMap((item: { content: { type: string; text?: string }[] }) => item.content)
    .filter((c: { type: string }) => c.type === 'output_text')
    .map((c: { text?: string }) => c.text ?? '')
    .join('');

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) return [];
  const parsed = JSON.parse(text.slice(start, end + 1)) as { candidates?: Partial<Candidate>[] };

  const allowed = (url: string) => {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && domains.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));
    } catch {
      return false;
    }
  };

  return (parsed.candidates ?? [])
    .filter((c): c is Candidate => typeof c.url === 'string' && typeof c.title === 'string' && allowed(c.url))
    .slice(0, 3)
    .map((c) => ({
      title: c.title,
      url: c.url,
      evidence: typeof c.evidence === 'string' ? c.evidence : '',
      // Only claim coverage when the evidence actually names the exact model.
      modelConfirmed: typeof c.evidence === 'string' && c.evidence.toUpperCase().includes(modelNumber.toUpperCase()),
    }));
}
