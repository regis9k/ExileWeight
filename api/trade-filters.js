const OFFICIAL_POE2_TRADE_FILTERS_URL =
  'https://www.pathofexile.com/api/trade2/data/filters';

const OFFICIAL_POE_USER_AGENT =
  'OAuth exileweight/1.0 (contact: github.com/regis9k/ExileWeight)';

/**
 * Extracts `type_filters -> category` options (`{ id, text }[]`) from the official
 * https://www.pathofexile.com/api/trade2/data/filters JSON payload.
 */
export function extractTradeCategoryOptionsFromFiltersPayload(payload) {
  const result = Array.isArray(payload?.result) ? payload.result : [];
  const options = [];
  const seen = new Set();

  for (const group of result) {
    if (!group || typeof group !== 'object') continue;
    const filters = Array.isArray(group.filters) ? group.filters : [];
    for (const filter of filters) {
      if (!filter || typeof filter !== 'object') continue;
      if (filter.id !== 'category') continue;
      const rawOptions = Array.isArray(filter.option?.options)
        ? filter.option.options
        : [];
      for (const opt of rawOptions) {
        if (!opt || typeof opt !== 'object') continue;
        const id = typeof opt.id === 'string' ? opt.id.trim() : '';
        const text = typeof opt.text === 'string' ? opt.text.trim() : '';
        if (!id || !text) continue;
        const key = id.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        options.push({ id, text });
      }
    }
  }

  return options;
}

async function fetchFiltersJsonStrict(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': OFFICIAL_POE_USER_AGENT,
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

  const upstream = await fetchFiltersJsonStrict(OFFICIAL_POE2_TRADE_FILTERS_URL);
  if (upstream.ok) {
    const categories = extractTradeCategoryOptionsFromFiltersPayload(upstream.data);
    if (categories.length > 0) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, s-maxage=3600, stale-while-revalidate=86400'
      );
      return res.status(200).json({ categories, source: 'official' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(502).json({
      error: 'Official Trade filters returned 0 category options',
    });
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(502).json({
    error: 'Upstream Trade filters unavailable',
    detail: upstream.reason,
  });
}
