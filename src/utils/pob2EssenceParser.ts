import { RepoeEssenceEntry } from './repoeFetcher';

export interface ParsedPob2EssenceResult {
  essences: Record<string, RepoeEssenceEntry>;
  totalEssencesParsed: number;
  totalModMappings: number;
}

type LuaValue =
  | string
  | number
  | boolean
  | null
  | LuaValue[]
  | { [key: string]: LuaValue };

/**
 * Strips Lua line comments (`-- ...`) and long bracket comments (`--[[ ... ]]` / `--[=[ ... ]=]`)
 * while preserving everything inside single- or double-quoted string literals.
 */
export function stripLuaComments(source: string): string {
  const out: string[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    const ch = source[i];

    // String literal ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out.push(ch);
      i += 1;
      while (i < len) {
        const c = source[i];
        out.push(c);
        if (c === '\\' && i + 1 < len) {
          out.push(source[i + 1]);
          i += 2;
          continue;
        }
        i += 1;
        if (c === quote) break;
      }
      continue;
    }

    // Comment (-- or --[[...]] or --[=[...]=])
    if (ch === '-' && source[i + 1] === '-') {
      i += 2;
      // Check for long bracket block comment: --[=*[
      if (source[i] === '[') {
        let eqCount = 0;
        let j = i + 1;
        while (j < len && source[j] === '=') {
          eqCount += 1;
          j += 1;
        }
        if (source[j] === '[') {
          const closeSeq = `]${'='.repeat(eqCount)}]`;
          const closeIdx = source.indexOf(closeSeq, j + 1);
          if (closeIdx !== -1) {
            i = closeIdx + closeSeq.length;
          } else {
            i = len;
          }
          continue;
        }
      }
      // Single-line comment until newline
      while (i < len && source[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
}

class LuaTableParser {
  private readonly src: string;
  private pos = 0;
  private readonly len: number;

  constructor(source: string) {
    this.src = stripLuaComments(source);
    this.len = this.src.length;
  }

  private skipWs(): void {
    while (this.pos < this.len) {
      const code = this.src.charCodeAt(this.pos);
      if (code === 32 || code === 9 || code === 10 || code === 13 || code === 0xfeff) {
        this.pos += 1;
      } else {
        break;
      }
    }
  }

  private peek(): string {
    return this.pos < this.len ? this.src[this.pos] : '';
  }

  private parseString(): string {
    const quote = this.src[this.pos];
    this.pos += 1;
    let result = '';
    while (this.pos < this.len) {
      const ch = this.src[this.pos];
      this.pos += 1;
      if (ch === '\\' && this.pos < this.len) {
        const esc = this.src[this.pos];
        this.pos += 1;
        switch (esc) {
          case 'n':
            result += '\n';
            break;
          case 'r':
            result += '\r';
            break;
          case 't':
            result += '\t';
            break;
          case '\\':
            result += '\\';
            break;
          case '"':
            result += '"';
            break;
          case "'":
            result += "'";
            break;
          default:
            result += esc;
            break;
        }
        continue;
      }
      if (ch === quote) break;
      result += ch;
    }
    return result;
  }

  private parseLongBracketString(): string | null {
    if (this.src[this.pos] !== '[') return null;
    let eqCount = 0;
    let j = this.pos + 1;
    while (j < this.len && this.src[j] === '=') {
      eqCount += 1;
      j += 1;
    }
    if (this.src[j] !== '[') return null;

    let start = j + 1;
    if (this.src[start] === '\r' && this.src[start + 1] === '\n') start += 2;
    else if (this.src[start] === '\n') start += 1;

    const closeSeq = `]${'='.repeat(eqCount)}]`;
    const closeIdx = this.src.indexOf(closeSeq, start);
    if (closeIdx === -1) {
      this.pos = this.len;
      return this.src.slice(start);
    }
    this.pos = closeIdx + closeSeq.length;
    return this.src.slice(start, closeIdx);
  }

  private parseIdentifier(): string {
    const start = this.pos;
    while (this.pos < this.len && /[A-Za-z0-9_]/.test(this.src[this.pos])) {
      this.pos += 1;
    }
    return this.src.slice(start, this.pos);
  }

  private parseNumber(): number {
    const start = this.pos;
    if (this.src[this.pos] === '-' || this.src[this.pos] === '+') {
      this.pos += 1;
    }
    if (this.src[this.pos] === '0' && (this.src[this.pos + 1] === 'x' || this.src[this.pos + 1] === 'X')) {
      this.pos += 2;
      while (this.pos < this.len && /[0-9a-fA-F]/.test(this.src[this.pos])) {
        this.pos += 1;
      }
      return parseInt(this.src.slice(start, this.pos), 16);
    }
    while (this.pos < this.len && /[0-9._eE+-]/.test(this.src[this.pos])) {
      // Stop on +/- unless immediately after e/E
      const c = this.src[this.pos];
      if ((c === '+' || c === '-') && this.src[this.pos - 1] !== 'e' && this.src[this.pos - 1] !== 'E') {
        break;
      }
      this.pos += 1;
    }
    const num = Number(this.src.slice(start, this.pos));
    return Number.isFinite(num) ? num : 0;
  }

  private parseValue(): LuaValue {
    this.skipWs();
    if (this.pos >= this.len) return null;

    const ch = this.peek();
    if (ch === '{') return this.parseTable();
    if (ch === '"' || ch === "'") return this.parseString();
    if (ch === '[') {
      const longStr = this.parseLongBracketString();
      if (longStr !== null) return longStr;
    }
    if (ch === '-' || ch === '+' || (ch >= '0' && ch <= '9')) {
      return this.parseNumber();
    }

    if (/[A-Za-z_]/.test(ch)) {
      const ident = this.parseIdentifier();
      if (ident === 'true') return true;
      if (ident === 'false') return false;
      if (ident === 'nil') return null;

      // Consume simple dotted expressions or function calls if encountered in non-essential fields
      while (this.pos < this.len) {
        this.skipWs();
        if (this.peek() === '.' || this.peek() === ':') {
          this.pos += 1;
          this.parseIdentifier();
        } else if (this.peek() === '(') {
          this.skipBalanced('(', ')');
        } else {
          break;
        }
      }
      return ident;
    }

    return null;
  }

  private skipBalanced(openChar: string, closeChar: string): void {
    if (this.peek() !== openChar) return;
    let depth = 0;
    while (this.pos < this.len) {
      const ch = this.src[this.pos];
      if (ch === '"' || ch === "'") {
        this.parseString();
        continue;
      }
      if (ch === openChar) depth += 1;
      else if (ch === closeChar) {
        depth -= 1;
        this.pos += 1;
        if (depth <= 0) return;
        continue;
      }
      this.pos += 1;
    }
  }

  private parseTable(): LuaValue[] | { [key: string]: LuaValue } {
    // Expect '{'
    this.pos += 1;
    const obj: { [key: string]: LuaValue } = {};
    const arr: LuaValue[] = [];
    let hasNamedKeys = false;
    let hasArrayItems = false;

    while (this.pos < this.len) {
      this.skipWs();
      const ch = this.peek();
      if (!ch || ch === '}') {
        if (ch === '}') this.pos += 1;
        break;
      }
      if (ch === ',' || ch === ';') {
        this.pos += 1;
        continue;
      }

      // Case 1: Bracketed key: ["Key"] = val or [1] = val
      if (ch === '[') {
        const savedPos = this.pos;
        const longStr = this.parseLongBracketString();
        if (longStr !== null) {
          // Positional long-bracket string element inside an array
          hasArrayItems = true;
          arr.push(longStr);
          continue;
        }
        this.pos = savedPos + 1; // consume '['
        this.skipWs();
        const keyVal = this.parseValue();
        this.skipWs();
        if (this.peek() === ']') this.pos += 1;
        this.skipWs();
        if (this.peek() === '=') {
          this.pos += 1;
          const val = this.parseValue();
          hasNamedKeys = true;
          obj[String(keyVal ?? '')] = val;
        }
        continue;
      }

      // Case 2: Bare identifier key: name = "Essence of ..."
      if (/[A-Za-z_]/.test(ch)) {
        const savedPos = this.pos;
        const ident = this.parseIdentifier();
        this.skipWs();
        if (this.peek() === '=') {
          this.pos += 1;
          const val = this.parseValue();
          hasNamedKeys = true;
          obj[ident] = val;
          continue;
        }
        // Not a key=value pair — backtrack and parse as positional value
        this.pos = savedPos;
      }

      // Case 3: Positional array item
      const beforePos = this.pos;
      const itemVal = this.parseValue();
      if (this.pos === beforePos) {
        // Safety guard against unexpected tokens so parser never loops infinitely
        this.pos += 1;
        continue;
      }
      hasArrayItems = true;
      arr.push(itemVal);
    }

    if (hasArrayItems && !hasNamedKeys) {
      return arr;
    }
    if (hasArrayItems && hasNamedKeys) {
      arr.forEach((v, idx) => {
        obj[String(idx + 1)] = v;
      });
    }
    return obj;
  }

  public parseRootReturnTable(): { [key: string]: LuaValue } | null {
    // Find the first `return` followed by `{` (handles files with preamble comments or local helpers)
    const returnMatch = /\breturn\b/g;
    let match: RegExpExecArray | null;
    while ((match = returnMatch.exec(this.src)) !== null) {
      this.pos = match.index + match[0].length;
      this.skipWs();
      if (this.peek() === '{') {
        const parsed = this.parseTable();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    }

    // Fallback: parse the first `{ ... }` table if no `return` keyword is present
    const firstBrace = this.src.indexOf('{');
    if (firstBrace !== -1) {
      this.pos = firstBrace;
      const parsed = this.parseTable();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }

    return null;
  }
}

function extractModIdsFromLuaValue(val: LuaValue): string[] {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(val)) {
    const out: string[] = [];
    for (const item of val) {
      out.push(...extractModIdsFromLuaValue(item));
    }
    return out;
  }
  if (val && typeof val === 'object') {
    // Handle table values like { "ModA", "ModB" } or { id = "ModA" } or { [1] = "ModA" }
    const obj = val as Record<string, LuaValue>;
    if (typeof obj.id === 'string' && obj.id.trim()) {
      return [obj.id.trim()];
    }
    const out: string[] = [];
    for (const sub of Object.values(obj)) {
      if (typeof sub === 'string' && sub.trim()) {
        out.push(sub.trim());
      } else if (Array.isArray(sub)) {
        out.push(...extractModIdsFromLuaValue(sub));
      }
    }
    return out;
  }
  return [];
}

/**
 * Parses Path of Building PoE 2's `src/Data/Essence.lua` into the app's normalized
 * `{ [essenceKey]: { name, type: { tier }, mods: { [slotName]: modId | modId[] } } }` structure.
 */
export function parsePob2EssenceLua(luaSource: string): ParsedPob2EssenceResult {
  const parser = new LuaTableParser(luaSource);
  const root = parser.parseRootReturnTable();
  if (!root) {
    return {
      essences: {},
      totalEssencesParsed: 0,
      totalModMappings: 0,
    };
  }

  const essences: Record<string, RepoeEssenceEntry> = {};
  let totalEssencesParsed = 0;
  let totalModMappings = 0;

  for (const [essenceKey, rawEntry] of Object.entries(root)) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
    const entry = rawEntry as Record<string, LuaValue>;

    const rawMods = entry.mods;
    if (!rawMods || typeof rawMods !== 'object' || Array.isArray(rawMods)) continue;

    const normalizedMods: Record<string, string | string[]> = {};
    for (const [slotName, rawModRef] of Object.entries(rawMods as Record<string, LuaValue>)) {
      const slot = slotName.trim();
      if (!slot) continue;
      const modIds = extractModIdsFromLuaValue(rawModRef);
      if (modIds.length === 0) continue;

      const deduped = Array.from(new Set(modIds));
      normalizedMods[slot] = deduped.length === 1 ? deduped[0] : deduped;
      totalModMappings += deduped.length;
    }

    if (Object.keys(normalizedMods).length === 0) continue;

    const name = typeof entry.name === 'string' && entry.name.trim()
      ? entry.name.trim()
      : essenceKey;
    const tier = typeof entry.tier === 'number' && Number.isFinite(entry.tier)
      ? entry.tier
      : typeof entry.type === 'object' &&
          entry.type !== null &&
          !Array.isArray(entry.type) &&
          typeof (entry.type as Record<string, LuaValue>).tier === 'number'
        ? ((entry.type as Record<string, LuaValue>).tier as number)
        : undefined;

    const tierLevel =
      typeof entry.tierLevel === 'number' && Number.isFinite(entry.tierLevel)
        ? entry.tierLevel
        : undefined;

    essences[essenceKey] = {
      name,
      ...(tierLevel !== undefined ? { item_level_restriction: tierLevel } : {}),
      type: tier !== undefined ? { tier } : undefined,
      mods: normalizedMods,
    };
    totalEssencesParsed += 1;
  }

  return {
    essences,
    totalEssencesParsed,
    totalModMappings,
  };
}
