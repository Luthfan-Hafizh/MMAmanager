// The real record books, as the world begins: the UFC's own (statleaders.ufc.com, the UFC
// Record Book, updated 22 November 2026, which counts from UFC 28) and Wikipedia's lists of
// consecutive title defences (UFC, and the PFL with the WSOF before it) and fastest knockouts.
// Fighters still in the world carry these numbers on; the rest (St-Pierre, Silva, Khabib)
// hold their places until someone passes them. world/legacy.ts merges them with the world.

export type RecordKey = "wins" | "fights" | "finishes" | "kos" | "subs" | "titleWins" | "reign" | "streak" | "bonuses" | "fastest";

export interface RealRecord {
  name: string;
  /** Country code, for the flag of a fighter no longer in the world. */
  c: string;
  v: number;
  /** For a fastest finish: the fight. */
  note?: string;
  /** A win streak still running when the book was printed: the world's wins carry it on. */
  live?: boolean;
}

export const RECORDS_SOURCE = "UFC Record Book, 22 November 2026";

export const UFC_RECORDS: Partial<Record<RecordKey, RealRecord[]>> = {
  wins: [
    { name: "Jim Miller", c: "US", v: 28 }, { name: "Charles Oliveira", c: "BR", v: 25 }, { name: "Neil Magny", c: "US", v: 25 },
    { name: "Max Holloway", c: "US", v: 24 }, { name: "Andrei Arlovski", c: "BY", v: 23 }, { name: "Donald Cerrone", c: "US", v: 23 },
    { name: "Demian Maia", c: "BR", v: 22 }, { name: "Jon Jones", c: "US", v: 22 }, { name: "Dustin Poirier", c: "US", v: 22 },
    { name: "Rafael Dos Anjos", c: "BR", v: 21 },
  ],
  fights: [
    { name: "Jim Miller", c: "US", v: 48 }, { name: "Andrei Arlovski", c: "BY", v: 42 }, { name: "Donald Cerrone", c: "US", v: 38 },
    { name: "Neil Magny", c: "US", v: 38 }, { name: "Clay Guida", c: "US", v: 37 }, { name: "Rafael Dos Anjos", c: "BR", v: 37 },
    { name: "Charles Oliveira", c: "BR", v: 37 }, { name: "Jeremy Stephens", c: "US", v: 36 }, { name: "Demian Maia", c: "BR", v: 33 },
    { name: "Edson Barboza", c: "BR", v: 33 }, { name: "Max Holloway", c: "US", v: 33 },
  ],
  finishes: [
    { name: "Charles Oliveira", c: "BR", v: 21 }, { name: "Jim Miller", c: "US", v: 20 }, { name: "Donald Cerrone", c: "US", v: 16 },
    { name: "Derrick Lewis", c: "US", v: 16 }, { name: "Matt Brown", c: "US", v: 15 }, { name: "Dustin Poirier", c: "US", v: 15 },
    { name: "Vicente Luque", c: "BR", v: 15 }, { name: "Anderson Silva", c: "BR", v: 14 }, { name: "Max Holloway", c: "US", v: 14 },
    { name: "Frank Mir", c: "US", v: 13 }, { name: "Joe Lauzon", c: "US", v: 13 }, { name: "Glover Teixeira", c: "BR", v: 13 },
  ],
  kos: [
    { name: "Derrick Lewis", c: "US", v: 16 }, { name: "Matt Brown", c: "US", v: 13 }, { name: "Max Holloway", c: "US", v: 12 },
    { name: "Anderson Silva", c: "BR", v: 11 }, { name: "Anthony Johnson", c: "US", v: 11 }, { name: "Drew Dober", c: "US", v: 11 },
    { name: "Dustin Poirier", c: "US", v: 11 }, { name: "Thiago Santos", c: "BR", v: 11 }, { name: "Michael Bisping", c: "GB", v: 10 },
    { name: "Cain Velasquez", c: "US", v: 10 }, { name: "Junior Dos Santos", c: "BR", v: 10 }, { name: "Donald Cerrone", c: "US", v: 10 },
    { name: "Francis Ngannou", c: "CM", v: 10 },
  ],
  subs: [
    { name: "Charles Oliveira", c: "BR", v: 17 }, { name: "Jim Miller", c: "US", v: 14 }, { name: "Demian Maia", c: "BR", v: 11 },
    { name: "Gerald Meerschaert", c: "US", v: 11 }, { name: "Nate Diaz", c: "US", v: 10 }, { name: "Michael Chiesa", c: "US", v: 9 },
    { name: "Frank Mir", c: "US", v: 8 }, { name: "Gunnar Nelson", c: "IS", v: 8 }, { name: "Islam Makhachev", c: "RU", v: 8 },
    { name: "Brendan Allen", c: "US", v: 8 },
  ],
  titleWins: [
    { name: "Jon Jones", c: "US", v: 16 }, { name: "Georges St-Pierre", c: "CA", v: 13 }, { name: "Demetrious Johnson", c: "US", v: 12 },
    { name: "Anderson Silva", c: "BR", v: 11 }, { name: "Amanda Nunes", c: "BR", v: 11 }, { name: "Valentina Shevchenko", c: "KG", v: 11 },
    { name: "Matt Hughes", c: "US", v: 9 }, { name: "Alexander Volkanovski", c: "AU", v: 9 }, { name: "Randy Couture", c: "US", v: 8 },
    { name: "Jose Aldo", c: "BR", v: 8 }, { name: "Israel Adesanya", c: "NZ", v: 8 },
  ],
  // Consecutive defences in one reign (Wikipedia, List of UFC champions).
  reign: [
    { name: "Demetrious Johnson", c: "US", v: 11 }, { name: "Anderson Silva", c: "BR", v: 10 }, { name: "Georges St-Pierre", c: "CA", v: 9 },
    { name: "Jon Jones", c: "US", v: 8 }, { name: "Jose Aldo", c: "BR", v: 7 }, { name: "Valentina Shevchenko", c: "KG", v: 7 },
    { name: "Ronda Rousey", c: "US", v: 6 }, { name: "Tito Ortiz", c: "US", v: 5 }, { name: "Matt Hughes", c: "US", v: 5 },
    { name: "Joanna Jedrzejczyk", c: "PL", v: 5 }, { name: "Amanda Nunes", c: "BR", v: 5 }, { name: "Kamaru Usman", c: "NG", v: 5 },
    { name: "Israel Adesanya", c: "NZ", v: 5 }, { name: "Alexander Volkanovski", c: "AU", v: 5 },
  ],
  streak: [
    { name: "Islam Makhachev", c: "RU", v: 17, live: true }, { name: "Anderson Silva", c: "BR", v: 16 }, { name: "Kamaru Usman", c: "NG", v: 15 },
    { name: "Merab Dvalishvili", c: "GE", v: 14 }, { name: "Georges St-Pierre", c: "CA", v: 13 }, { name: "Jon Jones", c: "US", v: 13 },
    { name: "Demetrious Johnson", c: "US", v: 13 }, { name: "Khabib Nurmagomedov", c: "RU", v: 13 }, { name: "Max Holloway", c: "US", v: 13 },
    { name: "Amanda Nunes", c: "BR", v: 12 }, { name: "Tony Ferguson", c: "US", v: 12 }, { name: "Alexander Volkanovski", c: "AU", v: 12 },
  ],
  // Performance and Fight of the Night bonuses together.
  bonuses: [
    { name: "Charles Oliveira", c: "BR", v: 21 }, { name: "Donald Cerrone", c: "US", v: 18 }, { name: "Justin Gaethje", c: "US", v: 17 },
    { name: "Jim Miller", c: "US", v: 16 }, { name: "Nate Diaz", c: "US", v: 16 }, { name: "Joe Lauzon", c: "US", v: 15 },
    { name: "Dustin Poirier", c: "US", v: 15 }, { name: "Anderson Silva", c: "BR", v: 14 }, { name: "Edson Barboza", c: "BR", v: 13 },
    { name: "Max Holloway", c: "US", v: 13 },
  ],
  // Seconds (Wikipedia, fastest finishes).
  fastest: [
    { name: "Jorge Masvidal", c: "US", v: 5, note: "KO v Askren, UFC 239" },
    { name: "Todd Duffee", c: "US", v: 7, note: "KO v Hague, UFC 102" },
    { name: "Chan Sung Jung", c: "KR", v: 7, note: "KO v Hominick, UFC 140" },
    { name: "Terrance McKinney", c: "US", v: 7, note: "KO v Frevola, UFC 263" },
  ],
};

/** The PFL with the WSOF before it: consecutive title defences (Wikipedia, List of PFL champions). */
export const PFL_RECORDS: Partial<Record<RecordKey, RealRecord[]>> = {
  reign: [
    { name: "Justin Gaethje", c: "US", v: 5 }, { name: "Marlon Moraes", c: "BR", v: 5 }, { name: "Blagoy Ivanov", c: "BG", v: 4 },
    { name: "David Branch", c: "US", v: 3 }, { name: "Jessica Aguilar", c: "MX", v: 2 }, { name: "Rousimar Palhares", c: "BR", v: 2 },
    { name: "Usman Nurmagomedov", c: "RU", v: 2 },
  ],
};
