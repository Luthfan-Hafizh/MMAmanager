/** Written at build time from the data files (scripts/buildinfo.mjs). */
declare const __BUILD__: {
  version: string;
  date: string;
  roster: number;
  rosterDate: string;
  /** [promotion, division, champion's name] */
  champs: [string, string, string][];
  /** The real cards ahead: [promotion, name, date, city, headliner A, headliner B] */
  ahead: [string, string, string, string, string, string][];
};
