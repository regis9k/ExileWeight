const OFFICIAL_POE2_TRADE_LEAGUES_URL =
  'https://www.pathofexile.com/api/trade2/data/leagues';
const POE2SCOUT_LEAGUES_URL = 'https://poe2scout.com/api/leagues';

const USER_AGENT = 'ExileWeight/1.0 (+https://exileweight.vercel.app)';
const EXCLUDED_LEAGUE_RE = /\bssf\b|solo\s*self[\s-]*found|\bruthless\b/i;
const POISONED_POE1_RE = /\bruthless\b|\bcovens\b/i;
const POE2_PREFIX_RE = /^poe2(?:\s*-\s*|\s+)(?=\S)/i;

function stripPoe2Prefix(name) {
  return String(name ?? '')
    .trim()
    .replace(POE2_PREFIX_RE, '')
    .trim();
}

function isStandard(name) {
  return stripPoe2Prefix(name).toLowerCase() === 'standard';
}

function isPermanentHardcore(name) {
  return stripPoe2Prefix(name).toLowerCase() === 'hardcore';
}

function isHardcoreChallenge(name) {
  const clean = stripPoe2Prefix(name);
  if (isPermanentHardcore(clean)) return false;
  return (
    /^hc\b/i.test(clean) ||
    /^hardcore\b/i.test(clean) ||
    /\bhc$/i.test(clean) ||
    /\(hc\)/i.test(clean)
  );
}

function stripHardcoreBase(name) {
  return stripPoe2Prefix(name)
    .replace(/^(?:hc|hardcore)\s+/i, '')
    .replace(/\s*\(hc\)\s*$/i, '')
    .replace(/\s+hc$/i, '')
    .trim()
    .toLowerCase();
}

/**
 * Deduplicates, removes SSF / Solo Self-Found / Ruthless entries, and sorts PoE 2 leagues
 * with newest active Softcore challenge leagues first (each HC variant immediately after its
 * Softcore counterpart) and Standard / Hardcore at the end.
 */
export function sortPoe2LeaguesServerSide(rawEntries) {
  const seen = new Set();
  const unique = [];

  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    const name = typeof entry === 'string' ? entry : entry?.name;
    const startAt = typeof entry === 'object' && entry ? entry.startAt : null;
    const clean = stripPoe2Prefix(name);
    if (!clean) continue;
    if (EXCLUDED_LEAGUE_RE.test(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const parsedMs = typeof startAt === 'string' ? Date.parse(startAt) : NaN;
    unique.push({
      name: clean,
      startMs: Number.isFinite(parsedMs) ? parsedMs : null,
      index: i,
    });
  }

  const softcoreChallenge = [];
  const hardcoreChallenge = [];
  let standardEntry = null;
  let hardcoreEntry = null;

  for (const item of unique) {
    if (isStandard(item.name)) {
      standardEntry = item;
    } else if (isPermanentHardcore(item.name)) {
      hardcoreEntry = item;
    } else if (isHardcoreChallenge(item.name)) {
      hardcoreChallenge.push(item);
    } else {
      softcoreChallenge.push(item);
    }
  }

  const sortDesc = (a, b) => {
    if (a.startMs !== null && b.startMs !== null && a.startMs !== b.startMs) {
      return b.startMs - a.startMs;
    }
    return a.index - b.index;
  };

  softcoreChallenge.sort(sortDesc);
  hardcoreChallenge.sort(sortDesc);

  const hcByBase = new Map();
  for (const hc of hardcoreChallenge) {
    const base = stripHardcoreBase(hc.name);
    const list = hcByBase.get(base);
    if (list) list.push(hc);
    else hcByBase.set(base, [hc]);
  }

  const usedHc = new Set();
  const sorted = [];

  for (const sc of softcoreChallenge) {
    sorted.push(sc.name);
    const matched = hcByBase.get(sc.name.toLowerCase());
    if (matched) {
      for (const hc of matched) {
        sorted.push(hc.name);
        usedHc.add(hc.name.toLowerCase());
      }
    }
  }

  for (const hc of hardcoreChallenge) {
    if (!usedHc.has(hc.name.toLowerCase())) {
      sorted.push(hc.name);
    }
  }

  if (standardEntry) sorted.push(standardEntry.name);
  if (hardcoreEntry) sorted.push(hardcoreEntry.name);

  return sorted;
}

/**
 * Extracts and sorts clean PoE 2 trade league IDs from the official
 * https://www.pathofexile.com/api/trade2/data/leagues JSON payload.
 */
export function extractPoe2LeaguesFromTradePayload(payload) {
  const result = Array.isArray(payload?.result) ? payload.result : [];
  const entries = [];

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

    entries.push({
      name: rawId,
      startAt:
        typeof entry.startAt === 'string'
          ? entry.startAt
          : typeof entry.start_at === 'string'
            ? entry.start_at
            : null,
    });
  }

  return sortPoe2LeaguesServerSide(entries);
}

/**
 * Extracts and sorts clean PoE 2 trade league names from https://poe2scout.com/api/leagues
 * (handles plain strings or objects with value / name / id / text / league).
 */
export function extractPoe2LeaguesFromScoutPayload(payload) {
  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.leagues)
      ? payload.leagues
      : Array.isArray(payload?.result)
        ? payload.result
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

  const entries = [];
  for (const item of items) {
    if (typeof item === 'string') {
      if (POISONED_POE1_RE.test(item)) return [];
      entries.push({ name: item });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    if (
      typeof item.realm === 'string' &&
      item.realm.trim() !== '' &&
      item.realm.trim().toLowerCase() !== 'poe2'
    ) {
      continue;
    }

    const candidate =
      (typeof item.value === 'string' && item.value.trim()) ||
      (typeof item.name === 'string' && item.name.trim()) ||
      (typeof item.id === 'string' && item.id.trim()) ||
      (typeof item.text === 'string' && item.text.trim()) ||
      (typeof item.league === 'string' && item.league.trim()) ||
      '';

    if (!candidate) continue;
    if (POISONED_POE1_RE.test(candidate)) return [];

    entries.push({
      name: candidate,
      startAt:
        typeof item.startAt === 'string'
          ? item.startAt
          : typeof item.start_at === 'string'
            ? item.start_at
            : null,
    });
  }

  return sortPoe2LeaguesServerSide(entries);
}

async function fetchJsonStrict(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const contentType = upstream.headers?.get?.('content-type') ?? '';
    if (!upstream.ok) {
      const ctNote = /text\/html/i.test(contentType) ? ' (HTML/blocked)' : '';
      return {
        ok: false,
        reason: `HTTP ${upstream.status}${ctNote}`,
        data: null,
      };
    }

    if (contentType && !/json/i.test(contentType)) {
      return {
        ok: false,
        reason: `non-JSON content-type (${contentType.split(';')[0].trim()})`,
        data: null,
      };
    }

    try {
      const data = await upstream.json();
      return { ok: true, reason: null, data };
    } catch {
      return { ok: false, reason: 'invalid JSON body', data: null };
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      reason: isAbort ? 'request timed out' : 'network error',
      data: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const details = [];

  // 1. Official PoE 2 Trade leagues endpoint
  const officialRes = await fetchJsonStrict(OFFICIAL_POE2_TRADE_LEAGUES_URL);
  if (officialRes.ok) {
    const leagues = extractPoe2LeaguesFromTradePayload(officialRes.data);
    if (leagues.length > 0) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=3600, stale-while-revalidate=86400'
      );
      return res.status(200).json({ leagues, source: 'official' });
    }
    details.push('official: returned 0 PoE 2 trade leagues');
  } else {
    details.push(`official: ${officialRes.reason}`);
  }

  // 2. Server-side fallback to poe2scout.com (no browser CORS restrictions server-side)
  const scoutRes = await fetchJsonStrict(POE2SCOUT_LEAGUES_URL);
  if (scoutRes.ok) {
    const leagues = extractPoe2LeaguesFromScoutPayload(scoutRes.data);
    if (leagues.length > 0) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=3600, stale-while-revalidate=86400'
      );
      return res.status(200).json({ leagues, source: 'poe2scout' });
    }
    details.push('poe2scout: returned 0 PoE 2 trade leagues');
  } else {
    details.push(`poe2scout: ${scoutRes.reason}`);
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(502).json({
    error: 'Upstream league sources unavailable',
    details,
  });
}
