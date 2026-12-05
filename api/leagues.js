const OFFICIAL_POE2_TRADE_LEAGUES_URL =
  'https://www.pathofexile.com/api/trade2/data/leagues';

const EXCLUDED_LEAGUE_RE = /\bssf\b|solo\s*self[\s-]*found|\bruthless\b/i;
const POE2_PREFIX_RE = /^poe2(?:\s*-\s*|\s+)(?=\S)/i;

/**
 * Extracts clean, non-SSF, non-Ruthless PoE 2 trade league IDs from the
 * official https://www.pathofexile.com/api/trade2/data/leagues JSON payload.
 */
export function extractPoe2LeaguesFromTradePayload(payload) {
  const result = Array.isArray(payload?.result) ? payload.result : [];
  const seen = new Set();
  const leagues = [];

  for (const entry of result) {
    if (!entry || typeof entry !== 'object') continue;

    // Strictly enforce realm === "poe2" whenever realm is present
    if (
      typeof entry.realm === 'string' &&
      entry.realm.trim() !== '' &&
      entry.realm.trim().toLowerCase() !== 'poe2'
    ) {
      continue;
    }

    const rawId = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!rawId) continue;

    const cleanId = rawId.replace(POE2_PREFIX_RE, '').trim();
    if (!cleanId) continue;

    if (EXCLUDED_LEAGUE_RE.test(cleanId)) continue;

    const key = cleanId.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    leagues.push(cleanId);
  }

  return leagues;
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(OFFICIAL_POE2_TRADE_LEAGUES_URL, {
      method: 'GET',
      headers: {
        'User-Agent': 'ExileWeight/1.0',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return res
        .status(502)
        .json({ error: 'Failed to load official PoE 2 trade leagues.' });
    }

    const data = await upstream.json();
    const leagues = extractPoe2LeaguesFromTradePayload(data);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      'public, s-maxage=3600, stale-while-revalidate=86400'
    );
    return res.status(200).json({ leagues });
  } catch {
    return res
      .status(502)
      .json({ error: 'Unable to reach official PoE 2 trade leagues endpoint.' });
  } finally {
    clearTimeout(timer);
  }
}
