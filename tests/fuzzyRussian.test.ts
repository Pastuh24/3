import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Feature, Geometry } from 'geojson';
import countriesLib from 'i18n-iso-countries';
import { RUSSIAN_BY_NATURAL_EARTH_NAME, RUSSIAN_OVERRIDES_BY_ISO } from '../src/data/russianAliases.ts';
import {
  buildCountrySearchIndex,
  damerauLevenshtein,
  normalizeRussianQuery,
  searchCountries,
  searchVoiceAlternatives
} from '../src/search/fuzzyRussian.ts';
import type { CountryEntry } from '../src/types/country.ts';

function loadTestCountries(): CountryEntry[] {
  const ruLocale = JSON.parse(
    readFileSync(resolve('node_modules/i18n-iso-countries/langs/ru.json'), 'utf8')
  );
  countriesLib.registerLocale(ruLocale);

  const topo = JSON.parse(
    readFileSync(resolve('node_modules/world-atlas/countries-50m.json'), 'utf8')
  ) as {
    objects: {
      countries: {
        geometries: Array<{ id?: string | number; properties?: { name?: string } }>;
      };
    };
  };

  const dummyFeature = (id: string, nameRu: string): Feature<Geometry> => ({
    type: 'Feature',
    id,
    properties: { nameRu },
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }
  });

  const byId = new Map<string, CountryEntry>();

  for (const g of topo.objects.countries.geometries) {
    const rawId = g.id != null ? String(g.id).padStart(3, '0') : null;
    const neName = g.properties?.name ?? '';
    if (rawId) {
      if (byId.has(rawId)) continue;
      const override = RUSSIAN_OVERRIDES_BY_ISO[rawId];
      const allIso = countriesLib.getName(rawId, 'ru', { select: 'all' }) ?? [];
      const primaryIso = countriesLib.getName(rawId, 'ru') ?? neName;
      const nameRu = override?.nameRu ?? primaryIso;
      const aliasSet = new Set<string>([
        ...(override?.aliases ?? []),
        ...(Array.isArray(allIso) ? allIso : [allIso]),
        primaryIso
      ]);
      aliasSet.delete(nameRu);
      byId.set(rawId, {
        id: rawId,
        nameRu,
        aliases: Array.from(aliasSet).filter(Boolean),
        feature: dummyFeature(rawId, nameRu),
        isTerritory: override?.isTerritory ?? false
      });
    } else if (RUSSIAN_BY_NATURAL_EARTH_NAME[neName]) {
      const custom = RUSSIAN_BY_NATURAL_EARTH_NAME[neName];
      const nameRu = custom.nameRu ?? neName;
      byId.set(custom.id, {
        id: custom.id,
        nameRu,
        aliases: custom.aliases ?? [],
        feature: dummyFeature(custom.id, nameRu),
        isTerritory: custom.isTerritory ?? true
      });
    }
  }

  return Array.from(byId.values());
}

const countries = loadTestCountries();
const index = buildCountrySearchIndex(countries);

test('dataset covers all world-atlas geometries cleanly without missing Russian names', () => {
  assert.ok(countries.length >= 235, `Expected >=235 entries, got ${countries.length}`);
  for (const c of countries) {
    assert.ok(c.nameRu.length > 0, `Empty nameRu for ${c.id}`);
    assert.ok(/[а-яёА-ЯЁ]/.test(c.nameRu), `Expected Cyrillic nameRu for ${c.id}: ${c.nameRu}`);
  }
});

test('damerauLevenshtein treats adjacent transposition as distance 1', () => {
  assert.equal(damerauLevenshtein('франция', 'фарнция'), 1);
  assert.equal(damerauLevenshtein('германия', 'гемрания'), 1);
});

test('normalizeRussianQuery strips voice commands and prepositions', () => {
  assert.equal(normalizeRussianQuery('Покажи пожалуйста Францию!'), 'францию');
  assert.equal(normalizeRussianQuery('Где находится Швейцария?'), 'швейцария');
  assert.equal(normalizeRussianQuery('Науру'), 'науру');
});

test('exact and colloquial Russian aliases resolve accurately', () => {
  const cases: Array<[string, string]> = [
    ['Россия', 'Россия'],
    ['РФ', 'Россия'],
    ['США', 'США'],
    ['Америка', 'США'],
    ['Китай', 'Китай'],
    ['КНР', 'Китай'],
    ['Англия', 'Великобритания'],
    ['Голландия', 'Нидерланды'],
    ['Белоруссия', 'Беларусь'],
    ['Южная Корея', 'Южная Корея'],
    ['Северная Корея', 'Северная Корея'],
    ['КНДР', 'Северная Корея'],
    ['Эмираты', 'ОАЭ'],
    ['Бирма', 'Мьянма'],
    ['Цейлон', 'Шри-Ланка'],
    ['Доминикана', 'Доминиканская Республика'],
    ['Доминика', 'Доминика'],
    ['Кот-д-Ивуар', 'Кот-д’Ивуар']
  ];

  for (const [query, expected] of cases) {
    const res = searchCountries(query, index);
    assert.ok(res.length > 0, `No match for "${query}"`);
    assert.equal(res[0].country.nameRu, expected, `For "${query}" expected ${expected}, got ${res[0].country.nameRu}`);
  }
});

test('disambiguation pairs never confuse exact matches', () => {
  const exactPairs: Array<[string, string]> = [
    ['Иран', 'Иран'],
    ['Ирак', 'Ирак'],
    ['Австрия', 'Австрия'],
    ['Австралия', 'Австралия'],
    ['Швеция', 'Швеция'],
    ['Швейцария', 'Швейцария'],
    ['Индия', 'Индия'],
    ['Индонезия', 'Индонезия'],
    ['Нигер', 'Нигер'],
    ['Нигерия', 'Нигерия'],
    ['Словакия', 'Словакия'],
    ['Словения', 'Словения'],
    ['Судан', 'Судан'],
    ['Гвинея', 'Гвинея']
  ];

  for (const [query, expected] of exactPairs) {
    const res = searchCountries(query, index);
    assert.equal(res[0]?.country.nameRu, expected, `For "${query}" expected ${expected}`);
  }
});

test('heavy Russian spelling typos, double letters, and transpositions are tolerated', () => {
  const typoCases: Array<[string, string]> = [
    ['Расия', 'Россия'],
    ['Рассея', 'Россия'],
    ['Фарнция', 'Франция'],
    ['Францыя', 'Франция'],
    ['Германея', 'Германия'],
    ['Гемрания', 'Германия'],
    ['Швицария', 'Швейцария'],
    ['Швецыя', 'Швеция'],
    ['Австраля', 'Австралия'],
    ['Козахстан', 'Казахстан'],
    ['Великабретания', 'Великобритания'],
    ['Венесуэлла', 'Венесуэла'],
    ['Филлипины', 'Филиппины'],
    ['Мароко', 'Марокко'],
    ['Тайланд', 'Таиланд'],
    ['Таеланд', 'Таиланд'],
    ['Азербаджан', 'Азербайджан'],
    ['Азейбарджан', 'Азербайджан'],
    ['Португаля', 'Португалия'],
    ['Лихтинштейн', 'Лихтенштейн'],
    ['Люксимбург', 'Люксембург'],
    ['Кот д ивуар', 'Кот-д’Ивуар'],
    ['Саудовская оравия', 'Саудовская Аравия'],
    ['Южная карея', 'Южная Корея'],
    ['Голандия', 'Нидерланды'],
    ['Сшо', 'США'],
    ['Оае', 'ОАЭ'],
    ['Модагаскар', 'Мадагаскар'],
    ['Сенгапур', 'Сингапур'],
    ['Египид', 'Египет']
  ];

  for (const [query, expected] of typoCases) {
    const res = searchCountries(query, index);
    assert.ok(res.length > 0, `No fuzzy match for "${query}"`);
    assert.equal(
      res[0].country.nameRu,
      expected,
      `For typo "${query}" expected ${expected}, got ${res[0].country.nameRu} (score=${res[0].score.toFixed(3)})`
    );
  }
});

test('voice command phrases and declined case forms resolve correctly', () => {
  const voiceCases: Array<[string, string]> = [
    ['покажи францию', 'Франция'],
    ['найди германию', 'Германия'],
    ['обведи бразилию', 'Бразилия'],
    ['в японию', 'Япония'],
    ['где находится италия', 'Италия'],
    ['выдели испанией', 'Испания'],
    ['покажи пожалуйста великобританию', 'Великобритания']
  ];

  for (const [query, expected] of voiceCases) {
    const res = searchCountries(query, index);
    assert.equal(res[0]?.country.nameRu, expected, `For voice "${query}" expected ${expected}`);
  }
});

test('QWERTY layout mistake recovers Russian country name', () => {
  const res1 = searchCountries('hjccbz', index);
  assert.equal(res1[0]?.country.nameRu, 'Россия');
  assert.equal(res1[0]?.fromLayoutFix, true);

  const res2 = searchCountries('ahfcybz', index);
  assert.equal(res2[0]?.country.nameRu, 'Франция');
});

test('speech alternatives scorer chooses best country across alternatives', () => {
  const { matches } = searchVoiceAlternatives(['о бэ', 'ОАЭ'], index);
  assert.equal(matches[0]?.country.nameRu, 'ОАЭ');
});

test('gibberish does not match random countries', () => {
  assert.equal(searchCountries('фывапролд', index).length, 0);
  assert.equal(searchCountries('абв', index).length, 0);
  assert.equal(searchCountries('я', index).length, 0);
});
