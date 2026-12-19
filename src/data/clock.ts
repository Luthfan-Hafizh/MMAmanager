// The clock on the wall: how far each country is ahead of UTC (standard time), and the cities that
// keep another hour than most of their country. It says how far a fighter's body clock has to move
// for a fight abroad (career/trip.ts): Las Vegas to Abu Dhabi is half a day, London to Paris an hour.

const COUNTRY: Record<string, number> = {
  // North America and the Caribbean
  US: -5, CA: -5, MX: -6, PR: -4, CU: -5, DO: -4, JM: -5, PA: -5, CR: -6, GT: -6,
  // South America
  BR: -3, AR: -3, CL: -4, PE: -5, CO: -5, VE: -4, EC: -5, UY: -3, PY: -3, BO: -4, SR: -3,
  // Western Europe
  GB: 0, "GB-ENG": 0, "GB-SCT": 0, "GB-WLS": 0, "GB-NIR": 0, IE: 0, PT: 0, IS: 0, FR: 1, DE: 1, NL: 1, BE: 1, ES: 1, IT: 1, CH: 1, AT: 1, SE: 1, NO: 1, DK: 1, FI: 2, GR: 2,
  // Eastern Europe and Central Asia
  PL: 1, CZ: 1, SK: 1, RS: 1, HR: 1, BA: 1, ME: 1, MK: 1, AL: 1, SI: 1, HU: 1, XK: 1, UA: 2, LT: 2, LV: 2, EE: 2, RO: 2, MD: 2, BG: 2, BY: 3, RU: 3, GE: 4, AM: 4, AZ: 4, KZ: 5, UZ: 5, TJ: 5, TM: 5, KG: 6,
  // East and Southeast Asia
  JP: 9, KR: 9, CN: 8, TW: 8, HK: 8, MN: 8, PH: 8, MY: 8, SG: 8, TH: 7, VN: 7, ID: 7, MM: 6.5,
  // Africa
  SN: 0, CI: 0, GH: 0, GN: 0, GW: 0, SL: 0, LR: 0, MA: 1, DZ: 1, TN: 1, NG: 1, CM: 1, CD: 1, AO: 1, BJ: 1, TD: 1, ZA: 2, EG: 2, ZW: 2, ZM: 2, MZ: 2, RW: 2, KE: 3, UG: 3, TZ: 3,
  // The Middle East and South Asia
  LB: 2, IL: 2, PS: 2, SA: 3, BH: 3, KW: 3, QA: 3, JO: 3, IQ: 3, SY: 3, TR: 3, IR: 3.5, AE: 4, AF: 4.5, PK: 5, IN: 5.5,
  // Oceania
  AU: 10, PG: 10, NZ: 12, FJ: 12, WS: 13, TO: 13,
};

const at = (hour: number, cities: string): [string, number][] => cities.split("|").map((c) => [c.toLowerCase(), hour]);

/** Cities on another hour than their country's, by country. */
const CITY: Record<string, Map<string, number>> = {
  US: new Map([
    ...at(-8, "Las Vegas|Reno|Los Angeles|San Diego|San Jose|San Francisco|Sacramento|Commerce|Irvine|Glendale|Torrance|Huntington Beach|Alhambra|El Dorado Hills|Victorville|Rancho Cucamonga|Stockton|Fontana|Chula Vista|Laguna Niguel|South Gate|Long Beach|Enumclaw|Spokane|Seattle|Portland|Oakland|Anaheim|Fresno"),
    ...at(-8, "Apple Valley|Bakersfield|Bellflower|Bend|Brawley|Carson|Clovis|Federal Way|Fountain Valley|Hanford|Lake Forest|Lynwood|Newport Beach|Port Angeles|Riverside|San Bernardino|San Clemente|San Ramon|Santa Ana|Santa Rosa|Tacoma|West Covina|Whittier|Winnemucca|Yakima"),
    ...at(-7, "Denver|Englewood|Westminster|Aurora|Colorado Springs|Albuquerque|Phoenix|Mesa|Scottsdale|Salt Lake City|Provo|El Paso|Boise"),
    ...at(-7, "Fort Morgan|Great Falls|Greeley|Helena|Las Cruces|Ogden|Rifle|Tucson|Yuma"),
    ...at(-6, "Houston|Dallas|Fort Worth|Arlington|Austin|San Antonio|Shiner|Pharr|Chicago|Lombard|Bensenville|Milwaukee|Minneapolis|Prior Lake|St. Louis|Kansas City|Lees Summit|Shawnee|Sioux Falls|Nashville|Memphis|Searcy|Tulsa|Oklahoma City|New Orleans|Omaha"),
    ...at(-6, "Baton Rouge|Belleville|Biloxi|Cicero|Clarksville|Davenport|Deer River|Des Moines|Edina|Fond du Lac|Galveston|Gulfport|High Ridge|Hoopeston|Independence|Jefferson City|Lafayette|Lockney|McHenry|Metairie|Muskogee|Naperville|Racine|Scottsboro|Sedalia|St Paul|Texarkana|Topeka|Wichita|Wilburton|Willmar"),
    ...at(-9, "Anchorage"),
    ...at(-10, "Hawaii|Honolulu|Waianae"),
  ]),
  CA: new Map([...at(-8, "Vancouver|North Vancouver|Chilliwack|Kelowna"), ...at(-7, "Edmonton|Calgary|Bonnyville"), ...at(-6, "Winnipeg"), ...at(-4, "Charlottetown|Halifax")]),
  MX: new Map(at(-8, "Tijuana|Baja California|Ensenada|Mexicali")),
  BR: new Map([...at(-4, "Manaus|Coari|Dourados|Fonte Boa|Maués|Rio Preto da Eva"), ...at(-5, "Rio Branco")]),
  RU: new Map([...at(5, "Yekaterinburg|Ufa|Uray"), ...at(7, "Novosibirsk|Kemerovo Oblast|Krasnoyarsk Krai"), ...at(9, "Chita")]),
  AU: new Map([...at(8, "Perth|Joondalup|Pinjarra"), ...at(9.5, "Adelaide|Semaphore")]),
  ID: new Map(at(8, "Bali|Denpasar")),
  CD: new Map(at(2, "Lubumbashi")),
};

/** The hour in a place, ahead of UTC (standard time); null for a country not on the list. */
export function clockOf(city: string | undefined, country: string): number | null {
  const town = (city ?? "").split(",")[0].trim().toLowerCase();
  return CITY[country]?.get(town) ?? COUNTRY[country] ?? null;
}

/**
 * The hours a body clock has to move from one place to another: positive flying east (the harder way),
 * negative flying west, never more than half a day either way.
 */
export function clockGap(from: { city: string; country: string }, to: { city: string; country: string }): number {
  const a = clockOf(from.city, from.country);
  const b = clockOf(to.city, to.country);
  if (a === null || b === null) return 0;
  const d = b - a;
  return d > 12 ? d - 24 : d < -12 ? d + 24 : d;
}
