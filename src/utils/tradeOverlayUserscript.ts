/**
 * Pure generator for the bundled Tampermonkey userscript (`ExileWeight Trade Overlay`).
 * Also exports the exact colon-optional stat-extraction regexes & parser so unit tests
 * verify the live DOM extraction behavior directly against PoE 2 Trade text formats
 * (including CSS `::after` colon-stripped strings like `"Evasion271"` and `"Energy Shield60"`).
 */

export type ExtractedOverlayStats = Partial<
  Record<'ar' | 'ev' | 'es' | 'pdps' | 'edps' | 'dps', number>
>;

export const OVERLAY_ELEMENT_STAT_REGEXES = {
  pdps: /^physical\s*dps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  edps: /^elemental\s*dps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  dps: /^dps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  ar: /^armour\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  ev: /^evasion(?:\s*rating)?\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  es: /^energy\s*shield\s*:?\s*([\d,]+(?:\.\d+)?)/i,
} as const;

export const OVERLAY_CONTAINER_STAT_REGEXES = {
  pdps: /\bphysical\s*dps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  edps: /\belemental\s*dps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  dps: /\bdps\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  ar: /\barmour\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  ev: /\bevasion(?:\s*rating)?\s*:?\s*([\d,]+(?:\.\d+)?)/i,
  es: /\benergy\s*shield\s*:?\s*([\d,]+(?:\.\d+)?)/i,
} as const;

function parseCleanFloat(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseFloat(raw.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/**
 * Pure TypeScript twin of the Layer 2 + Layer 3 stat-line parser embedded in the userscript.
 * Handles both colon-present (`"Evasion: 271"`, `"Physical DPS: 458.54"`) and CSS `::after`
 * colon-stripped (`"Evasion271"`, `"Energy Shield60"`, `"Evasion Rating226"`, `"Physical DPS458.54"`) text.
 */
export function parseOverlayStatsFromText(
  linesOrText: string | string[]
): ExtractedOverlayStats {
  const out: ExtractedOverlayStats = {};
  const lines = Array.isArray(linesOrText) ? linesOrText : [linesOrText];

  // Layer 2: anchored line-by-line scan
  for (const rawLine of lines) {
    const clean = rawLine.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    let m: RegExpMatchArray | null;
    if (out.pdps === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.pdps))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.pdps = v;
      continue;
    }
    if (out.edps === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.edps))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.edps = v;
      continue;
    }
    if (out.dps === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.dps))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.dps = v;
      continue;
    }
    if (out.ar === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.ar))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.ar = v;
      continue;
    }
    if (out.ev === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.ev))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.ev = v;
      continue;
    }
    if (out.es === undefined && (m = clean.match(OVERLAY_ELEMENT_STAT_REGEXES.es))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.es = v;
      continue;
    }
  }

  // Layer 3: container full-text fallback (stripping Physical/Elemental DPS before standalone DPS)
  const joined = lines
    .join(' | ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (joined) {
    let m: RegExpMatchArray | null;
    if (out.pdps === undefined && (m = joined.match(OVERLAY_CONTAINER_STAT_REGEXES.pdps))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.pdps = v;
    }
    if (out.edps === undefined && (m = joined.match(OVERLAY_CONTAINER_STAT_REGEXES.edps))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.edps = v;
    }
    if (out.dps === undefined) {
      const stripped = joined
        .replace(/\bphysical\s*dps\s*:?\s*[\d,]+(?:\.\d+)?/gi, ' ')
        .replace(/\belemental\s*dps\s*:?\s*[\d,]+(?:\.\d+)?/gi, ' ');
      if ((m = stripped.match(OVERLAY_CONTAINER_STAT_REGEXES.dps))) {
        const v = parseCleanFloat(m[1]);
        if (v !== null) out.dps = v;
      }
    }
    if (out.ar === undefined && (m = joined.match(OVERLAY_CONTAINER_STAT_REGEXES.ar))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.ar = v;
    }
    if (out.ev === undefined && (m = joined.match(OVERLAY_CONTAINER_STAT_REGEXES.ev))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.ev = v;
    }
    if (out.es === undefined && (m = joined.match(OVERLAY_CONTAINER_STAT_REGEXES.es))) {
      const v = parseCleanFloat(m[1]);
      if (v !== null) out.es = v;
    }
  }

  return out;
}

/**
 * Generates the complete, self-contained Tampermonkey `.user.js` script synced to `appVersion`.
 */
export function buildTradeOverlayUserscript(appVersion: string): string {
  const safeVersion = (appVersion || '1.038').trim();
  return `// ==UserScript==
// @name         ExileWeight Trade Overlay
// @namespace    https://exileweight.local/
// @version      ${safeVersion}
// @description  Displays Mods %, Holistic %, and Hyb % directly on PoE 2 Trade item cards from ExileWeight #ew= links
// @match        https://www.pathofexile.com/trade2*
// @match        https://pathofexile.com/trade2*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'exileweight_trade_overlay_ctx_v1';
  const PILL_CLASS = 'ew-overlay-pill';
  const STYLE_ID = 'ew-overlay-style-v1';

  const METRIC_LABELS = {
    ar: 'AR',
    ev: 'EV',
    es: 'ES',
    ar_ev: 'AR/EV',
    ar_es: 'AR/ES',
    ev_es: 'EV/ES',
    pdps: 'pDPS',
    edps: 'eDPS',
    dps: 'DPS',
  };

  const DUAL_AXES = {
    ar_ev: ['ar', 'ev'],
    ar_es: ['ar', 'es'],
    ev_es: ['ev', 'es'],
  };

  const DATA_FIELD_MAP = {
    ar: ['ar', 'armour'],
    ev: ['ev', 'evasion'],
    es: ['es', 'energy_shield'],
    pdps: ['pdps'],
    edps: ['edps'],
    dps: ['dps'],
  };

  const ELEMENT_REGEXES = {
    pdps: /^physical\\s*dps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    edps: /^elemental\\s*dps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    dps: /^dps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    ar: /^armour\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    ev: /^evasion(?:\\s*rating)?\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    es: /^energy\\s*shield\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
  };

  const CONTAINER_REGEXES = {
    pdps: /\\bphysical\\s*dps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    edps: /\\belemental\\s*dps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    dps: /\\bdps\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    ar: /\\barmour\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    ev: /\\bevasion(?:\\s*rating)?\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
    es: /\\benergy\\s*shield\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)/i,
  };

  const WEAPON_RUNE_RE = /increased\\s+physical\\s+damage|adds\\s+\\d+\\s+to\\s+\\d+[^\\n]*damage|increased\\s+attack\\s+speed/i;
  const DEFENCE_RUNE_RE = /increased\\s+(?:armour|evasion|energy\\s+shield)|\\+\\d+\\s+to\\s+(?:armour|evasion|energy\\s+shield)/i;
  const BONDED_PREFIX_RE = /^\\s*bonded\\s*:/i;

  let currentCtx = null;
  let currentCtxSig = '';
  let scanTimer = null;

  function normText(s) {
    return typeof s === 'string' ? s.replace(/\\u00a0/g, ' ').replace(/\\s+/g, ' ').trim() : '';
  }

  function parseFloatClean(raw) {
    if (!raw) return null;
    const n = Number.parseFloat(String(raw).replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  function decodeBase64UrlUtf8(token) {
    const clean = String(token || '').trim();
    if (!clean || !/^[A-Za-z0-9_-]+$/.test(clean)) return null;
    const base64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const pad = (4 - (base64.length % 4)) % 4;
    const binary = atob(base64 + '='.repeat(pad));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function parseOverlayContextFromHash(hashStr) {
    const raw = String(hashStr || '');
    const m = raw.match(/(?:^#|&)ew=([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try {
      const json = decodeBase64UrlUtf8(m[1]);
      if (!json) return null;
      const obj = JSON.parse(json);
      if (!obj || obj.v !== 1 || (obj.m !== 'r' && obj.m !== 'u')) return null;
      const hw = typeof obj.hw === 'number' && Number.isFinite(obj.hw)
        ? Math.max(0, Math.min(100, Math.round(obj.hw)))
        : 50;
      return { ...obj, hw };
    } catch {
      return null;
    }
  }

  function captureContextFromLocation() {
    const fromHash = parseOverlayContextFromHash(window.location.hash);
    if (fromHash) {
      currentCtx = fromHash;
      currentCtxSig = JSON.stringify(fromHash);
      try {
        sessionStorage.setItem(STORAGE_KEY, currentCtxSig);
      } catch {
        // Ignore storage errors
      }
      return true;
    }
    if (!currentCtx) {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.v === 1 && (parsed.m === 'r' || parsed.m === 'u')) {
            currentCtx = parsed;
            currentCtxSig = saved;
            return true;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    return Boolean(currentCtx);
  }

  // Capture #ew=... immediately at document-start before Trade SPA mutates URL hash
  captureContextFromLocation();

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const head = document.head || document.documentElement;
    if (!head) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = \`
      .\${PILL_CLASS} {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 8px;
        padding: 1px 7px;
        border-radius: 4px;
        background: rgba(16, 16, 24, 0.92);
        border: 1px solid rgba(200, 155, 60, 0.55);
        color: #ecebe6;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        line-height: 1.4;
        vertical-align: middle;
        cursor: help;
        white-space: nowrap;
      }
      .\${PILL_CLASS} .ew-sep { color: #66635c; }
      .\${PILL_CLASS} .ew-hi { color: #34d399; font-weight: 600; }
      .\${PILL_CLASS} .ew-mid { color: #f0c76b; font-weight: 600; }
      .\${PILL_CLASS} .ew-lo { color: #f87171; font-weight: 600; }
      .\${PILL_CLASS} .ew-hyb { color: #e0b455; font-weight: 700; }
      .\${PILL_CLASS} .ew-rune { color: #f59e0b; font-weight: 700; margin-left: 1px; }
    \`;
    head.appendChild(style);
  }

  function pctColorClass(pct) {
    if (pct >= 75) return 'ew-hi';
    if (pct >= 55) return 'ew-mid';
    return 'ew-lo';
  }

  function extractWeightedSum(row) {
    const fieldEl = row.querySelector('[data-field="statgroup.0"], [data-field="weighted_sum"]');
    if (fieldEl) {
      const m = normText(fieldEl.innerText || fieldEl.textContent).match(/(-?[\\d,]+(?:\\.\\d+)?)/);
      const v = m ? parseFloatClean(m[1]) : null;
      if (v !== null) return v;
    }

    const candidates = row.querySelectorAll('.itemPopupAdditional span, .itemPopupAdditional div, .middle span, .middle div');
    for (const el of candidates) {
      if (el.classList && el.classList.contains(PILL_CLASS)) continue;
      if (el.closest && el.closest('.' + PILL_CLASS)) continue;
      const texts = [normText(el.innerText), normText(el.textContent)];
      for (const txt of texts) {
        if (!txt || txt.length > 64) continue;
        const m = txt.match(/^sum\\s*:?\\s*(-?[\\d,]+(?:\\.\\d+)?)/i);
        if (m) {
          const v = parseFloatClean(m[1]);
          if (v !== null) return v;
        }
      }
    }

    const additional = row.querySelector('.itemPopupAdditional');
    if (additional) {
      const clone = additional.cloneNode(true);
      clone.querySelectorAll('.' + PILL_CLASS).forEach((n) => n.remove());
      const txt = normText(clone.textContent);
      const m = txt.match(/\\bsum\\s*:?\\s*(-?[\\d,]+(?:\\.\\d+)?)/i);
      if (m) {
        const v = parseFloatClean(m[1]);
        if (v !== null) return v;
      }
    }
    return null;
  }

  function scanContainerText(stats, text) {
    const clean = normText(text);
    if (!clean) return;
    let m;
    if (stats.pdps === undefined && (m = clean.match(CONTAINER_REGEXES.pdps))) {
      const v = parseFloatClean(m[1]);
      if (v !== null) stats.pdps = v;
    }
    if (stats.edps === undefined && (m = clean.match(CONTAINER_REGEXES.edps))) {
      const v = parseFloatClean(m[1]);
      if (v !== null) stats.edps = v;
    }
    if (stats.dps === undefined) {
      const stripped = clean
        .replace(/\\bphysical\\s*dps\\s*:?\\s*[\\d,]+(?:\\.\\d+)?/gi, ' ')
        .replace(/\\belemental\\s*dps\\s*:?\\s*[\\d,]+(?:\\.\\d+)?/gi, ' ');
      if ((m = stripped.match(CONTAINER_REGEXES.dps))) {
        const v = parseFloatClean(m[1]);
        if (v !== null) stats.dps = v;
      }
    }
    if (stats.ar === undefined && (m = clean.match(CONTAINER_REGEXES.ar))) {
      const v = parseFloatClean(m[1]);
      if (v !== null) stats.ar = v;
    }
    if (stats.ev === undefined && (m = clean.match(CONTAINER_REGEXES.ev))) {
      const v = parseFloatClean(m[1]);
      if (v !== null) stats.ev = v;
    }
    if (stats.es === undefined && (m = clean.match(CONTAINER_REGEXES.es))) {
      const v = parseFloatClean(m[1]);
      if (v !== null) stats.es = v;
    }
  }

  function extractHolisticStats(row) {
    const stats = {};
    const additional = row.querySelector('.itemPopupAdditional');
    const propEls = Array.from(row.querySelectorAll('.itemPopupContainer .property'));

    // Layer 1: Explicit [data-field] lookup inside .itemPopupAdditional and .property elements ONLY
    const layer1Roots = [];
    if (additional) layer1Roots.push(additional);
    for (const p of propEls) layer1Roots.push(p);

    for (const key of Object.keys(DATA_FIELD_MAP)) {
      if (stats[key] !== undefined) continue;
      for (const field of DATA_FIELD_MAP[key]) {
        for (const root of layer1Roots) {
          const el = root.matches && root.matches(\`[data-field="\${field}"]\`)
            ? root
            : root.querySelector(\`[data-field="\${field}"]\`);
          if (!el) continue;
          const m = normText(el.innerText || el.textContent).match(/([\\d,]+(?:\\.\\d+)?)/);
          const v = m ? parseFloatClean(m[1]) : null;
          if (v !== null) {
            stats[key] = v;
            break;
          }
        }
        if (stats[key] !== undefined) break;
      }
    }

    // Layer 2: Element-level scan (innerText AND textContent) with optional colon & space (CSS ::after fix)
    const layer2Els = [];
    if (additional) {
      layer2Els.push(...Array.from(additional.querySelectorAll('span, div, p')));
    }
    for (const p of propEls) {
      layer2Els.push(p);
    }

    for (const el of layer2Els) {
      if (el.classList && el.classList.contains(PILL_CLASS)) continue;
      if (el.closest && el.closest('.' + PILL_CLASS)) continue;
      const candidates = [normText(el.innerText), normText(el.textContent)];
      for (const txt of candidates) {
        if (!txt || txt.length > 80) continue;
        let m;
        if (stats.pdps === undefined && (m = txt.match(ELEMENT_REGEXES.pdps))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.pdps = v;
        } else if (stats.edps === undefined && (m = txt.match(ELEMENT_REGEXES.edps))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.edps = v;
        } else if (stats.dps === undefined && (m = txt.match(ELEMENT_REGEXES.dps))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.dps = v;
        } else if (stats.ar === undefined && (m = txt.match(ELEMENT_REGEXES.ar))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.ar = v;
        } else if (stats.ev === undefined && (m = txt.match(ELEMENT_REGEXES.ev))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.ev = v;
        } else if (stats.es === undefined && (m = txt.match(ELEMENT_REGEXES.es))) {
          const v = parseFloatClean(m[1]);
          if (v !== null) stats.es = v;
        }
      }
    }

    // Layer 3: Container full-text fallback on .itemPopupAdditional, then .itemPopupContainer .property ONLY
    if (additional) {
      const clone = additional.cloneNode(true);
      clone.querySelectorAll('.' + PILL_CLASS).forEach((n) => n.remove());
      scanContainerText(stats, clone.textContent);
    }
    if (propEls.length > 0) {
      const propText = propEls.map((p) => normText(p.innerText || p.textContent)).join(' | ');
      scanContainerText(stats, propText);
    }

    return stats;
  }

  function hasInflatingRune(row, hm) {
    if (!hm) return false;
    const isWeapon = hm === 'pdps' || hm === 'edps' || hm === 'dps';
    const re = isWeapon ? WEAPON_RUNE_RE : DEFENCE_RUNE_RE;
    const runeEls = row.querySelectorAll('.runeMod');
    for (const el of runeEls) {
      const txt = normText(el.innerText || el.textContent);
      if (!txt || BONDED_PREFIX_RE.test(txt)) continue;
      if (re.test(txt)) return true;
    }
    return false;
  }

  function formatNum(n) {
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  }

  function renderRow(row) {
    if (!currentCtx) return;
    const existingAdditional = row.querySelector('.itemPopupAdditional');
    const existingPill = row.querySelector('.' + PILL_CLASS);
    if (existingPill && row.dataset.ewSig === currentCtxSig) {
      return;
    }

    const sumVal = extractWeightedSum(row);
    const stats = extractHolisticStats(row);

    let modsPct = null;
    const tooltipLines = [];
    if (currentCtx.n) {
      tooltipLines.push(\`ExileWeight: \${currentCtx.n}\`);
    }

    if (currentCtx.m === 'u') {
      const uMin = typeof currentCtx.uMin === 'number' ? currentCtx.uMin : 0;
      const uMax = typeof currentCtx.uMax === 'number' ? currentCtx.uMax : 0;
      const span = uMax - uMin;
      if (sumVal !== null && span > 0) {
        modsPct = Math.round(((sumVal - uMin) / span) * 100);
        tooltipLines.push(\`Roll: \${formatNum(sumVal)} [\${formatNum(uMin)}..\${formatNum(uMax)}] (\${modsPct}%)\`);
      }
    } else if (typeof currentCtx.wMax === 'number' && currentCtx.wMax > 0 && sumVal !== null) {
      modsPct = Math.round((sumVal / currentCtx.wMax) * 100);
      tooltipLines.push(\`Mods: \${formatNum(sumVal)} / \${formatNum(currentCtx.wMax)} (\${modsPct}%)\`);
    }

    let holisticPct = null;
    let holisticLabel = null;
    const hm = currentCtx.hm;
    const runeInflated = hasInflatingRune(row, hm);

    if (hm && typeof currentCtx.hMax === 'number' && currentCtx.hMax > 0) {
      holisticLabel = METRIC_LABELS[hm] || hm.toUpperCase();
      if (DUAL_AXES[hm]) {
        const [k1, k2] = DUAL_AXES[hm];
        const v1 = stats[k1];
        const v2 = stats[k2];
        const m1 = currentCtx.hMax;
        const m2 = currentCtx.hMax2;
        const p1 = v1 !== undefined && m1 > 0 ? (v1 / m1) * 100 : null;
        const p2 = v2 !== undefined && typeof m2 === 'number' && m2 > 0 ? (v2 / m2) * 100 : null;
        if (p1 !== null && p2 !== null) {
          holisticPct = Math.round((p1 + p2) / 2);
          tooltipLines.push(
            \`\${METRIC_LABELS[k1]}: \${formatNum(v1)} / \${formatNum(m1)} (\${Math.round(p1)}%) | \${METRIC_LABELS[k2]}: \${formatNum(v2)} / \${formatNum(m2)} (\${Math.round(p2)}%) -> Avg \${holisticPct}%\`
          );
        } else if (p1 !== null) {
          holisticPct = Math.round(p1);
          tooltipLines.push(\`\${METRIC_LABELS[k1]}: \${formatNum(v1)} / \${formatNum(m1)} (\${holisticPct}%) | \${METRIC_LABELS[k2]}: stat not found\`);
        } else if (p2 !== null) {
          holisticPct = Math.round(p2);
          tooltipLines.push(\`\${METRIC_LABELS[k1]}: stat not found | \${METRIC_LABELS[k2]}: \${formatNum(v2)} / \${formatNum(m2)} (\${holisticPct}%)\`);
        } else {
          tooltipLines.push(\`Holistic (\${hm}): stat not found\`);
        }
      } else {
        const val = stats[hm];
        if (val !== undefined) {
          holisticPct = Math.round((val / currentCtx.hMax) * 100);
          tooltipLines.push(\`\${holisticLabel}: \${formatNum(val)} / \${formatNum(currentCtx.hMax)} (\${holisticPct}%)\`);
        } else {
          tooltipLines.push(\`Holistic (\${hm}): stat not found\`);
        }
      }
      if (runeInflated && holisticPct !== null) {
        tooltipLines.push('* Includes non-Bonded socketed rune(s)');
      }
    }

    let hybPct = null;
    if (modsPct !== null && holisticPct !== null) {
      const hw = typeof currentCtx.hw === 'number' ? currentCtx.hw : 50;
      const mw = 100 - hw;
      hybPct = Math.round((holisticPct * hw + modsPct * mw) / 100);
      tooltipLines.push(\`Hyb (\${hw}/\${mw}): \${hybPct}%\`);
    }

    if (modsPct === null && holisticPct === null) {
      if (existingPill) existingPill.remove();
      row.dataset.ewSig = currentCtxSig;
      return;
    }

    const pill = existingPill || document.createElement('span');
    pill.className = PILL_CLASS;
    pill.title = tooltipLines.join('\\n');
    pill.textContent = '';

    const parts = [];
    if (modsPct !== null) {
      parts.push({ label: 'Mods', pct: modsPct, cls: pctColorClass(modsPct), rune: false });
    }
    if (holisticPct !== null && holisticLabel) {
      parts.push({ label: holisticLabel, pct: holisticPct, cls: pctColorClass(holisticPct), rune: runeInflated });
    }
    if (hybPct !== null) {
      parts.push({ label: 'Hyb', pct: hybPct, cls: 'ew-hyb', rune: false });
    }

    parts.forEach((part, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'ew-sep';
        sep.textContent = ' · ';
        pill.appendChild(sep);
      }
      const span = document.createElement('span');
      span.className = part.cls;
      span.textContent = \`\${part.label} \${part.pct}%\`;
      if (part.rune) {
        const star = document.createElement('span');
        star.className = 'ew-rune';
        star.textContent = '*';
        span.appendChild(star);
      }
      pill.appendChild(span);
    });

    let host = existingAdditional;
    if (!host) {
      host = row.querySelector('.ew-overlay-fallback-bar');
      if (!host) {
        const container =
          row.querySelector('.middle .itemPopupContainer') ||
          row.querySelector('.itemPopupContainer') ||
          row.querySelector('.middle');
        if (!container) {
          row.dataset.ewSig = currentCtxSig;
          return;
        }
        host = document.createElement('div');
        host.className = 'ew-overlay-fallback-bar';
        host.style.cssText = 'display:flex;justify-content:flex-end;padding:3px 6px;';
        container.appendChild(host);
      }
    }

    if (!existingPill) {
      host.appendChild(pill);
    }
    row.dataset.ewSig = currentCtxSig;
  }

  function scanAllRows() {
    if (!currentCtx) return;
    injectStyles();
    const rows = document.querySelectorAll('.resultset .row');
    for (const row of rows) {
      renderRow(row);
    }
  }

  function scheduleScan() {
    if (scanTimer !== null) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = null;
      scanAllRows();
    }, 120);
  }

  function startObserver() {
    if (!document.body) {
      window.addEventListener('DOMContentLoaded', startObserver, { once: true });
      return;
    }
    injectStyles();
    scanAllRows();
    const observer = new MutationObserver(() => {
      if (currentCtx) scheduleScan();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener('hashchange', () => {
    if (captureContextFromLocation()) {
      document.querySelectorAll('.resultset .row').forEach((r) => {
        delete r.dataset.ewSig;
      });
      scanAllRows();
    }
  });

  startObserver();
})();
`;
}
