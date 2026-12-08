export interface CountryRuOverride {
  nameRu?: string;
  aliases?: string[];
  isTerritory?: boolean;
}

/**
 * Curated Russian names, common colloquial forms, acronyms, and historical names
 * keyed by ISO 3166-1 numeric code (3-digit zero-padded string).
 */
export const RUSSIAN_OVERRIDES_BY_ISO: Record<string, CountryRuOverride> = {
  '004': { aliases: ['Исламский Эмират Афганистан'] },
  '010': { nameRu: 'Антарктида', aliases: ['Антарктика'], isTerritory: true },
  '016': { isTerritory: true },
  '020': { aliases: ['Княжество Андорра'] },
  '028': { aliases: ['Антигуа'] },
  '036': { aliases: ['Австралийский Союз'] },
  '044': { aliases: ['Багамские Острова', 'Содружество Багамских Островов'] },
  '056': { aliases: ['Королевство Бельгия'] },
  '060': { aliases: ['Бермудские Острова'], isTerritory: true },
  '070': { aliases: ['Босния', 'БиГ'] },
  '076': { aliases: ['Федеративная Республика Бразилия'] },
  '086': { isTerritory: true },
  '090': { aliases: ['Соломоновы'] },
  '092': { aliases: ['Британские Виргинские Острова'], isTerritory: true },
  '104': { aliases: ['Бирма'] },
  '112': { aliases: ['Белоруссия', 'Республика Беларусь'] },
  '132': { aliases: ['Острова Зелёного Мыса', 'Острова Зеленого Мыса', 'Кабо Верде'] },
  '136': { aliases: ['Каймановы Острова'], isTerritory: true },
  '140': {
    nameRu: 'ЦАР',
    aliases: ['Центральноафриканская Республика', 'Центрально-Африканская Республика']
  },
  '144': { aliases: ['Цейлон', 'Шри Ланка'] },
  '156': {
    nameRu: 'Китай',
    aliases: ['КНР', 'Китайская Народная Республика', 'Поднебесная']
  },
  '158': { aliases: ['Китайская Республика'], isTerritory: true },
  '174': { aliases: ['Коморские Острова'] },
  '178': {
    nameRu: 'Республика Конго',
    aliases: ['Конго', 'Конго-Браззавиль']
  },
  '180': {
    nameRu: 'Демократическая Республика Конго',
    aliases: ['ДР Конго', 'ДРК', 'Конго-Киншаса', 'Заир']
  },
  '184': { isTerritory: true },
  '203': { aliases: ['Чешская Республика'] },
  '208': { aliases: ['Королевство Дания'] },
  '214': { aliases: ['Доминикана'] },
  '234': { nameRu: 'Фарерские острова', aliases: ['Фареры'], isTerritory: true },
  '238': { aliases: ['Мальвинские острова', 'Фолкленды'], isTerritory: true },
  '239': { isTerritory: true },
  '248': { isTerritory: true },
  '250': { aliases: ['Французская Республика'] },
  '258': { isTerritory: true },
  '260': { isTerritory: true },
  '275': { nameRu: 'Палестина', aliases: ['Государство Палестина'] },
  '276': { aliases: ['ФРГ', 'Федеративная Республика Германия'] },
  '304': { isTerritory: true },
  '316': { isTerritory: true },
  '334': { isTerritory: true },
  '336': { aliases: ['Святой Престол'] },
  '344': { isTerritory: true },
  '364': { aliases: ['Персия', 'Исламская Республика Иран'] },
  '384': { aliases: ['Кот д Ивуар', 'Кот-д-Ивуар', 'Кот дивуар', 'Берег Слоновой Кости'] },
  '408': {
    nameRu: 'Северная Корея',
    aliases: ['КНДР', 'Корейская Народно-Демократическая Республика']
  },
  '410': {
    nameRu: 'Южная Корея',
    aliases: ['Республика Корея', 'Корея']
  },
  '417': { aliases: ['Кыргызстан', 'Киргизская Республика'] },
  '446': { isTerritory: true },
  '462': { aliases: ['Мальдивские Острова'] },
  '498': { aliases: ['Молдова', 'Республика Молдова'] },
  '500': { isTerritory: true },
  '528': { aliases: ['Голландия', 'Королевство Нидерландов'] },
  '531': { isTerritory: true },
  '533': { isTerritory: true },
  '534': { isTerritory: true },
  '540': { isTerritory: true },
  '570': { isTerritory: true },
  '574': { isTerritory: true },
  '580': { isTerritory: true },
  '598': { aliases: ['Папуа Новая Гвинея', 'Папуа'] },
  '608': { aliases: ['Филиппинские Острова'] },
  '612': { isTerritory: true },
  '624': { aliases: ['Гвинея Бисау'] },
  '626': { aliases: ['Тимор-Лешти', 'Тимор'] },
  '630': { isTerritory: true },
  '643': {
    nameRu: 'Россия',
    aliases: ['РФ', 'Российская Федерация']
  },
  '652': { isTerritory: true },
  '654': { aliases: ['Остров Святой Елены'], isTerritory: true },
  '659': { aliases: ['Сент-Китс'] },
  '660': { isTerritory: true },
  '663': { isTerritory: true },
  '666': { isTerritory: true },
  '670': { aliases: ['Сент-Винсент'] },
  '678': { aliases: ['Сан-Томе'] },
  '682': { aliases: ['Саудия'] },
  '690': { aliases: ['Сейшелы', 'Сейшельские'] },
  '703': { aliases: ['Словацкая Республика'] },
  '710': {
    nameRu: 'ЮАР',
    aliases: ['Южно-Африканская Республика', 'Южноафриканская Республика', 'Южная Африка']
  },
  '732': {
    nameRu: 'Западная Сахара',
    aliases: ['САДР', 'Сахарская Арабская Демократическая Республика'],
    isTerritory: true
  },
  '748': { aliases: ['Свазиленд'] },
  '764': { aliases: ['Тайланд', 'Сиам'] },
  '780': { aliases: ['Тринидад'] },
  '784': {
    nameRu: 'ОАЭ',
    aliases: ['Объединённые Арабские Эмираты', 'Объединенные Арабские Эмираты', 'Арабские Эмираты', 'Эмираты']
  },
  '792': { aliases: ['Тюркие', 'Турецкая Республика'] },
  '795': {
    nameRu: 'Туркменистан',
    aliases: ['Туркмения']
  },
  '796': { isTerritory: true },
  '807': { aliases: ['Македония', 'Республика Северная Македония'] },
  '826': {
    nameRu: 'Великобритания',
    aliases: ['Англия', 'Британия', 'Соединённое Королевство', 'Соединенное Королевство']
  },
  '831': { isTerritory: true },
  '832': { isTerritory: true },
  '833': { aliases: ['Мэн'], isTerritory: true },
  '840': {
    nameRu: 'США',
    aliases: [
      'Америка',
      'Штаты',
      'Соединённые Штаты Америки',
      'Соединенные Штаты Америки',
      'Соединённые Штаты',
      'Соединенные Штаты'
    ]
  },
  '850': { aliases: ['Американские Виргинские Острова'], isTerritory: true },
  '876': { isTerritory: true }
};

/**
 * Fallback Russian entries for world-atlas geometries that do not carry an ISO numeric id.
 */
export const RUSSIAN_BY_NATURAL_EARTH_NAME: Record<string, { id: string } & CountryRuOverride> = {
  Kosovo: {
    id: 'ne:kosovo',
    nameRu: 'Косово',
    aliases: ['Республика Косово'],
    isTerritory: true
  },
  'N. Cyprus': {
    id: 'ne:north-cyprus',
    nameRu: 'Северный Кипр',
    aliases: ['ТРСК'],
    isTerritory: true
  },
  Somaliland: {
    id: 'ne:somaliland',
    nameRu: 'Сомалиленд',
    isTerritory: true
  },
  'Indian Ocean Ter.': {
    id: 'ne:indian-ocean-ter',
    nameRu: 'Австралийские территории в Индийском океане',
    aliases: ['Остров Рождества', 'Кокосовые острова'],
    isTerritory: true
  },
  'Siachen Glacier': {
    id: 'ne:siachen-glacier',
    nameRu: 'Ледник Сиачен',
    aliases: ['Сиачен'],
    isTerritory: true
  }
};
