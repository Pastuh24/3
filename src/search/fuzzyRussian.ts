import type { CountryEntry, SearchMatch } from '../types/country.ts';

interface IndexedVariant {
  raw: string;
  normalized: string;
  compact: string;
  phonetic: string;
  tokens: string[];
  isPrimary: boolean;
}

export interface CountrySearchIndexItem {
  country: CountryEntry;
  variants: IndexedVariant[];
}

const VOICE_COMMAND_PREFIX =
  /^(?:пожалуйста\s+)?(?:покажи|показать|найди|найти|выдели|выделить|обведи|обвести|отметь|отметить|поищи|где\s+находится|где|страна|государство)(?:\s+пожалуйста)?\s+/i;

const LEADING_PREPOSITION = /^(?:в|во|на|о|об|про)\s+/i;

const QWERTY_TO_RU: Record<string, string> = {
  q: 'й',
  w: 'ц',
  e: 'у',
  r: 'к',
  t: 'е',
  y: 'н',
  u: 'г',
  i: 'ш',
  o: 'щ',
  p: 'з',
  '[': 'х',
  ']': 'ъ',
  a: 'ф',
  s: 'ы',
  d: 'в',
  f: 'а',
  g: 'п',
  h: 'р',
  j: 'о',
  k: 'л',
  l: 'д',
  ';': 'ж',
  "'": 'э',
  z: 'я',
  x: 'ч',
  c: 'с',
  v: 'м',
  b: 'и',
  n: 'т',
  m: 'ь',
  ',': 'б',
  '.': 'ю'
};

const RU_CASE_ENDINGS = [
  'ией',
  'ием',
  'иям',
  'иях',
  'ами',
  'ями',
  'ию',
  'ии',
  'ия',
  'ой',
  'ей',
  'ом',
  'ем',
  'ам',
  'ям',
  'ах',
  'ях',
  'у',
  'ю',
  'е',
  'и',
  'а',
  'я',
  'ы'
];

/**
 * Normalizes Russian text for resilient matching: lowercases, unifies ё->е,
 * strips punctuation, and removes conversational voice prefixes like "покажи ...".
 */
export function normalizeRussianQuery(input: string, stripVoiceCommands = true): string {
  let text = input
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[-–—'’"`.,!?():;\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripVoiceCommands && text.length > 0) {
    let changed = true;
    while (changed) {
      changed = false;
      const withoutCmd = text.replace(VOICE_COMMAND_PREFIX, '').trim();
      if (withoutCmd !== text && withoutCmd.length >= 2) {
        text = withoutCmd;
        changed = true;
      }
    }
    const withoutPrep = text.replace(LEADING_PREPOSITION, '').trim();
    if (withoutPrep !== text && withoutPrep.length >= 3) {
      text = withoutPrep;
    }
  }

  return text;
}

/**
 * Converts text typed accidentally on an English QWERTY layout into Russian ЙЦУКЕН.
 */
export function qwertyToRussian(input: string): string {
  const lower = input.toLowerCase();
  let out = '';
  for (const ch of lower) {
    out += QWERTY_TO_RU[ch] ?? ch;
  }
  return out;
}

/**
 * Produces a Russian phonetic skeleton that absorbs common spelling mistakes
 * (unstressed о/а, е/и/я/э, double consonants, тс/ц, ш/щ, voiced/voiceless pairs).
 */
export function toRussianPhoneticKey(normalized: string): string {
  let s = normalized
    .replace(/\s+/g, '')
    .replace(/[ъь]/g, '')
    .replace(/([а-я])\1+/g, '$1')
    .replace(/тс|дс|дц|тц/g, 'ц')
    .replace(/сч|зч|щ/g, 'ш')
    .replace(/й/g, 'и')
    .replace(/[оа]/g, 'а')
    .replace(/[еияэы]/g, 'и')
    .replace(/ю/g, 'у')
    .replace(/б/g, 'п')
    .replace(/в/g, 'ф')
    .replace(/г/g, 'к')
    .replace(/д/g, 'т')
    .replace(/ж/g, 'ш')
    .replace(/з/g, 'с');

  // Collapse again in case vowel/consonant folding created adjacent duplicates (e.g. ии -> и)
  s = s.replace(/([а-я])\1+/g, '$1');
  return s;
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance treating adjacent swaps as 1 edit.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

function bigramDice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const mapA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    mapA.set(bg, (mapA.get(bg) ?? 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = mapA.get(bg) ?? 0;
    if (count > 0) {
      overlap++;
      mapA.set(bg, count - 1);
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

function stripCaseCandidates(word: string): string[] {
  const results = [word];
  if (word.length < 4) return results;
  for (const ending of RU_CASE_ENDINGS) {
    if (word.endsWith(ending) && word.length - ending.length >= 3) {
      results.push(word.slice(0, word.length - ending.length));
    }
  }
  return results;
}

function scoreSingleVariant(
  queryNorm: string,
  queryCompact: string,
  queryPhonetic: string,
  queryTokens: string[],
  variant: IndexedVariant
): { score: number; isExact: boolean } {
  if (!queryCompact || !variant.compact) {
    return { score: 0, isExact: false };
  }

  // 1. Exact match (or exact compact match ignoring spaces/hyphens)
  if (queryNorm === variant.normalized || queryCompact === variant.compact) {
    return { score: 1.0, isExact: true };
  }

  // 2. Russian case declension match (e.g. "Францию" -> "Франция")
  if (queryTokens.length === 1 && variant.tokens.length === 1) {
    const qStems = stripCaseCandidates(queryCompact);
    const tStems = stripCaseCandidates(variant.compact);
    for (const qs of qStems) {
      for (const ts of tStems) {
        if (qs === ts && qs.length >= 3) {
          return { score: 0.975, isExact: false };
        }
      }
    }
  }

  // 3. Exact phonetic match (e.g. "росия", "францыя", "швицария", "козахстан")
  if (queryPhonetic === variant.phonetic && queryCompact.length >= 3) {
    const orthoDist = damerauLevenshtein(queryCompact, variant.compact);
    const orthoSim = 1 - orthoDist / Math.max(queryCompact.length, variant.compact.length);
    return { score: 0.91 + 0.06 * orthoSim, isExact: false };
  }

  // 4. Prefix match (helpful while typing or partial voice recognition)
  if (
    variant.normalized.startsWith(queryNorm) ||
    variant.compact.startsWith(queryCompact)
  ) {
    const ratio = queryCompact.length / variant.compact.length;
    return { score: 0.85 + 0.1 * ratio, isExact: false };
  }

  // Guard very short 1-2 character queries from arbitrary fuzzy matches
  if (queryCompact.length <= 2) {
    return { score: 0, isExact: false };
  }

  // 5. Token match for multi-word countries (e.g. "эмираты", "герцеговина", "зеландия")
  let tokenBoost = 0;
  if (variant.tokens.length > 1 || queryTokens.length > 1) {
    let matchedSum = 0;
    for (const qt of queryTokens) {
      const qPhon = toRussianPhoneticKey(qt);
      let bestTok = 0;
      for (const vt of variant.tokens) {
        if (qt === vt) {
          bestTok = 1;
          break;
        }
        const maxLen = Math.max(qt.length, vt.length);
        const oSim = 1 - damerauLevenshtein(qt, vt) / maxLen;
        const pSim =
          1 -
          damerauLevenshtein(qPhon, toRussianPhoneticKey(vt)) /
            Math.max(qPhon.length, toRussianPhoneticKey(vt).length, 1);
        const tokSim = 0.62 * oSim + 0.38 * pSim;
        if (tokSim > bestTok) bestTok = tokSim;
      }
      matchedSum += bestTok;
    }
    const avgQueryTokSim = matchedSum / queryTokens.length;
    // Slight preference when more tokens of the target are covered
    const coverage = Math.min(1, queryTokens.length / variant.tokens.length);
    tokenBoost = avgQueryTokSim * (0.78 + 0.14 * coverage);
  }

  // 6. Full-string Damerau-Levenshtein (orthographic + phonetic + bigram Dice)
  const maxOrthoLen = Math.max(queryCompact.length, variant.compact.length);
  const orthoDist = damerauLevenshtein(queryCompact, variant.compact);
  const orthoSim = 1 - orthoDist / maxOrthoLen;

  // Guard 3-character queries so random 3-letter words require at most 1 edit
  if (queryCompact.length === 3 && orthoDist > 1 && tokenBoost < 0.85) {
    return { score: 0, isExact: false };
  }

  const maxPhonLen = Math.max(queryPhonetic.length, variant.phonetic.length, 1);
  const phonDist = damerauLevenshtein(queryPhonetic, variant.phonetic);
  const phonSim = 1 - phonDist / maxPhonLen;

  const dice = bigramDice(queryCompact, variant.compact);
  const blended = 0.52 * orthoSim + 0.33 * phonSim + 0.15 * dice;

  // Also test case-declined stem similarity for misspelled inflected words (e.g. "францыю", "германею")
  let stemScore = 0;
  if (queryCompact.length >= 5 && variant.compact.length >= 4) {
    const qStem = stripCaseCandidates(queryCompact)[1];
    const tStem = stripCaseCandidates(variant.compact)[1];
    if (qStem && tStem) {
      const sOrtho =
        1 - damerauLevenshtein(qStem, tStem) / Math.max(qStem.length, tStem.length);
      const qStemPhon = toRussianPhoneticKey(qStem);
      const tStemPhon = toRussianPhoneticKey(tStem);
      const sPhon =
        1 -
        damerauLevenshtein(qStemPhon, tStemPhon) /
          Math.max(qStemPhon.length, tStemPhon.length, 1);
      stemScore = (0.6 * sOrtho + 0.4 * sPhon) * 0.95;
    }
  }

  const best = Math.max(blended, tokenBoost, stemScore);
  return { score: best, isExact: false };
}

/**
 * Pre-builds normalized search variants for every country so queries run in <1ms.
 */
export function buildCountrySearchIndex(countries: CountryEntry[]): CountrySearchIndexItem[] {
  return countries.map((country) => {
    const rawVariants = [country.nameRu, ...country.aliases];
    const seen = new Set<string>();
    const variants: IndexedVariant[] = [];

    rawVariants.forEach((raw, idx) => {
      const normalized = normalizeRussianQuery(raw, false);
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      variants.push({
        raw,
        normalized,
        compact: normalized.replace(/\s+/g, ''),
        phonetic: toRussianPhoneticKey(normalized),
        tokens: normalized.split(' ').filter(Boolean),
        isPrimary: idx === 0
      });
    });

    return { country, variants };
  });
}

function minimumThresholdForQuery(compactLen: number): number {
  if (compactLen <= 2) return 0.99;
  if (compactLen === 3) return 0.62;
  if (compactLen === 4) return 0.58;
  return 0.54;
}

/**
 * Searches indexed countries with strong tolerance for Russian typos, phonetic
 * spelling errors, case endings, voice command phrases, and QWERTY layout mistakes.
 */
export function searchCountries(
  rawQuery: string,
  index: CountrySearchIndexItem[],
  limit = 5
): SearchMatch[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const candidates: Array<{ query: string; fromLayoutFix: boolean; penalty: number }> = [];
  const norm = normalizeRussianQuery(trimmed, true);
  if (norm) {
    candidates.push({ query: norm, fromLayoutFix: false, penalty: 0 });
  }

  // If user typed Latin letters (e.g. "hjccbz" for "россия"), also evaluate QWERTY->ЙЦУКЕН
  if (/[a-z]/i.test(trimmed)) {
    const converted = normalizeRussianQuery(qwertyToRussian(trimmed), true);
    if (converted && converted !== norm) {
      candidates.push({ query: converted, fromLayoutFix: true, penalty: 0.01 });
    }
  }

  if (candidates.length === 0) return [];

  const matches: SearchMatch[] = [];

  for (const item of index) {
    let bestScore = 0;
    let bestVariant = item.country.nameRu;
    let bestExact = false;
    let bestFromLayout = false;

    for (const cand of candidates) {
      const qNorm = cand.query;
      const qCompact = qNorm.replace(/\s+/g, '');
      const qPhonetic = toRussianPhoneticKey(qNorm);
      const qTokens = qNorm.split(' ').filter(Boolean);
      const minThreshold = minimumThresholdForQuery(qCompact.length);

      for (const variant of item.variants) {
        const res = scoreSingleVariant(qNorm, qCompact, qPhonetic, qTokens, variant);
        // Tiny tie-breaker favoring sovereign states over small dependent territories
        const territoryAdjust = item.country.isTerritory ? -0.008 : 0;
        const primaryAdjust = variant.isPrimary ? 0.004 : 0;
        const adjusted = Math.max(
          0,
          Math.min(1, res.score - cand.penalty + territoryAdjust + primaryAdjust)
        );

        if (adjusted >= minThreshold && adjusted > bestScore) {
          bestScore = adjusted;
          bestVariant = variant.raw;
          bestExact = res.isExact && !cand.fromLayoutFix;
          bestFromLayout = cand.fromLayoutFix;
        }
      }
    }

    if (bestScore > 0) {
      matches.push({
        country: item.country,
        score: bestScore,
        matchedVariant: bestVariant,
        isFuzzy: !bestExact,
        fromLayoutFix: bestFromLayout
      });
    }
  }

  matches.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.0001) return b.score - a.score;
    return a.country.nameRu.localeCompare(b.country.nameRu, 'ru');
  });

  return matches.slice(0, limit);
}

/**
 * Evaluates multiple speech recognition alternatives and picks the strongest country match.
 */
export function searchVoiceAlternatives(
  alternatives: string[],
  index: CountrySearchIndexItem[],
  limit = 5
): { transcriptUsed: string; matches: SearchMatch[] } {
  let bestMatches: SearchMatch[] = [];
  let bestTopScore = -1;
  let bestTranscript = alternatives[0] ?? '';

  alternatives.forEach((alt, altIdx) => {
    const found = searchCountries(alt, index, limit);
    if (found.length === 0) return;
    // Slight preference for earlier speech recognition alternatives
    const weightedTop = found[0].score - altIdx * 0.025;
    if (weightedTop > bestTopScore) {
      bestTopScore = weightedTop;
      bestMatches = found;
      bestTranscript = alt;
    }
  });

  return { transcriptUsed: bestTranscript, matches: bestMatches };
}
