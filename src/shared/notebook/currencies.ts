/**
 * The currencies whose sign can be put in a note («@валюта»): the sign, the ISO code, the name and the countries
 * (Russian), English words to find it by. A reference table, as the emoji list is — one row each.
 */

export interface Currency {
  /** ISO 4217 code: RUB, USD… */
  code: string
  /** Its sign as written: ₽, $, €… (a code-like one where the currency has no sign of its own). */
  sign: string
  name: string
  /** Where it is paid. */
  where: string
  /** English words it is found by. */
  en: string
}

export const CURRENCIES: readonly Currency[] = [
  { code: 'RUB', sign: '₽', name: 'Российский рубль', where: 'Россия', en: 'russian ruble rouble russia' },
  { code: 'USD', sign: '$', name: 'Доллар США', where: 'США', en: 'us dollar usa united states' },
  { code: 'EUR', sign: '€', name: 'Евро', where: 'Еврозона', en: 'euro europe eurozone' },
  { code: 'GBP', sign: '£', name: 'Фунт стерлингов', where: 'Великобритания', en: 'pound sterling uk britain' },
  { code: 'JPY', sign: '¥', name: 'Японская иена', where: 'Япония', en: 'japanese yen japan' },
  { code: 'CNY', sign: '¥', name: 'Китайский юань', where: 'Китай', en: 'chinese yuan renminbi china' },
  { code: 'CHF', sign: '₣', name: 'Швейцарский франк', where: 'Швейцария, Лихтенштейн', en: 'swiss franc switzerland' },
  { code: 'KZT', sign: '₸', name: 'Казахстанский тенге', where: 'Казахстан', en: 'kazakhstani tenge kazakhstan' },
  { code: 'UAH', sign: '₴', name: 'Украинская гривна', where: 'Украина', en: 'ukrainian hryvnia ukraine' },
  { code: 'BYN', sign: 'Br', name: 'Белорусский рубль', where: 'Беларусь', en: 'belarusian ruble belarus' },
  { code: 'GEL', sign: '₾', name: 'Грузинский лари', where: 'Грузия', en: 'georgian lari georgia' },
  { code: 'AMD', sign: '֏', name: 'Армянский драм', where: 'Армения', en: 'armenian dram armenia' },
  { code: 'AZN', sign: '₼', name: 'Азербайджанский манат', where: 'Азербайджан', en: 'azerbaijani manat azerbaijan' },
  { code: 'UZS', sign: 'сўм', name: 'Узбекский сум', where: 'Узбекистан', en: 'uzbekistani sum som uzbekistan' },
  { code: 'KGS', sign: '⃀', name: 'Киргизский сом', where: 'Киргизия', en: 'kyrgyzstani som kyrgyzstan' },
  { code: 'TJS', sign: 'SM', name: 'Таджикский сомони', where: 'Таджикистан', en: 'tajikistani somoni tajikistan' },
  { code: 'MDL', sign: 'L', name: 'Молдавский лей', where: 'Молдова', en: 'moldovan leu moldova' },
  { code: 'TRY', sign: '₺', name: 'Турецкая лира', where: 'Турция', en: 'turkish lira turkey' },
  { code: 'INR', sign: '₹', name: 'Индийская рупия', where: 'Индия', en: 'indian rupee india' },
  { code: 'KRW', sign: '₩', name: 'Южнокорейская вона', where: 'Южная Корея', en: 'south korean won korea' },
  { code: 'ILS', sign: '₪', name: 'Новый израильский шекель', where: 'Израиль', en: 'israeli new shekel israel' },
  { code: 'THB', sign: '฿', name: 'Тайский бат', where: 'Таиланд', en: 'thai baht thailand' },
  { code: 'VND', sign: '₫', name: 'Вьетнамский донг', where: 'Вьетнам', en: 'vietnamese dong vietnam' },
  { code: 'PHP', sign: '₱', name: 'Филиппинское песо', where: 'Филиппины', en: 'philippine peso philippines' },
  { code: 'IDR', sign: 'Rp', name: 'Индонезийская рупия', where: 'Индонезия', en: 'indonesian rupiah indonesia' },
  { code: 'MYR', sign: 'RM', name: 'Малайзийский ринггит', where: 'Малайзия', en: 'malaysian ringgit malaysia' },
  { code: 'SGD', sign: 'S$', name: 'Сингапурский доллар', where: 'Сингапур', en: 'singapore dollar singapore' },
  { code: 'HKD', sign: 'HK$', name: 'Гонконгский доллар', where: 'Гонконг', en: 'hong kong dollar' },
  { code: 'MNT', sign: '₮', name: 'Монгольский тугрик', where: 'Монголия', en: 'mongolian tugrik mongolia' },
  { code: 'AED', sign: 'د.إ', name: 'Дирхам ОАЭ', where: 'ОАЭ', en: 'uae dirham emirates' },
  { code: 'SAR', sign: '﷼', name: 'Саудовский риял', where: 'Саудовская Аравия', en: 'saudi riyal arabia' },
  { code: 'EGP', sign: 'E£', name: 'Египетский фунт', where: 'Египет', en: 'egyptian pound egypt' },
  { code: 'PLN', sign: 'zł', name: 'Польский злотый', where: 'Польша', en: 'polish zloty poland' },
  { code: 'CZK', sign: 'Kč', name: 'Чешская крона', where: 'Чехия', en: 'czech koruna crown czechia' },
  { code: 'HUF', sign: 'Ft', name: 'Венгерский форинт', where: 'Венгрия', en: 'hungarian forint hungary' },
  { code: 'RON', sign: 'lei', name: 'Румынский лей', where: 'Румыния', en: 'romanian leu romania' },
  { code: 'BGN', sign: 'лв', name: 'Болгарский лев', where: 'Болгария', en: 'bulgarian lev bulgaria' },
  { code: 'RSD', sign: 'дин', name: 'Сербский динар', where: 'Сербия', en: 'serbian dinar serbia' },
  { code: 'SEK', sign: 'kr', name: 'Шведская крона', where: 'Швеция', en: 'swedish krona sweden' },
  { code: 'NOK', sign: 'kr', name: 'Норвежская крона', where: 'Норвегия', en: 'norwegian krone norway' },
  { code: 'DKK', sign: 'kr', name: 'Датская крона', where: 'Дания', en: 'danish krone denmark' },
  { code: 'CAD', sign: 'C$', name: 'Канадский доллар', where: 'Канада', en: 'canadian dollar canada' },
  { code: 'AUD', sign: 'A$', name: 'Австралийский доллар', where: 'Австралия', en: 'australian dollar australia' },
  { code: 'NZD', sign: 'NZ$', name: 'Новозеландский доллар', where: 'Новая Зеландия', en: 'new zealand dollar' },
  { code: 'MXN', sign: 'Mex$', name: 'Мексиканское песо', where: 'Мексика', en: 'mexican peso mexico' },
  { code: 'BRL', sign: 'R$', name: 'Бразильский реал', where: 'Бразилия', en: 'brazilian real brazil' },
  { code: 'ARS', sign: 'AR$', name: 'Аргентинское песо', where: 'Аргентина', en: 'argentine peso argentina' },
  { code: 'PYG', sign: '₲', name: 'Парагвайский гуарани', where: 'Парагвай', en: 'paraguayan guarani paraguay' },
  { code: 'CRC', sign: '₡', name: 'Костариканский колон', where: 'Коста-Рика', en: 'costa rican colon' },
  { code: 'NGN', sign: '₦', name: 'Нигерийская найра', where: 'Нигерия', en: 'nigerian naira nigeria' },
  { code: 'GHS', sign: '₵', name: 'Ганский седи', where: 'Гана', en: 'ghanaian cedi ghana' },
  { code: 'ZAR', sign: 'R', name: 'Южноафриканский рэнд', where: 'ЮАР', en: 'south african rand africa' },
  { code: 'LAK', sign: '₭', name: 'Лаосский кип', where: 'Лаос', en: 'lao kip laos' },
  { code: 'BTC', sign: '₿', name: 'Биткоин', where: 'Криптовалюта', en: 'bitcoin crypto' },
]

/** The currencies a query names (all — for an empty one): every word of it in the sign, code, name, countries or English words. */
export function searchCurrencies(query: string, list: readonly Currency[] = CURRENCIES): Currency[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [...list]
  const text = (c: Currency) => `${c.sign} ${c.code} ${c.name} ${c.where} ${c.en}`.toLowerCase()
  return list
    .map((c, i) => ({ c, i, exact: words.some((w) => c.code.toLowerCase() === w || c.sign.toLowerCase() === w) }))
    .filter((x) => words.every((w) => text(x.c).includes(w)))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || a.i - b.i)
    .map((x) => x.c)
}
