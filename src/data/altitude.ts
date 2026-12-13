// Cities high enough above the sea for a fighter's gas tank to notice, in metres. Mexico City
// is the famous one: Cain Velasquez lost his belt to Fabrício Werdum there at UFC 188 (2015),
// with the altitude in every preview. Denver is the mile-high city; Albuquerque, home of
// Jackson Wink, is why so many camps go there to train.

const HIGH: Record<string, number> = {
  "mexico city": 2240,
  toluca: 2660,
  puebla: 2135,
  guadalajara: 1566,
  denver: 1609,
  albuquerque: 1619,
  "salt lake city": 1288,
  bogotá: 2640,
  quito: 2850,
  "la paz": 3640,
  cusco: 3399,
  johannesburg: 1753,
  pretoria: 1339,
  nairobi: 1795,
  "addis ababa": 2355,
  kabul: 1791,
  ulaanbaatar: 1350,
};

/** Altitude starts to tell on the gas tank above about 1,200 m. */
export const HIGH_FROM = 1200;

/** "Mexico City, MX" and "mexico city" both read as "mexico city". */
export function townOf(s: string | undefined): string {
  return (s ?? "").split(",")[0].trim().toLowerCase();
}

/** How high a city is, in metres, if it's high enough to matter (0 otherwise). */
export function altitudeOf(city: string | undefined): number {
  const m = HIGH[townOf(city)] ?? 0;
  return m >= HIGH_FROM ? m : 0;
}

/** "2,240 metres". */
export function metres(m: number): string {
  return `${m.toLocaleString("en-US")} metres`;
}
