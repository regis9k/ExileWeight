import {
  BaseItemEntry,
  DefenseSubtype,
  ItemCategoryMeta,
  MetaPresetSection,
  ModDefinition,
  SelectedModConfig,
  VmaxOverrides,
} from '../types/poe2';
import {
  getCategoryAffixCaps,
  getDefenseSubtypeShortLabel,
  hasBaseTypeTagFiltering,
  isEndgameFarmingCategory,
  isFlaskOrCharmCategory,
  isRelicCategory,
  isTabletCategory,
  isWaystoneCategory,
} from '../data/categories';
import { resolveSafeWaystoneTierRange } from './numberInput';
import { normalizeMetaModDisplayText } from './metaPresetEngine';
import {
  AI_PROMPT_EXCLUDED_PSEUDO_NORM_SET,
  MODE_HEADERS,
  MOD_HEADERS,
  MULT_HEADERS,
  MetaDecimalSeparator,
  MetaDetectedFormat,
  MetaExportScope,
  MetaExportSectionCode,
  MetaImportMode,
  SECTION_HEADERS,
  detectFormatAndSplitRows,
  extractCandidateLines,
  formatExportMultiplier,
  normalizeHeaderCell,
  parseImportMultCell,
  parseSectionToken,
  sanitizeTsvCell,
  stripCellDecorators,
} from './metaPresetTextCodec';
import { resolveModConstraintMode } from './modConstraintMode';
import {
  INDIVIDUAL_ATTRIBUTE_PSEUDO_KINDS,
  INDIVIDUAL_ELE_RES_PSEUDO_KINDS,
} from './pseudoResistances';
import { POE2_TRADE_STAT_FILTER_BUDGET } from './tradeUrlBuilder';
import { computeModRollSummary, isModEligibleForBaseType } from './weightCalculator';

export type RareExportSectionCode = MetaExportSectionCode;
export type RareExportScope = MetaExportScope;
export type RareDecimalSeparator = MetaDecimalSeparator;
export type RareImportMode = MetaImportMode;
export type RareDetectedFormat = MetaDetectedFormat;

export interface RarePoolEntry {
  mod: ModDefinition;
  sectionCode: RareExportSectionCode;
  section: MetaPresetSection;
  normalizedText: string;
  rangeDisplay: string;
  isHolisticSuppressed: boolean;
}

export interface RarePresetExportPool {
  category: ItemCategoryMeta;
  baseType: string;
  defenseSubtype: DefenseSubtype;
  maxIlvl: number;
  entries: RarePoolEntry[];
  byModId: Map<string, RarePoolEntry>;
  holisticLocalModIds: ReadonlySet<string>;
  holisticSummaryLabel: string | null;
  allCategoryMods: ModDefinition[];
  categoryBases: BaseItemEntry[];
}

export interface RarePresetExportResult {
  tsvText: string;
  rowCount: number;
  selectedCount: number;
  totalPoolCount: number;
}

export interface RarePresetAiPromptContext {
  category: ItemCategoryMeta;
  baseType?: string;
  defenseSubtype?: DefenseSubtype;
  maxIlvl: number;
  presetName?: string | null;
  holisticActive?: boolean;
  holisticSummaryLabel?: string | null;
  /**
   * Normalized (`normalizeMetaModDisplayText`) texts or raw display texts of `IN HOLISTIC`
   * local mods to strip automatically from the AI prompt TSV when Holistic is active.
   */
  holisticExcludedModTexts?: ReadonlyArray<string>;
  /** Active Waystone Tier Min/Max filter values (when Category is `map.waystone`). */
  waystoneTierMin?: string;
  waystoneTierMax?: string;
}

export interface RareImportWarning {
  lineNumber: number;
  rawText: string;
  reason: string;
  severity: 'warning' | 'info';
}

export interface RareImportPreviewChange {
  modId: string;
  sectionCode: RareExportSectionCode;
  section: MetaPresetSection;
  text: string;
  action: 'weighted' | 'req' | 'not' | 'clear';
  multiplier: number;
  reqMin: string;
  isChanged: boolean;
}

export interface RarePresetImportResult {
  nextSelectedMods: SelectedModConfig[];
  weightedCount: number;
  bonusCount: number;
  penaltyCount: number;
  reqCount: number;
  notCount: number;
  countModeCount: number;
  totalActiveCount: number;
  estimatedTradeStatCount: number;
  clearedCount: number;
  unchangedCount: number;
  matchedRowCount: number;
  changes: RareImportPreviewChange[];
  warnings: RareImportWarning[];
  detectedFormat: RareDetectedFormat;
  hasTableData: boolean;
}

const RARE_TSV_HEADER = 'Section\tMod\tMult\tMode\tRange';
const MIN_HEADERS = new Set(['min', 'reqmin', 'minroll', 'minimum', 'minval', 'minvalue']);
const RANGE_HEADERS = new Set(['range', 'roll', 'rolls', 'values', 'span', 'tier', 'tiers']);

/**
 * Returns true for non-combat farming & utility categories (Precursor Tablet, Relic, Charm, Life/Mana Flask)
 * that use the tailored Farming / Utility AI prompt profile instead of the Combat Gear profile.
 */
export function isFarmingUtilityCategory(
  categoryOrId: ItemCategoryMeta | string | undefined | null
): boolean {
  return isFlaskOrCharmCategory(categoryOrId) || isEndgameFarmingCategory(categoryOrId);
}

/**
 * Maps a ModDefinition to its canonical 5-column TSV Section code and family.
 */
export function getRareExportSection(mod: ModDefinition): {
  sectionCode: RareExportSectionCode;
  section: MetaPresetSection;
} {
  if (mod.isPseudo) {
    return { sectionCode: 'PSEUDO', section: 'pseudo' };
  }
  if (mod.pool === 'desecrated') {
    return {
      sectionCode: mod.affixType === 'suffix' ? 'DESEC_SUF' : 'DESEC_PRE',
      section: 'desecrated',
    };
  }
  if (mod.pool === 'otherworldly') {
    return {
      sectionCode: mod.affixType === 'suffix' ? 'OTHERWORLDLY_SUF' : 'OTHERWORLDLY_PRE',
      section: 'otherworldly',
    };
  }
  if (mod.pool === 'genesis') {
    return {
      sectionCode: mod.affixType === 'suffix' ? 'GENESIS_SUF' : 'GENESIS_PRE',
      section: 'genesis',
    };
  }
  if (mod.pool === 'essence') {
    return {
      sectionCode: mod.affixType === 'suffix' ? 'ESSENCE_SUF' : 'ESSENCE_PRE',
      section: 'essence',
    };
  }
  if (mod.pool === 'corrupted') {
    return { sectionCode: 'VAAL', section: 'corrupted' };
  }
  return {
    sectionCode: mod.affixType === 'suffix' ? 'BASE_SUF' : 'BASE_PRE',
    section: 'base',
  };
}

function formatRareExportRange(
  mod: ModDefinition,
  maxIlvl: number,
  vmaxOverride?: number
): string {
  if (mod.isPseudo && mod.pseudoMeta?.isModifierCount) {
    return '100 pts/count';
  }
  const summary = computeModRollSummary(mod, maxIlvl, mod.isPseudo ? undefined : vmaxOverride);
  if (summary.availableTiers.length === 0) return '';

  if (mod.isPseudo) {
    const raw = sanitizeTsvCell(summary.rangeDisplay || '');
    if (!raw) return '';
    const cleaned = raw.replace(/\s*[–—]\s*/g, '-').trim();
    if (summary.minRollDisplay === summary.maxRollDisplay && summary.maxRollDisplay !== '—') {
      return `T1 ${summary.maxRollDisplay}`;
    }
    return cleaned;
  }

  return sanitizeTsvCell(summary.rangeDisplay || '')
    .replace(/\s*[–—]\s*/g, '-')
    .replace(/\s*-\s*/g, '-')
    .trim();
}

/**
 * Builds the canonical section-ordered narrowed pool for the active `Rare / Craft` state.
 * Strictly includes ONLY mods rollable at `maxIlvl` within `(category, baseType, defenseSubtype)`.
 */
export function buildRarePresetExportPool(params: {
  category: ItemCategoryMeta;
  baseType: string;
  defenseSubtype: DefenseSubtype;
  maxIlvl: number;
  categoryMods: ModDefinition[];
  selectedMods?: SelectedModConfig[];
  vmaxOverrides?: VmaxOverrides;
  holisticLocalModIds?: ReadonlySet<string> | null;
  holisticSummaryLabel?: string | null;
  allCategoryMods?: ModDefinition[];
  categoryBases?: BaseItemEntry[];
}): RarePresetExportPool {
  const {
    category,
    baseType,
    defenseSubtype,
    maxIlvl,
    categoryMods,
    selectedMods = [],
    vmaxOverrides = {},
    holisticLocalModIds,
    holisticSummaryLabel = null,
    allCategoryMods = categoryMods,
    categoryBases = [],
  } = params;

  const selectedIdSet = new Set(selectedMods.map((s) => s.modId));
  const activeHolisticSet = holisticLocalModIds ?? new Set<string>();

  const buckets: Record<RareExportSectionCode, RarePoolEntry[]> = {
    PSEUDO: [],
    BASE_PRE: [],
    BASE_SUF: [],
    DESEC_PRE: [],
    DESEC_SUF: [],
    OTHERWORLDLY_PRE: [],
    OTHERWORLDLY_SUF: [],
    GENESIS_PRE: [],
    GENESIS_SUF: [],
    ESSENCE_PRE: [],
    ESSENCE_SUF: [],
    VAAL: [],
  };

  for (const mod of categoryMods) {
    // Keep non-exclusive duplicate essence mods out of the exported table unless explicitly selected
    if (
      !mod.isPseudo &&
      mod.pool === 'essence' &&
      !mod.isCustom &&
      mod.isExclusiveEssence === false &&
      !selectedIdSet.has(mod.id)
    ) {
      continue;
    }

    const summary = computeModRollSummary(mod, maxIlvl, mod.isPseudo ? undefined : vmaxOverrides[mod.id]);
    if (summary.availableTiers.length === 0) continue;

    const { sectionCode, section } = getRareExportSection(mod);
    buckets[sectionCode].push({
      mod,
      sectionCode,
      section,
      normalizedText: normalizeMetaModDisplayText(mod.text),
      rangeDisplay: formatRareExportRange(mod, maxIlvl, vmaxOverrides[mod.id]),
      isHolisticSuppressed: activeHolisticSet.has(mod.id),
    });
  }

  const orderedCodes: RareExportSectionCode[] = [
    'PSEUDO',
    'BASE_PRE',
    'BASE_SUF',
    'DESEC_PRE',
    'DESEC_SUF',
    'OTHERWORLDLY_PRE',
    'OTHERWORLDLY_SUF',
    'GENESIS_PRE',
    'GENESIS_SUF',
    'ESSENCE_PRE',
    'ESSENCE_SUF',
    'VAAL',
  ];

  const entries: RarePoolEntry[] = [];
  const byModId = new Map<string, RarePoolEntry>();
  for (const code of orderedCodes) {
    for (const entry of buckets[code]) {
      entries.push(entry);
      byModId.set(entry.mod.id, entry);
    }
  }

  return {
    category,
    baseType,
    defenseSubtype,
    maxIlvl,
    entries,
    byModId,
    holisticLocalModIds: activeHolisticSet,
    holisticSummaryLabel,
    allCategoryMods,
    categoryBases,
  };
}

/**
 * Exports the active narrowed `Rare / Craft` mod pool as a 5-column TSV:
 * `Section\tMod\tMult\tMode\tRange`
 */
export function exportRarePresetToTsv(params: {
  pool: RarePresetExportPool;
  selectedMods: SelectedModConfig[];
  scope: RareExportScope;
  decimalSeparator: RareDecimalSeparator;
  excludeHolisticSuppressed?: boolean;
}): RarePresetExportResult {
  const {
    pool,
    selectedMods,
    scope,
    decimalSeparator,
    excludeHolisticSuppressed = false,
  } = params;

  const selectedByModId = new Map<string, SelectedModConfig>();
  for (const sel of selectedMods) {
    selectedByModId.set(sel.modId, sel);
  }

  const lines: string[] = [RARE_TSV_HEADER];
  let selectedCount = 0;
  let totalPoolCount = 0;

  const isWaystone = isWaystoneCategory(pool.category);

  for (const entry of pool.entries) {
    if (excludeHolisticSuppressed && entry.isHolisticSuppressed) continue;
    totalPoolCount += 1;

    const sel = selectedByModId.get(entry.mod.id);
    const resolved = sel ? resolveModConstraintMode(sel) : null;
    const hasActiveMult = Boolean(
      sel &&
        Number.isFinite(sel.multiplier) &&
        (isWaystone ? sel.multiplier !== 0 : sel.multiplier > 0)
    );
    const isNot = resolved?.mode === 'not';
    const isReq = resolved?.mode === 'req';
    const isSelected = Boolean(sel && (isNot || isReq || hasActiveMult));

    if (isSelected) selectedCount += 1;
    if (scope === 'selected' && !isSelected) continue;

    const modCell = sanitizeTsvCell(entry.mod.text);
    const multCell =
      !isNot && hasActiveMult && sel
        ? formatExportMultiplier(sel.multiplier, decimalSeparator, isWaystone)
        : '';

    let modeCell = '';
    if (isNot) {
      modeCell = 'NOT';
    } else if (isReq) {
      const trimmedReqMin = (sel?.reqMin ?? '').trim().replace(/,/g, '.');
      modeCell = trimmedReqMin ? `REQ:${trimmedReqMin}` : 'REQ';
    }

    const rangeCell = entry.rangeDisplay;
    lines.push(`${entry.sectionCode}\t${modCell}\t${multCell}\t${modeCell}\t${rangeCell}`);
  }

  return {
    tsvText: lines.join('\n'),
    rowCount: lines.length - 1,
    selectedCount,
    totalPoolCount,
  };
}

/**
 * Strips the 6 technical modifier-count PSEUDO rows and (when Holistic is active)
 * any `IN HOLISTIC` local mod rows from a TSV string before embedding into the AI prompt.
 */
function filterRareTsvForAiPrompt(
  tsvText: string,
  holisticExcludedNormSet: ReadonlySet<string>
): string {
  const lines = tsvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().split('\n');
  if (lines.length <= 1) return tsvText.trim();

  const kept: string[] = [lines[0]];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const cols = line.split('\t');
    const section = (cols[0] ?? '').trim().toUpperCase();
    const modNorm = normalizeMetaModDisplayText(cols[1] ?? '');

    if (section === 'PSEUDO' && AI_PROMPT_EXCLUDED_PSEUDO_NORM_SET.has(modNorm)) {
      continue;
    }
    if (section !== 'PSEUDO' && holisticExcludedNormSet.has(modNorm)) {
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

function getFarmingSynergyHint(category: ItemCategoryMeta, baseType?: string): string {
  if (isWaystoneCategory(category)) {
    return 'Mark build-bricking Waystone danger mods (e.g. reduced Maximum Resistances, Elemental/Physical Reflect, Less Recovery Rate, Monster Critical / Penetration / Curse / Ground hazards that brick the build in chat) with `Mode = NOT` (blank `Mult`), and weight rewarding farming mods (Item Rarity, Pack Size, Rare/Magic Monsters, Waystone Drop Chance, Experience, Gold, Extra Essences/Shrines/Strongboxes, Abyss/Delirium rewards) with `Mult >= 0.5`.';
  }
  if (isTabletCategory(category)) {
    const baseHint = baseType ? ` for \`${baseType}\`` : '';
    return `Focus on high-impact Atlas farming synergies${baseHint} (e.g. Tribute gained, Deferral cost/speed, extra Rerolls, Pack Size, Item Quantity/Rarity, rare/magic monsters, additional mechanic encounters, or boss/reward multipliers).`;
  }
  if (isRelicCategory(category)) {
    return 'Focus on high-impact Trial of the Sekhemas synergies (e.g. Honour Resistance, Maximum Honour, Merchant has additional choices, reduced Merchant prices, Sacred Water, Movement Speed, Trap/Boss damage reduction, or Boss Damage).';
  }
  return 'Focus on high-impact Flask / Charm utility & uptime synergies (e.g. Charges gained, reduced Charges used, Instant Recovery, Recovery Rate, increased Duration, Guard, or critical status/ailment protection).';
}

/**
 * Wraps a `.`-decimal 5-column TSV table with a zero-friction, category-adaptive AI prompt for Gemini / LLMs.
 * Automatically excludes the 6 technical modifier-count pseudos AND any `IN HOLISTIC` local mods when Holistic is ON.
 */
export function buildRarePresetAiPrompt(
  tsvText: string,
  rareContext: RarePresetAiPromptContext
): string {
  const { category, baseType, defenseSubtype, maxIlvl, holisticActive, holisticSummaryLabel } =
    rareContext;

  const caps = getCategoryAffixCaps(category);
  const farmingUtility = isFarmingUtilityCategory(category);
  const isWaystone = isWaystoneCategory(category);

  const holisticExcludedNormSet = new Set<string>();
  if (holisticActive && rareContext.holisticExcludedModTexts) {
    for (const rawText of rareContext.holisticExcludedModTexts) {
      const norm = normalizeMetaModDisplayText(rawText);
      if (norm) holisticExcludedNormSet.add(norm);
    }
  }

  const filteredTsv = filterRareTsvForAiPrompt(tsvText, holisticExcludedNormSet);

  const itemContextLines: string[] = [`- Category: ${category.label}`];
  if (isWaystone) {
    const tierRange = resolveSafeWaystoneTierRange(
      rareContext.waystoneTierMin,
      rareContext.waystoneTierMax
    );
    if (tierRange.min !== undefined && tierRange.max !== undefined) {
      itemContextLines.push(
        `- Waystone Tier: ${
          tierRange.min === tierRange.max ? `T${tierRange.min}` : `T${tierRange.min}–${tierRange.max}`
        }`
      );
    } else if (tierRange.min !== undefined) {
      itemContextLines.push(`- Waystone Tier: T${tierRange.min}+`);
    } else if (tierRange.max !== undefined) {
      itemContextLines.push(`- Waystone Tier: ≤T${tierRange.max}`);
    }
  }
  if (baseType || hasBaseTypeTagFiltering(category)) {
    itemContextLines.push(`- Base Type: ${baseType || 'Any Base'}`);
  }
  if (category.hasDefenseSubtypes) {
    const defLabel =
      defenseSubtype && defenseSubtype !== 'all'
        ? getDefenseSubtypeShortLabel(defenseSubtype) ?? defenseSubtype.toUpperCase()
        : 'ALL';
    itemContextLines.push(`- Defense Base: ${defLabel}`);
  }
  itemContextLines.push(`- Max ilvl: ${maxIlvl}`);
  itemContextLines.push(
    `- Affix Cap: ${caps.maxPrefixes} Pre + ${caps.maxSuffixes} Suf (max ${caps.maxExplicitMods} explicit mods)`
  );

  if (!farmingUtility && holisticActive) {
    const hLabel = holisticSummaryLabel ? ` (${holisticSummaryLabel})` : '';
    itemContextLines.push(
      `- Holistic: ON${hLabel} — local Defence/DPS mods already handled by Holistic have been omitted from the table below.`
    );
  }

  const sharedModeAndOutputRules: string[] = [
    'MODE COLUMN & STRICT OUTPUT FORMAT RULES (FOR 1-CLICK IMPORT):',
    '- `Mode` column:',
    '  - Leave blank for standard weighted mods (`Mult >= 0.5`).',
    '  - Use `REQ` or `REQ:<min>` (e.g. `REQ:3`) for mandatory affixes that MUST exist on the item (you may also include `Mult >= 0.5` to score its roll, or leave `Mult` blank for filter-only).',
    '  - Use `NOT` (with blank `Mult`) strictly for genuinely bricking or unwanted mods. Never mark merely useless stats as `NOT`.',
    '- ONLY return rows that appear verbatim in the TSV table provided in THIS message — NEVER invent mods or carry over mods from earlier messages or other Base Types.',
    '- NEVER translate, rephrase, or modify values in the `Section` or `Mod` columns — copy them verbatim.',
    '- Return ONLY a single fenced `tsv` code block with header `Section\tMod\tMult\tMode` (`Range` may be omitted), using dot `.` decimals (e.g. `1.5`, `0.5`).',
    '- Return ONLY rows with `Mult >= 0.5` or `Mode` set (`REQ`, `REQ:<min>`, or `NOT`).',
  ];

  if (isWaystone) {
    const waystoneParts: string[] = [
      'GOAL & BUILD CONTEXT: Use the Path of Exile 2 build and endgame mapping/farming strategy we are already discussing in this chat (defensive layers, recovery/leech/regen, ailments, crit, resistances, curses, and farming target). If this is a brand-new conversation with no build/farming context yet, ask me briefly about my build and farming goal before filling the table.',
      '',
      'ITEM CONTEXT:',
      ...itemContextLines,
      '',
      'WAYSTONE "LEAST-BAD 6 MODS + BONUS REWARDS" SIGNED SCORING STRATEGY:',
      '- Every `BASE_PRE` and `BASE_SUF` Waystone mod is a map difficulty downside. Leaving a mod unselected = neutral `0` baseline.',
      '- Do NOT dump 10+ mods into `NOT`! Over-using `NOT` hides almost every 6-mod Waystone on PoE 2 Trade. Instead, use signed weights (`Mult < 0` penalties and `Mult > 0` harmless/reward bonuses) so PoE 2 Trade ranks the safest, highest-value 6-mod Waystones to the top.',
      '',
      '4-TIER CLASSIFICATION RULES:',
      '1. `Mode = NOT` (blank `Mult`) — STRICTLY **2–5 HARD BRICKS MAX**: ONLY mods that genuinely brick or make the map unplayable for this exact build.',
      '2. Negative `Mult` (`-0.5` to `-2.5`, blank `Mode`) — **SOFT PENALTIES (~8–12 mods)**:',
      '   - `-2.0` to `-2.5`: severe / near-brick danger mods (big score penalty, not hard-banned unless truly unplayable).',
      '   - `-1.0` to `-1.9`: painful / risky mods that meaningfully slow down or threaten the build.',
      '   - `-0.5` to `-0.9`: mild nuisance downsides.',
      '3. Positive `Mult` on `BASE_PRE` / `BASE_SUF` (`+0.5` to `+1.0`, blank `Mode`) — **HARMLESS / "FREE" BASE MODS (~6–10 mods)**: difficulty mods this build easily ignores, rewarded with a small positive score so safe 6-mod maps float to the top.',
      '4. Positive `Mult` on `DESEC_PRE` / `VAAL` (`+0.8` to `+2.5`, blank `Mode`) — **TOP FARMING REWARDS (~6–10 mods)**: high-value Abyss, Delirium, Pack Size, Rarity, Rare/Magic Monsters, Waystone Drop Chance, and extra mechanic bonuses matching the farming goal.',
      '',
      'STRICT MAGNITUDE, BUDGET & OUTPUT RULES (FOR 1-CLICK IMPORT):',
      '- Magnitude Floor (`|Mult| >= 0.5`): NEVER assign trivial micro-weights between `-0.4` and `+0.4` (no `0`, `0.2`, `-0.3`). Leave neutral/low-impact mods out of the output.',
      '- PoE 2 Trade Stat Filter Budget Cap (**STRICTLY <= 30 ROWS TOTAL**): Return **28–30 rows MAX TOTAL** across ALL 4 tiers combined (`NOT` + negative penalties + harmless positive base mods + positive rewards) so the Trade search stays safely under PoE 2 Trade\'s ~35 stat filter cap.',
      '- ONLY return rows that appear verbatim in the TSV table provided in THIS message — NEVER invent mods or translate/modify values in the `Section` or `Mod` columns.',
      '- Return ONLY a single fenced `tsv` code block with header `Section\tMod\tMult\tMode` (`Range` may be omitted), using dot `.` decimals (e.g. `-2.0`, `-1.5`, `0.8`, `2.0`).',
      '- Return ONLY active rows (`|Mult| >= 0.5` with blank `Mode`, OR `Mode = NOT` with blank `Mult`).',
      '',
      '```tsv',
      filteredTsv,
      '```',
    ];
    return waystoneParts.join('\n');
  }

  if (farmingUtility) {
    const goalContextLine =
      'GOAL CONTEXT: Use the Path of Exile 2 farming strategy, endgame mechanic goal, or utility setup we are already discussing in this chat. If this is a brand-new conversation with no goal context yet, ask me briefly what I am farming or optimizing for before filling the table.';
    const parts: string[] = [
      goalContextLine,
      '',
      'ITEM CONTEXT:',
      ...itemContextLines,
      '',
      'WEIGHTING & STRATEGY RULES:',
      '1. Minimum Weight Floor (>= 0.5): NEVER assign trivial micro-weights below `0.5` (no `0.1`, `0.2`, `0.3`, `0.4`). Leave off-goal or dead mods completely blank.',
      '2. Priority Scale:',
      '   - `2.0–2.5` (Top Priority): primary farming multiplier or mandatory utility mod.',
      '   - `1.3–1.9` (High-Priority Synergy): strong core synergy that directly scales rewards, speed, or survivability.',
      '   - `0.9–1.2` (Solid Value): dependable secondary bonus worth paying for.',
      '   - `0.5–0.8` (Useful Tie-Breakers): helpful extra stats that cleanly separate otherwise equal rolls.',
      `3. Category Synergy Focus: ${getFarmingSynergyHint(category, baseType)}`,
      '',
      ...sharedModeAndOutputRules,
      '',
      '```tsv',
      filteredTsv,
      '```',
    ];
    return parts.join('\n');
  }

  const parts: string[] = [
    'BUILD CONTEXT: Use the Path of Exile 2 build we are already discussing in this chat (ascendancy, main skill, damage scaling, defense layers, attribute requirements, mana/spirit economy, and bricking mechanics). If this is a brand-new conversation with no build context yet, ask me briefly about my build before filling the table.',
    '',
    'ITEM CONTEXT:',
    ...itemContextLines,
    '',
    'WEIGHTING & COLUMN RULES:',
    '1. Minimum Weight Floor (>= 0.5): NEVER assign trivial micro-weights below `0.5` (no `0.1`, `0.2`, `0.3`, `0.4`). Leave dead, off-build, or negligible mods completely blank.',
    '2. Include All Genuinely Valuable Stats (Tie-Breaker Philosophy): Do NOT be overly barebones — include every mod that provides real value to this slot so secondary affixes cleanly break ties between items sharing the same core stats:',
    '   - `2.0–2.5` (Build-Defining Core): `+Level of main skills`, `Movement Speed`, primary damage engines / mandatory slot multipliers.',
    '   - `1.3–1.9` (High-Priority Core): main defense pools (`Life`, `ES`), core crit / scaling / speed stats, critical resistances (`Chaos Res`, `Elemental Res`).',
    '   - `0.9–1.2` (Strong Secondary & Key Utility): important QoL/economy, secondary scaling, required primary attributes, Spirit, strong sustain.',
    '   - `0.5–0.8` (Valuable Tie-Breakers): genuinely useful secondary stats (extra defensive layers, secondary sustain, ailment/stun mitigation, minor damage/QoL) that make a full-affix item meaningfully better.',
    '3. Non-Combat Utility, QoL & Economy (ALWAYS Evaluate): Explicitly consider high-value non-DPS stats available on this slot — especially `#% total Rarity of Items found` (weight realistically, e.g. `0.7–1.2`, unless the build ignores MF), `#% increased Movement Speed`, `+# to Spirit`, mana sustain (`Mana on Kill`, `Mana Leech`, `Mana Cost Efficiency`, `Mana Regen`), and defensive QoL.',
    '4. Smart Attribute Weighting (Never Flat Equal Weights): Base attribute weights strictly on what the build\'s skills, gear bases (`Defense Base`), and tree actually demand. Give higher weight to bottleneck/primary attributes and leave unused attributes blank. Only choose `+# to total Attributes` if the build truly benefits from all three or attribute-stacks — NEVER select both `+# to total Attributes` and individual `+# to total Strength` / `+# to total Dexterity` / `+# to total Intelligence` pseudos at the same time.',
    '5. No Redundant Sub-Mods: When weighting a `PSEUDO` mod (e.g. `+# to total maximum Life`, `+#% total Elemental Resistance`, `#% total Rarity of Items found`), leave its redundant underlying sub-mods blank (unless a specific sub-mod only exists outside the pseudo).',
    '',
    ...sharedModeAndOutputRules,
    '',
    '```tsv',
    filteredTsv,
    '```',
  ];
  return parts.join('\n');
}

/**
 * Generates a clean filename slug for `Rare / Craft` `.tsv` download.
 */
export function buildRarePresetTsvFilename(params: {
  categoryLabel: string;
  baseType?: string;
  presetName?: string | null;
}): string {
  const parts = [params.presetName, params.baseType || params.categoryLabel]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) =>
      v
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter(Boolean);

  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.includes(part)) unique.push(part);
  }
  return `${unique.join('-') || 'exileweight-rare-preset'}.tsv`;
}

// ============================================================================
// Single-Preset Omnivorous Import Parser
// ============================================================================

interface RareColumnMap {
  sectionIdx: number;
  modIdx: number;
  multIdx: number;
  modeIdx: number;
  minIdx: number;
  rangeIdx: number;
  hasHeader: boolean;
}

function detectRareColumnMap(
  firstRowCells: string[],
  activeByNormOnly: Map<string, RarePoolEntry[]>
): RareColumnMap {
  const normCells = firstRowCells.map(normalizeHeaderCell);

  let sectionIdx = -1;
  let modIdx = -1;
  let multIdx = -1;
  let modeIdx = -1;
  let minIdx = -1;
  let rangeIdx = -1;

  for (let i = 0; i < normCells.length; i += 1) {
    const h = normCells[i];
    if (sectionIdx < 0 && SECTION_HEADERS.has(h)) sectionIdx = i;
    else if (modIdx < 0 && MOD_HEADERS.has(h)) modIdx = i;
    else if (multIdx < 0 && MULT_HEADERS.has(h)) multIdx = i;
    else if (modeIdx < 0 && MODE_HEADERS.has(h)) modeIdx = i;
    else if (minIdx < 0 && MIN_HEADERS.has(h)) minIdx = i;
    else if (rangeIdx < 0 && RANGE_HEADERS.has(h)) rangeIdx = i;
  }

  const recognizedHeaders =
    (sectionIdx >= 0 ? 1 : 0) +
    (modIdx >= 0 ? 1 : 0) +
    (multIdx >= 0 ? 1 : 0) +
    (modeIdx >= 0 ? 1 : 0);

  if (recognizedHeaders >= 2 && modIdx >= 0) {
    return {
      sectionIdx,
      modIdx,
      multIdx,
      modeIdx,
      minIdx,
      rangeIdx,
      hasHeader: true,
    };
  }

  // Headerless 3-column `[Mod, Mult, Mode]` fallback
  const col0Sec = parseSectionToken(firstRowCells[0] ?? '');
  const col0Norm = normalizeMetaModDisplayText(stripCellDecorators(firstRowCells[0] ?? ''));
  if (!col0Sec.recognized && col0Norm && activeByNormOnly.has(col0Norm)) {
    return {
      sectionIdx: -1,
      modIdx: 0,
      multIdx: 1,
      modeIdx: 2,
      minIdx: -1,
      rangeIdx: -1,
      hasHeader: false,
    };
  }

  return {
    sectionIdx: 0,
    modIdx: 1,
    multIdx: 2,
    modeIdx: 3,
    minIdx: -1,
    rangeIdx: firstRowCells.length >= 5 ? 4 : -1,
    hasHeader: false,
  };
}

interface ParsedRareModeCell {
  mode: 'weighted' | 'req' | 'not' | null;
  reqMin: string;
  invalidToken?: string;
}

function normalizeNumericMinToken(raw: string): string | null {
  const cleaned = stripCellDecorators(raw)
    .replace(/^(?:>=|≥|:)\s*/, '')
    .replace(/%$/, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return '';
  const normalized = cleaned.replace(/,/g, '.');
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return String(Math.round(parsed * 1000) / 1000);
}

function parseRareImportModeCell(raw: string): ParsedRareModeCell {
  const cleaned = stripCellDecorators(raw).trim();
  const lower = cleaned.toLowerCase();

  if (
    !lower ||
    lower === '-' ||
    lower === '—' ||
    lower === 'weighted' ||
    lower === 'weight' ||
    lower === 'w' ||
    lower === 'normal'
  ) {
    return { mode: 'weighted', reqMin: '' };
  }

  if (lower === 'not' || lower === 'exclude' || lower === 'excluded' || lower === 'ban') {
    return { mode: 'not', reqMin: '' };
  }

  if (lower === 'req' || lower === 'required' || lower === 'and') {
    return { mode: 'req', reqMin: '' };
  }

  // Match `REQ:3`, `REQ>=3`, `REQ >= 3`, `REQ 3`, `REQ≥3`, `REQUIRED:1.5`, `REQ:1,5`
  const reqMatch = cleaned.match(/^(?:req|required|and)\s*(?::|>=|≥|\s)\s*(.+)$/i);
  if (reqMatch) {
    const minStr = normalizeNumericMinToken(reqMatch[1]);
    if (minStr === null) {
      return { mode: null, reqMin: '', invalidToken: cleaned };
    }
    return { mode: 'req', reqMin: minStr };
  }

  return { mode: null, reqMin: '', invalidToken: cleaned };
}

interface RarePoolLookupIndex {
  byExactCodeAndNorm: Map<string, RarePoolEntry[]>;
  byFamilyAndNorm: Map<string, RarePoolEntry[]>;
  byNormOnly: Map<string, RarePoolEntry[]>;
}

function buildRarePoolLookupIndex(entries: RarePoolEntry[]): RarePoolLookupIndex {
  const byExactCodeAndNorm = new Map<string, RarePoolEntry[]>();
  const byFamilyAndNorm = new Map<string, RarePoolEntry[]>();
  const byNormOnly = new Map<string, RarePoolEntry[]>();

  const push = (map: Map<string, RarePoolEntry[]>, key: string, entry: RarePoolEntry) => {
    const list = map.get(key);
    if (list) list.push(entry);
    else map.set(key, [entry]);
  };

  for (const entry of entries) {
    push(byExactCodeAndNorm, `${entry.sectionCode}::${entry.normalizedText}`, entry);
    push(byFamilyAndNorm, `${entry.section}::${entry.normalizedText}`, entry);
    push(byNormOnly, entry.normalizedText, entry);
  }

  return { byExactCodeAndNorm, byFamilyAndNorm, byNormOnly };
}

function buildAllCategoryModLookup(allCategoryMods: ModDefinition[]): {
  byExactCodeAndNorm: Map<string, ModDefinition[]>;
  byFamilyAndNorm: Map<string, ModDefinition[]>;
  byNormOnly: Map<string, ModDefinition[]>;
} {
  const byExactCodeAndNorm = new Map<string, ModDefinition[]>();
  const byFamilyAndNorm = new Map<string, ModDefinition[]>();
  const byNormOnly = new Map<string, ModDefinition[]>();

  const push = (map: Map<string, ModDefinition[]>, key: string, mod: ModDefinition) => {
    const list = map.get(key);
    if (list) list.push(mod);
    else map.set(key, [mod]);
  };

  for (const mod of allCategoryMods) {
    const norm = normalizeMetaModDisplayText(mod.text);
    const { sectionCode, section } = getRareExportSection(mod);
    push(byExactCodeAndNorm, `${sectionCode}::${norm}`, mod);
    push(byFamilyAndNorm, `${section}::${norm}`, mod);
    push(byNormOnly, norm, mod);
  }

  return { byExactCodeAndNorm, byFamilyAndNorm, byNormOnly };
}

function describeMissingModReason(
  modRawText: string,
  sectionToken: ReturnType<typeof parseSectionToken>,
  modNorm: string,
  pool: RarePresetExportPool,
  allCatIndex: ReturnType<typeof buildAllCategoryModLookup>
): string {
  const candidates =
    (sectionToken.exactCode
      ? allCatIndex.byExactCodeAndNorm.get(`${sectionToken.exactCode}::${modNorm}`)
      : undefined) ??
    (sectionToken.family
      ? allCatIndex.byFamilyAndNorm.get(`${sectionToken.family}::${modNorm}`)
      : undefined) ??
    allCatIndex.byNormOnly.get(modNorm);

  if (candidates && candidates.length > 0) {
    const candidate = candidates[0];

    // 1. Out-of-base-type mismatch (e.g. Breach Tablet mod pasted into Ritual Tablet)
    if (
      hasBaseTypeTagFiltering(pool.category) &&
      pool.baseType &&
      pool.categoryBases.length > 0 &&
      !isModEligibleForBaseType(candidate, pool.baseType, pool.categoryBases)
    ) {
      const eligibleBases = pool.categoryBases
        .filter((b) => isModEligibleForBaseType(candidate, b.name, pool.categoryBases))
        .map((b) => b.name);
      if (eligibleBases.length > 0) {
        const baseList =
          eligibleBases.length <= 3
            ? eligibleBases.join(', ')
            : `${eligibleBases.slice(0, 3).join(', ')} +${eligibleBases.length - 3} more`;
        return `"${modRawText}" cannot roll on ${pool.baseType} (rolls on: ${baseList}).`;
      }
      return `"${modRawText}" cannot roll on ${pool.baseType}.`;
    }

    // 2. Out-of-defense-base mismatch (e.g. Armour mod pasted into DEX Body Armour)
    if (pool.category.hasDefenseSubtypes && pool.defenseSubtype !== 'all') {
      const defLabel =
        getDefenseSubtypeShortLabel(pool.defenseSubtype) ?? pool.defenseSubtype.toUpperCase();
      return `"${modRawText}" is not rollable on ${pool.category.label} (${defLabel} Defense Base).`;
    }

    // 3. Max ilvl too low for this mod
    const summary = computeModRollSummary(candidate, pool.maxIlvl);
    if (summary.availableTiers.length === 0) {
      return `"${modRawText}" has no rollable tiers at Max ilvl ${pool.maxIlvl}.`;
    }
  }

  const scopeDesc = pool.baseType
    ? `${pool.category.label} · ${pool.baseType}`
    : pool.category.label;
  return `"${modRawText}" not found in active ${scopeDesc} pool.`;
}

/**
 * Parses pasted TSV / Markdown / CSV text against the active narrowed `Rare / Craft` pool
 * and returns a full dry-run preview + next `SelectedModConfig[]` array.
 */
export function parseRarePresetTextImport(
  rawText: string,
  pool: RarePresetExportPool,
  importMode: RareImportMode,
  currentSelectedMods: SelectedModConfig[]
): RarePresetImportResult {
  const trimmed = rawText.trim();
  const isWaystone = isWaystoneCategory(pool.category);
  const summarizeSelections = (items: SelectedModConfig[]) => {
    let weightedCount = 0;
    let bonusCount = 0;
    let penaltyCount = 0;
    let reqCount = 0;
    let notCount = 0;
    let countModeCount = 0;
    let estimatedTradeStatCount = 0;
    for (const sel of items) {
      const m = resolveModConstraintMode(sel).mode;
      const mult = Number.isFinite(sel.multiplier) ? sel.multiplier : 0;
      const hasWeight = isWaystone ? mult !== 0 : mult > 0;
      if (m === 'not') {
        notCount += 1;
        estimatedTradeStatCount += 1;
      } else if (m === 'req') {
        reqCount += 1;
        estimatedTradeStatCount += hasWeight ? 2 : 1;
        if (mult > 0) bonusCount += 1;
        else if (isWaystone && mult < 0) penaltyCount += 1;
      } else if (m === 'count') {
        countModeCount += 1;
        estimatedTradeStatCount += hasWeight ? 2 : 1;
        if (mult > 0) bonusCount += 1;
        else if (isWaystone && mult < 0) penaltyCount += 1;
      } else {
        weightedCount += 1;
        if (hasWeight) estimatedTradeStatCount += 1;
        if (mult > 0) bonusCount += 1;
        else if (isWaystone && mult < 0) penaltyCount += 1;
      }
    }
    return {
      weightedCount,
      bonusCount,
      penaltyCount,
      reqCount,
      notCount,
      countModeCount,
      estimatedTradeStatCount,
    };
  };

  const emptyResult = (format: RareDetectedFormat = 'empty'): RarePresetImportResult => {
    const counts = summarizeSelections(currentSelectedMods);
    return {
      nextSelectedMods: [...currentSelectedMods],
      ...counts,
      totalActiveCount: currentSelectedMods.length,
      clearedCount: 0,
      unchangedCount: currentSelectedMods.length,
      matchedRowCount: 0,
      changes: [],
      warnings: [],
      detectedFormat: format,
      hasTableData: false,
    };
  };

  if (!trimmed) return emptyResult('empty');

  const candidateLines = extractCandidateLines(rawText);
  const { format, rows } = detectFormatAndSplitRows(candidateLines);
  if (format === 'empty' || rows.length === 0) {
    return {
      ...emptyResult('empty'),
      warnings: [
        {
          lineNumber: 1,
          rawText: trimmed.slice(0, 120),
          reason:
            'No table data detected. Paste a tab-separated (TSV), Markdown pipe table, or CSV table.',
          severity: 'warning',
        },
      ],
    };
  }

  const activeIndex = buildRarePoolLookupIndex(pool.entries);
  const allCatIndex = buildAllCategoryModLookup(pool.allCategoryMods);
  const colMap = detectRareColumnMap(rows[0].cells, activeIndex.byNormOnly);
  const startRowIdx = colMap.hasHeader ? 1 : 0;

  if (rows.length <= startRowIdx) {
    return {
      ...emptyResult(format),
      warnings: [
        {
          lineNumber: rows[0].lineNumber,
          rawText: rows[0].rawText,
          reason: 'Header row found, but no mod rows were pasted underneath.',
          severity: 'warning',
        },
      ],
    };
  }

  const currentByModId = new Map<string, SelectedModConfig>();
  for (const sel of currentSelectedMods) {
    currentByModId.set(sel.modId, sel);
  }

  const nextByModId = new Map<string, SelectedModConfig>();
  if (importMode === 'merge') {
    for (const sel of currentSelectedMods) {
      nextByModId.set(sel.modId, { ...sel });
    }
  }

  const warnings: RareImportWarning[] = [];
  const parsedIntentByModId = new Map<
    string,
    { action: 'weighted' | 'req' | 'not' | 'clear'; multiplier: number; reqMin: string }
  >();
  let matchedRowCount = 0;

  for (let i = startRowIdx; i < rows.length; i += 1) {
    const row = rows[i];
    const cells = row.cells;

    const rawSection = colMap.sectionIdx >= 0 ? (cells[colMap.sectionIdx] ?? '') : '';
    const rawMod = colMap.modIdx >= 0 ? (cells[colMap.modIdx] ?? '') : '';
    const rawMult = colMap.multIdx >= 0 ? (cells[colMap.multIdx] ?? '') : '';
    const rawMode = colMap.modeIdx >= 0 ? (cells[colMap.modeIdx] ?? '') : '';
    const rawMin = colMap.minIdx >= 0 ? (cells[colMap.minIdx] ?? '') : '';

    // Skip repeated header rows inside pasted sheets
    if (
      MOD_HEADERS.has(normalizeHeaderCell(rawMod)) &&
      (SECTION_HEADERS.has(normalizeHeaderCell(rawSection)) ||
        MULT_HEADERS.has(normalizeHeaderCell(rawMult)))
    ) {
      continue;
    }

    const cleanedMod = stripCellDecorators(rawMod);
    if (!cleanedMod) continue;

    const modNorm = normalizeMetaModDisplayText(cleanedMod);
    const sectionToken = rawSection
      ? parseSectionToken(rawSection)
      : { exactCode: null, family: null, recognized: false };

    if (rawSection.trim() && !sectionToken.recognized) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Unrecognized Section "${rawSection.trim()}" — attempted text-only match.`,
        severity: 'warning',
      });
    }

    // Match strictly against active narrowed pool
    let candidates: RarePoolEntry[] | undefined;
    if (sectionToken.exactCode) {
      candidates = activeIndex.byExactCodeAndNorm.get(`${sectionToken.exactCode}::${modNorm}`);
    }
    if ((!candidates || candidates.length === 0) && sectionToken.family) {
      candidates = activeIndex.byFamilyAndNorm.get(`${sectionToken.family}::${modNorm}`);
    }
    if (!candidates || candidates.length === 0) {
      candidates = activeIndex.byNormOnly.get(modNorm);
    }

    if (!candidates || candidates.length === 0) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: describeMissingModReason(cleanedMod, sectionToken, modNorm, pool, allCatIndex),
        severity: 'warning',
      });
      continue;
    }

    const matchedEntry = candidates[0];

    // Check Holistic suppression
    if (matchedEntry.isHolisticSuppressed) {
      const hDesc = pool.holisticSummaryLabel ? ` (${pool.holisticSummaryLabel})` : '';
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `"${matchedEntry.mod.text}" is currently suppressed by active Holistic${hDesc} — skipped.`,
        severity: 'warning',
      });
      continue;
    }

    // Parse Mode cell (supports "", REQ, REQ:<num>, REQ>=<num>, NOT)
    const parsedMode = parseRareImportModeCell(rawMode);
    if (parsedMode.mode === null) {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: `Invalid Mode "${parsedMode.invalidToken}" (expected blank, REQ, REQ:<min>, or NOT).`,
        severity: 'warning',
      });
      continue;
    }

    // Parse optional 5th Min column (explicit Min header OR headerless pure numeric 5th cell when Mode=REQ)
    let resolvedReqMin = parsedMode.reqMin;
    if (parsedMode.mode === 'req' && !resolvedReqMin) {
      if (colMap.minIdx >= 0 && rawMin.trim()) {
        const minNorm = normalizeNumericMinToken(rawMin);
        if (minNorm === null) {
          warnings.push({
            lineNumber: row.lineNumber,
            rawText: row.rawText,
            reason: `Invalid Min value "${rawMin.trim()}" for REQ mod "${matchedEntry.mod.text}".`,
            severity: 'warning',
          });
          continue;
        }
        resolvedReqMin = minNorm;
      } else if (!colMap.hasHeader && colMap.rangeIdx >= 0 && cells[colMap.rangeIdx]) {
        // Headerless Excel paste like `BASE_SUF \t +#% to Fire Resistance \t 1.0 \t REQ \t 30`
        const trailing = stripCellDecorators(cells[colMap.rangeIdx]);
        if (/^\d+(?:[.,]\d+)?$/.test(trailing)) {
          const minNorm = normalizeNumericMinToken(trailing);
          if (minNorm) resolvedReqMin = minNorm;
        }
      }
    }

    // Parse Mult cell (allow signed non-zero multipliers for Waystone)
    const parsedMult = parseImportMultCell(rawMult, isWaystone);
    if (parsedMult.kind === 'invalid' && parsedMode.mode !== 'not') {
      warnings.push({
        lineNumber: row.lineNumber,
        rawText: row.rawText,
        reason: parsedMult.reason ?? `Invalid Mult "${rawMult.trim()}"`,
        severity: 'warning',
      });
      continue;
    }

    const isSignedActiveMult =
      parsedMult.kind === 'positive' || (isWaystone && parsedMult.kind === 'negative');

    matchedRowCount += 1;

    if (parsedMode.mode === 'not') {
      nextByModId.set(matchedEntry.mod.id, {
        modId: matchedEntry.mod.id,
        multiplier: 0,
        mode: 'not',
        required: false,
        reqMin: '',
      });
      parsedIntentByModId.set(matchedEntry.mod.id, {
        action: 'not',
        multiplier: 0,
        reqMin: '',
      });
      continue;
    }

    if (parsedMode.mode === 'req') {
      const multVal = isSignedActiveMult ? parsedMult.value : 0;
      nextByModId.set(matchedEntry.mod.id, {
        modId: matchedEntry.mod.id,
        multiplier: multVal,
        mode: 'req',
        required: true,
        reqMin: resolvedReqMin,
      });
      parsedIntentByModId.set(matchedEntry.mod.id, {
        action: 'req',
        multiplier: multVal,
        reqMin: resolvedReqMin,
      });
      continue;
    }

    // Standard weighted row
    if (isSignedActiveMult) {
      nextByModId.set(matchedEntry.mod.id, {
        modId: matchedEntry.mod.id,
        multiplier: parsedMult.value,
        mode: 'weighted',
        required: false,
        reqMin: '',
      });
      parsedIntentByModId.set(matchedEntry.mod.id, {
        action: 'weighted',
        multiplier: parsedMult.value,
        reqMin: '',
      });
    } else {
      // Blank or 0 Mult in weighted mode -> clear in merge mode (or leave inactive in replace mode)
      nextByModId.delete(matchedEntry.mod.id);
      parsedIntentByModId.set(matchedEntry.mod.id, {
        action: 'clear',
        multiplier: 0,
        reqMin: '',
      });
    }
  }

  // Enforce mutual exclusion: Total Attributes vs individual Str/Dex/Int pseudos,
  // and Total Elemental Resistance vs individual Fire/Cold/Lightning pseudos.
  let hasTotalAttributes = false;
  const conflictingAttrEntries: RarePoolEntry[] = [];
  let hasTotalEleRes = false;
  const conflictingEleResEntries: RarePoolEntry[] = [];

  for (const [modId, sel] of nextByModId.entries()) {
    const entry = pool.byModId.get(modId);
    if (!entry || !entry.mod.isPseudo) continue;
    const mode = resolveModConstraintMode(sel).mode;
    if (mode === 'not') continue;

    const pKind = entry.mod.pseudoKind;
    if (pKind === 'total_attributes') {
      hasTotalAttributes = true;
    } else if (pKind && INDIVIDUAL_ATTRIBUTE_PSEUDO_KINDS.has(pKind)) {
      conflictingAttrEntries.push(entry);
    } else if (pKind === 'total_ele_res') {
      hasTotalEleRes = true;
    } else if (pKind && INDIVIDUAL_ELE_RES_PSEUDO_KINDS.has(pKind)) {
      conflictingEleResEntries.push(entry);
    }
  }

  if (hasTotalAttributes && conflictingAttrEntries.length > 0) {
    const skippedNames: string[] = [];
    for (const conflict of conflictingAttrEntries) {
      nextByModId.delete(conflict.mod.id);
      parsedIntentByModId.delete(conflict.mod.id);
      skippedNames.push(conflict.mod.text);
    }
    warnings.push({
      lineNumber: 0,
      rawText: skippedNames.join(', '),
      reason: `Skipped overlapping individual attribute pseudo(s) (${skippedNames.join(
        ', '
      )}) because +# Total Attributes is active.`,
      severity: 'info',
    });
  }

  if (hasTotalEleRes && conflictingEleResEntries.length > 0) {
    const skippedNames: string[] = [];
    for (const conflict of conflictingEleResEntries) {
      nextByModId.delete(conflict.mod.id);
      parsedIntentByModId.delete(conflict.mod.id);
      skippedNames.push(conflict.mod.text);
    }
    warnings.push({
      lineNumber: 0,
      rawText: skippedNames.join(', '),
      reason: `Skipped overlapping individual elemental resistance pseudo(s) (${skippedNames.join(
        ', '
      )}) because +#% total Elemental Resistance is active.`,
      severity: 'info',
    });
  }

  // Build canonically ordered final SelectedModConfig[]
  const nextSelectedMods: SelectedModConfig[] = [];
  const emittedIds = new Set<string>();

  for (const entry of pool.entries) {
    const sel = nextByModId.get(entry.mod.id);
    if (sel) {
      nextSelectedMods.push(sel);
      emittedIds.add(entry.mod.id);
    }
  }
  // Preserve any untouched mods not in pool.entries (e.g. merge mode edge cases)
  for (const [modId, sel] of nextByModId.entries()) {
    if (!emittedIds.has(modId)) {
      nextSelectedMods.push(sel);
    }
  }

  // Summary breakdown
  const counts = summarizeSelections(nextSelectedMods);
  if (counts.estimatedTradeStatCount > POE2_TRADE_STAT_FILTER_BUDGET) {
    warnings.push({
      lineNumber: 0,
      rawText: '',
      reason: `Estimated ${counts.estimatedTradeStatCount} / ${POE2_TRADE_STAT_FILTER_BUDGET} PoE 2 Trade stat filters — PoE 2 Trade rejects queries exceeding ~35 stat filters. Trim low-impact mods to stay under budget.`,
      severity: 'warning',
    });
  }

  let clearedCount = 0;
  let unchangedCount = 0;
  for (const [modId, prev] of currentByModId.entries()) {
    const next = nextByModId.get(modId);
    if (!next) {
      clearedCount += 1;
    } else {
      const prevMode = resolveModConstraintMode(prev).mode;
      const nextMode = resolveModConstraintMode(next).mode;
      const sameMult =
        nextMode === 'not' || Math.abs(next.multiplier - prev.multiplier) < 1e-6;
      const sameReqMin = (next.reqMin ?? '').trim() === (prev.reqMin ?? '').trim();
      if (prevMode === nextMode && sameMult && sameReqMin) {
        unchangedCount += 1;
      }
    }
  }

  const changes: RareImportPreviewChange[] = [];
  for (const entry of pool.entries) {
    const intent = parsedIntentByModId.get(entry.mod.id);
    if (!intent) continue;
    const prev = currentByModId.get(entry.mod.id);
    const next = nextByModId.get(entry.mod.id);

    if (intent.action === 'clear') {
      if (prev && !next) {
        changes.push({
          modId: entry.mod.id,
          sectionCode: entry.sectionCode,
          section: entry.section,
          text: entry.mod.text,
          action: 'clear',
          multiplier: 0,
          reqMin: '',
          isChanged: true,
        });
      }
      continue;
    }

    const prevMode = prev ? resolveModConstraintMode(prev).mode : null;
    const isChanged =
      !prev ||
      prevMode !== intent.action ||
      (intent.action !== 'not' && Math.abs(prev.multiplier - intent.multiplier) > 1e-6) ||
      (intent.action === 'req' && (prev.reqMin ?? '').trim() !== intent.reqMin);

    changes.push({
      modId: entry.mod.id,
      sectionCode: entry.sectionCode,
      section: entry.section,
      text: entry.mod.text,
      action: intent.action,
      multiplier: intent.multiplier,
      reqMin: intent.reqMin,
      isChanged,
    });
  }

  return {
    nextSelectedMods,
    ...counts,
    totalActiveCount: nextSelectedMods.length,
    clearedCount,
    unchangedCount,
    matchedRowCount,
    changes,
    warnings,
    detectedFormat: format,
    hasTableData: true,
  };
}
