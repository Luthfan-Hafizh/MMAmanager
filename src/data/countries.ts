// Countries, the eight regions of the sport and each country's own list of names (data/names.ts).
// `talent` is how many fighters a scene produces relative to the rest of its region.

export type RegionId = "na" | "sa" | "we" | "ee" | "ea" | "af" | "wa" | "oc";

export interface RegionDef {
  id: RegionId;
  name: string;
  short: string;
}

export const REGIONS: Record<RegionId, RegionDef> = {
  na: { id: "na", name: "North America", short: "N. America" },
  sa: { id: "sa", name: "South America", short: "S. America" },
  we: { id: "we", name: "Western Europe", short: "W. Europe" },
  ee: { id: "ee", name: "Eastern Europe & Central Asia", short: "E. Europe" },
  ea: { id: "ea", name: "East & Southeast Asia", short: "Asia" },
  af: { id: "af", name: "Africa", short: "Africa" },
  wa: { id: "wa", name: "Middle East & South Asia", short: "Middle East" },
  oc: { id: "oc", name: "Oceania", short: "Oceania" },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

export interface CountryDef {
  code: string;
  name: string;
  region: RegionId;
  /** The list its people's names come from (data/names.ts). */
  culture: string;
  /** A second list, and its share of the country's fighters. */
  alt?: [string, number];
  talent: number;
  cities: string[];
}

const C = (code: string, name: string, region: RegionId, culture: string, talent: number, cities: string, alt?: [string, number]): CountryDef => ({
  code,
  name,
  region,
  culture,
  talent,
  cities: cities.split("|"),
  alt,
});

export const COUNTRY_LIST: CountryDef[] = [
  // North America
  C("US", "United States", "na", "american", 40, "Las Vegas|Los Angeles|New York|Miami|Denver|Albuquerque|Phoenix|Houston|Chicago|Philadelphia|Atlanta|San Jose|Sacramento|Boston|Nashville|Salt Lake City|Columbus|Milwaukee|Newark|Kansas City|San Diego|Dallas", ["latino", 0.2]),
  C("CA", "Canada", "na", "american", 5, "Toronto|Montreal|Vancouver|Edmonton|Calgary|Winnipeg", ["quebec", 0.3]),
  C("MX", "Mexico", "na", "hispanic", 6, "Mexico City|Tijuana|Guadalajara|Monterrey|Puebla"),
  C("PR", "Puerto Rico", "na", "caribbean", 0.8, "San Juan|Ponce"),
  C("CU", "Cuba", "na", "caribbean", 1.4, "Havana|Santiago de Cuba"),
  C("DO", "Dominican Republic", "na", "caribbean", 0.6, "Santo Domingo"),
  C("JM", "Jamaica", "na", "jamaican", 0.6, "Kingston|Montego Bay"),
  C("PA", "Panama", "na", "hispanic", 0.4, "Panama City"),
  C("CR", "Costa Rica", "na", "hispanic", 0.3, "San José"),
  C("GT", "Guatemala", "na", "hispanic", 0.3, "Guatemala City"),
  // South America
  C("BR", "Brazil", "sa", "brazil", 30, "São Paulo|Rio de Janeiro|Curitiba|Belo Horizonte|Manaus|Salvador|Recife|Fortaleza|Florianópolis|Porto Alegre|Belém|Natal|Goiânia|Brasília"),
  C("AR", "Argentina", "sa", "rioplatense", 3, "Buenos Aires|Córdoba|Rosario|Mendoza"),
  C("CL", "Chile", "sa", "chilean", 1.5, "Santiago|Valparaíso"),
  C("PE", "Peru", "sa", "peruvian", 2, "Lima|Arequipa|Cusco"),
  C("CO", "Colombia", "sa", "colombian", 1.2, "Bogotá|Medellín|Cali"),
  C("VE", "Venezuela", "sa", "venezuelan", 1.5, "Caracas|Maracaibo|Valencia"),
  C("EC", "Ecuador", "sa", "ecuadorian", 1.4, "Quito|Guayaquil|Chone"),
  C("UY", "Uruguay", "sa", "rioplatense", 0.5, "Montevideo"),
  C("PY", "Paraguay", "sa", "rioplatense", 0.4, "Asunción"),
  C("BO", "Bolivia", "sa", "peruvian", 0.3, "La Paz|Santa Cruz"),
  // Western Europe
  C("GB-ENG", "England", "we", "english", 10, "London|Manchester|Liverpool|Birmingham|Leeds|Nottingham|Newcastle|Bristol|Sheffield"),
  C("GB-SCT", "Scotland", "we", "scottish", 2, "Glasgow|Edinburgh|Aberdeen"),
  C("GB-WLS", "Wales", "we", "welsh", 1.5, "Cardiff|Swansea|Newport"),
  C("GB-NIR", "Northern Ireland", "we", "ulster", 0.7, "Belfast|Derry"),
  C("IE", "Ireland", "we", "irish", 2.5, "Dublin|Cork|Limerick|Galway"),
  C("FR", "France", "we", "french", 7, "Paris|Marseille|Lyon|Nice|Toulouse|Bordeaux|Lille|Nantes", ["maghreb", 0.2]),
  C("DE", "Germany", "we", "german", 5, "Berlin|Hamburg|Munich|Cologne|Frankfurt|Düsseldorf|Stuttgart", ["turkish", 0.15]),
  C("NL", "Netherlands", "we", "dutch", 3, "Amsterdam|Rotterdam|The Hague|Utrecht|Eindhoven", ["dutchnew", 0.15]),
  C("BE", "Belgium", "we", "flemish", 1.5, "Brussels|Antwerp|Liège|Ghent", ["walloon", 0.4]),
  C("ES", "Spain", "we", "spanish", 3, "Madrid|Barcelona|Valencia|Seville|Alicante|Bilbao"),
  C("PT", "Portugal", "we", "portuguese", 1, "Lisbon|Porto"),
  C("IT", "Italy", "we", "italian", 3, "Rome|Milan|Naples|Turin|Bologna"),
  C("CH", "Switzerland", "we", "swiss", 1, "Zurich|Geneva|Basel", ["french", 0.3]),
  C("AT", "Austria", "we", "austrian", 1, "Vienna|Graz|Salzburg"),
  C("SE", "Sweden", "we", "swedish", 2.5, "Stockholm|Gothenburg|Malmö"),
  C("NO", "Norway", "we", "norwegian", 1, "Oslo|Bergen"),
  C("DK", "Denmark", "we", "danish", 1, "Copenhagen|Aarhus"),
  C("FI", "Finland", "we", "finnish", 0.8, "Helsinki|Tampere"),
  C("IS", "Iceland", "we", "icelandic", 0.4, "Reykjavík"),
  C("GR", "Greece", "we", "greek", 0.8, "Athens|Thessaloniki"),
  // Eastern Europe and Central Asia
  C("RU", "Russia", "ee", "russian", 22, "Moscow|Saint Petersburg|Makhachkala|Grozny|Kazan|Yekaterinburg|Krasnodar|Novosibirsk|Ufa|Kaspiysk", ["caucasus", 0.55]),
  C("PL", "Poland", "ee", "polish", 6, "Warsaw|Kraków|Łódź|Gdańsk|Wrocław|Poznań|Szczecin"),
  C("CZ", "Czechia", "ee", "czech", 2.5, "Prague|Brno|Ostrava"),
  C("SK", "Slovakia", "ee", "slovak", 1, "Bratislava|Košice"),
  C("UA", "Ukraine", "ee", "ukrainian", 4, "Kyiv|Kharkiv|Odesa|Lviv|Dnipro"),
  C("BY", "Belarus", "ee", "belarusian", 1.2, "Minsk|Brest"),
  C("LT", "Lithuania", "ee", "lithuanian", 0.8, "Vilnius|Kaunas"),
  C("LV", "Latvia", "ee", "latvian", 0.4, "Riga"),
  C("EE", "Estonia", "ee", "estonian", 0.3, "Tallinn"),
  C("RO", "Romania", "ee", "romanian", 1, "Bucharest|Cluj-Napoca|Iași"),
  C("MD", "Moldova", "ee", "romanian", 0.6, "Chișinău"),
  C("BG", "Bulgaria", "ee", "bulgarian", 0.8, "Sofia|Plovdiv|Varna"),
  C("RS", "Serbia", "ee", "serbocroat", 1, "Belgrade|Novi Sad|Niš"),
  C("HR", "Croatia", "ee", "serbocroat", 1.2, "Zagreb|Split|Rijeka"),
  C("BA", "Bosnia and Herzegovina", "ee", "bosnian", 0.6, "Sarajevo|Mostar"),
  C("ME", "Montenegro", "ee", "serbocroat", 0.3, "Podgorica"),
  C("MK", "North Macedonia", "ee", "macedonian", 0.3, "Skopje"),
  C("AL", "Albania", "ee", "albanian", 0.4, "Tirana"),
  C("SI", "Slovenia", "ee", "slovene", 0.3, "Ljubljana"),
  C("HU", "Hungary", "ee", "hungarian", 0.6, "Budapest|Debrecen"),
  C("GE", "Georgia", "ee", "georgian", 2.5, "Tbilisi|Batumi|Kutaisi"),
  C("AM", "Armenia", "ee", "armenian", 1.5, "Yerevan|Gyumri"),
  C("AZ", "Azerbaijan", "ee", "azeri", 1.5, "Baku|Ganja"),
  C("KZ", "Kazakhstan", "ee", "kazakh", 3, "Almaty|Astana|Shymkent|Karaganda"),
  C("KG", "Kyrgyzstan", "ee", "kyrgyz", 2, "Bishkek|Osh"),
  C("UZ", "Uzbekistan", "ee", "uzbek", 2, "Tashkent|Samarkand|Bukhara"),
  C("TJ", "Tajikistan", "ee", "tajik", 1.2, "Dushanbe"),
  C("TM", "Turkmenistan", "ee", "turkmen", 0.3, "Ashgabat"),
  // East and Southeast Asia
  C("JP", "Japan", "ea", "japanese", 6, "Tokyo|Osaka|Yokohama|Nagoya|Saitama|Fukuoka|Sapporo|Kobe"),
  C("KR", "South Korea", "ea", "korean", 3, "Seoul|Busan|Incheon|Daegu"),
  C("CN", "China", "ea", "chinese", 7, "Beijing|Shanghai|Chengdu|Shenzhen|Guangzhou|Hohhot|Xi'an|Kunming"),
  C("TW", "Taiwan", "ea", "taiwanese", 0.5, "Taipei|Kaohsiung"),
  C("HK", "Hong Kong", "ea", "cantonese", 0.2, "Hong Kong"),
  C("MN", "Mongolia", "ea", "mongolian", 1.5, "Ulaanbaatar|Erdenet"),
  C("PH", "Philippines", "ea", "filipino", 2, "Manila|Baguio|Cebu|Davao"),
  C("TH", "Thailand", "ea", "thai", 2, "Bangkok|Phuket|Chiang Mai|Pattaya"),
  C("VN", "Vietnam", "ea", "vietnamese", 0.6, "Ho Chi Minh City|Hanoi"),
  C("ID", "Indonesia", "ea", "indonesian", 1, "Jakarta|Denpasar|Surabaya|Bandung"),
  C("MY", "Malaysia", "ea", "malaysian", 0.6, "Kuala Lumpur|Penang"),
  C("SG", "Singapore", "ea", "singaporean", 0.4, "Singapore"),
  C("MM", "Myanmar", "ea", "burmese", 0.4, "Yangon|Mandalay|Hakha"),
  // Africa
  C("NG", "Nigeria", "af", "nigerian", 3, "Lagos|Abuja|Ibadan|Port Harcourt"),
  C("CM", "Cameroon", "af", "cameroonian", 2, "Douala|Yaoundé"),
  C("ZA", "South Africa", "af", "southafrican", 3, "Johannesburg|Cape Town|Durban|Pretoria"),
  C("CD", "DR Congo", "af", "congolese", 1.5, "Kinshasa|Lubumbashi"),
  C("GH", "Ghana", "af", "ghanaian", 0.8, "Accra|Kumasi"),
  C("SN", "Senegal", "af", "senegalese", 1.5, "Dakar|Thiès"),
  C("CI", "Ivory Coast", "af", "ivorian", 0.6, "Abidjan"),
  C("MA", "Morocco", "af", "maghreb", 2, "Casablanca|Rabat|Marrakesh|Tangier"),
  C("DZ", "Algeria", "af", "maghreb", 1, "Algiers|Oran"),
  C("TN", "Tunisia", "af", "maghreb", 0.8, "Tunis|Sfax"),
  C("EG", "Egypt", "af", "egyptian", 1.5, "Cairo|Alexandria"),
  C("KE", "Kenya", "af", "kenyan", 0.5, "Nairobi|Mombasa"),
  C("AO", "Angola", "af", "angolan", 0.5, "Luanda"),
  C("ZW", "Zimbabwe", "af", "zimbabwean", 0.4, "Harare|Bulawayo"),
  C("UG", "Uganda", "af", "ugandan", 0.3, "Kampala"),
  // Middle East and South Asia
  C("AE", "United Arab Emirates", "wa", "gulf", 1, "Abu Dhabi|Dubai|Sharjah"),
  C("SA", "Saudi Arabia", "wa", "gulf", 1, "Riyadh|Jeddah"),
  C("BH", "Bahrain", "wa", "gulf", 0.5, "Manama"),
  C("KW", "Kuwait", "wa", "gulf", 0.4, "Kuwait City"),
  C("JO", "Jordan", "wa", "levantine", 0.6, "Amman"),
  C("LB", "Lebanon", "wa", "levantine", 0.6, "Beirut"),
  C("IQ", "Iraq", "wa", "iraqi", 0.8, "Baghdad|Erbil|Basra"),
  C("SY", "Syria", "wa", "levantine", 0.4, "Damascus|Aleppo"),
  C("IR", "Iran", "wa", "persian", 2.5, "Tehran|Mashhad|Tabriz|Isfahan"),
  C("TR", "Türkiye", "wa", "turkish", 2, "Istanbul|Ankara|Izmir|Bursa"),
  C("IL", "Israel", "wa", "hebrew", 0.6, "Tel Aviv|Haifa"),
  C("PK", "Pakistan", "wa", "pakistani", 1, "Karachi|Lahore|Islamabad"),
  C("IN", "India", "wa", "indian", 2, "Mumbai|New Delhi|Bengaluru|Chandigarh"),
  C("AF", "Afghanistan", "wa", "afghan", 0.8, "Kabul|Herat"),
  // Oceania
  C("AU", "Australia", "oc", "australian", 6, "Sydney|Melbourne|Brisbane|Perth|Adelaide|Gold Coast"),
  C("NZ", "New Zealand", "oc", "english", 2.5, "Auckland|Wellington|Christchurch", ["islander", 0.35]),
  C("FJ", "Fiji", "oc", "fijian", 0.3, "Suva"),
  C("WS", "Samoa", "oc", "samoan", 0.3, "Apia"),
  C("TO", "Tonga", "oc", "tongan", 0.3, "Nukuʻalofa"),
  C("PG", "Papua New Guinea", "oc", "papuan", 0.2, "Port Moresby"),
];

/**
 * Countries that host shows but aren't a scene of their own in the game: no gyms, no
 * fighters drawn from them, not offered as a home. They give an event's place its name.
 */
const HOSTS: CountryDef[] = [
  C("QA", "Qatar", "wa", "gulf", 0, "Doha|Al Rayyan"),
  C("RW", "Rwanda", "af", "rwandan", 0, "Kigali"),
];

export const COUNTRIES: Record<string, CountryDef> = Object.fromEntries([...COUNTRY_LIST, ...HOSTS].map((c) => [c.code, c]));

/** Countries nobody is made from here, but a real fighter is, or an event is held in: their name, region and biggest city. */
const OTHERS: Record<string, [name: string, region: RegionId, city: string]> = {
  GB: ["Great Britain", "we", "London"],
  SR: ["Suriname", "sa", "Paramaribo"],
  GN: ["Guinea", "af", "Conakry"],
  SL: ["Sierra Leone", "af", "Freetown"],
  GW: ["Guinea-Bissau", "af", "Bissau"],
  BJ: ["Benin", "af", "Cotonou"],
  TD: ["Chad", "af", "N'Djamena"],
  LR: ["Liberia", "af", "Monrovia"],
  TZ: ["Tanzania", "af", "Dar es Salaam"],
  MZ: ["Mozambique", "af", "Maputo"],
  ZM: ["Zambia", "af", "Lusaka"],
  PS: ["Palestine", "wa", "Ramallah"],
};

/** A country's name inside a sentence: "a following in the United States", "a long way from Brazil". */
export function landOf(code: string): string {
  const { name } = countryOf(code);
  return /^(United |Netherlands|Philippines|Dominican Republic|DR Congo)/.test(name) ? `the ${name}` : name;
}

export function countryOf(code: string): CountryDef {
  return (
    COUNTRIES[code] ?? {
      code,
      name: OTHERS[code]?.[0] ?? code,
      region: OTHERS[code]?.[1] ?? "we",
      culture: "english",
      talent: 0.1,
      cities: [OTHERS[code]?.[2] ?? "Capital"],
    }
  );
}

/** Countries whose people get by in each other's language, or live much the same way. */
const KIN = [
  "US CA GB-ENG GB-SCT GB-WLS GB-NIR IE JM AU NZ",
  "MX PR CU DO PA CR GT AR CL PE CO VE EC UY PY BO ES",
  "BR PT AO",
  "FR BE CH CM CD SN CI",
  "DE AT CH",
  "NL BE",
  "SE NO DK FI IS",
  "RU BY UA KZ KG UZ TM TJ AZ",
  "CZ SK",
  "RS HR BA ME MK BG SI",
  "AL MK",
  "LT LV EE",
  "IR AF TJ",
  "MA DZ TN EG AE SA BH KW JO LB IQ SY QA",
  "TR AZ",
  "PK IN",
  "CN TW HK SG MY",
  "ID MY SG",
  "NG GH",
  "KE UG RW",
  "ZA ZW",
  "NZ WS TO FJ PG",
].map((x) => new Set(x.split(" ")));

/** Two countries close enough that a move from one to the other is less of a wrench. */
export function akin(a: string, b: string): boolean {
  return a === b || countryOf(a).culture === countryOf(b).culture || KIN.some((x) => x.has(a) && x.has(b));
}

/** Where Spanish is spoken in the Americas. */
export function latin(code: string): boolean {
  return countryOf(code).region === "sa" || (countryOf(code).region === "na" && akin(code, "MX"));
}

export function countriesIn(region: RegionId): CountryDef[] {
  return COUNTRY_LIST.filter((c) => c.region === region);
}

/** Flag image for a country code (flagcdn serves the UK nations as gb-eng and so on). */
export function flagUrl(code: string, width: 20 | 40 | 80 = 40): string {
  return `https://flagcdn.com/w${width}/${code.toLowerCase()}.png`;
}
