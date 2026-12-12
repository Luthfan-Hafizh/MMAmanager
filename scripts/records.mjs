// A real fighter's record, how its wins and losses came, the streaks and the record on this
// stage, settled from the best source there is. The source snapshot takes the record from
// UFC.com, which counts only the Contender Series for many signings and is a fight behind (or
// out) for some others, and it makes the streaks and the UFC record up. In order:
//   1. the fighter's own article (public/data/history.json), when its table has every fight the
//      record counts, or when the roster page (data-src/update-*.json, `records`) agrees with it;
//   2. the roster page, when it has more fights than the source;
//   3. the source.
// Where the fights are only known in part (a table that is behind, or the fights at the UFC, the
// PFL and Bellator alone), the streak is the one those fights show, and the best streak the
// longest they show or the record makes certain.

const ON_STAGE = {
  // The Contender Series and Road to UFC aren't on a UFC record.
  ufc: (event) => /^UFC\b/.test(event) || /^The Ultimate Fighter\b.*\bFinale\b/i.test(event),
};
const how = (method) => (/^(technical )?submis/i.test(method) ? "sub" : /^t?ko\b/i.test(method) ? "ko" : "dec");
const size = (r) => r.w + r.l + (r.d ?? 0);
const same = (a, b) => a.w === b.w && a.l === b.l && (a.d ?? 0) === (b.d ?? 0);
const listOf = (a) => (a ? { w: a[0], l: a[1], d: a[2] ?? 0 } : null);

/** What a list of fights adds up to (history.json's rows, the latest first; a no contest counts for nothing). */
export function tally(rows, promo) {
  const record = { w: 0, l: 0, d: 0 };
  const stage = { w: 0, l: 0, d: 0 };
  const methods = { koWins: 0, subWins: 0, decWins: 0, koLosses: 0, subLosses: 0, decLosses: 0 };
  const key = { W: "w", L: "l", D: "d" };
  const fights = rows.filter((r) => key[r[0]]);
  let run = 0;
  let best = 0;
  for (const r of [...fights].reverse()) {
    const k = key[r[0]];
    record[k]++;
    if (ON_STAGE[promo]?.(String(r[3] ?? ""))) stage[k]++;
    if (k !== "d") methods[`${how(String(r[2] ?? ""))}${k === "w" ? "Wins" : "Losses"}`]++;
    run = k === "w" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const first = fights[0]?.[0];
  const until = fights.findIndex((r) => r[0] !== first);
  const streak = first === "D" || !first ? 0 : until < 0 ? fights.length : until;
  return { record, stage, methods, winStreak: first === "W" ? streak : 0, lossStreak: first === "L" ? streak : 0, bestStreak: best };
}

/** The source's split of the wins (or losses) made to add up to the record: what's missing or over is decisions first. */
function fit([ko, sub, dec], total) {
  const out = [ko, sub, dec + total - ko - sub - dec];
  for (const i of [1, 0]) if (out[2] < 0) {
    const take = Math.min(out[i], -out[2]);
    out[i] -= take;
    out[2] += take;
  }
  return out;
}

/** The settled figures for one fighter: `from` says which source the record is ("article", "list" or "source"). */
export function settle(f, promo, hist, listed) {
  const rows = hist?.h ?? [];
  const t = tally(rows, promo);
  const list = listOf(listed?.mma);
  const whole = !!hist && !hist.ev && rows.length > 0;
  const article = whole && (size(t.record) >= size(f.record) || (!!list && same(list, t.record)));
  const from = article ? "article" : list && size(list) > size(f.record) ? "list" : "source";
  const record = from === "article" ? t.record : from === "list" ? list : { w: f.record.w, l: f.record.l, d: f.record.d ?? 0 };
  const m = { koWins: 0, subWins: 0, decWins: 0, koLosses: 0, subLosses: 0, decLosses: 0, ...(f.methods ?? {}) };
  const won = fit([m.koWins, m.subWins, m.decWins], record.w);
  const lost = fit([m.koLosses, m.subLosses, m.decLosses], record.l);
  const methods = article ? t.methods : { koWins: won[0], subWins: won[1], decWins: won[2], koLosses: lost[0], subLosses: lost[1], decLosses: lost[2] };
  // So many wins between so few losses make a run at least this long.
  const certain = Math.ceil(record.w / (record.l + record.d + 1));
  const seen = rows.length > 0;
  // The UFC's record: the roster page's, or the fights we know there if they are more (a card since).
  const known = listOf(listed?.ufc);
  const source = promo === "ufc" ? f.majorRecord : f.leagueRecord;
  const stage = promo !== "ufc" ? source : seen && (!known || size(t.stage) > size(known)) ? t.stage : known ?? source;
  return {
    from,
    record,
    methods,
    winStreak: seen ? t.winStreak : f.winStreak ?? 0,
    lossStreak: seen ? t.lossStreak : f.lossStreak ?? 0,
    bestStreak: article ? t.bestStreak : Math.max(certain, seen ? t.bestStreak : 0),
    stage,
  };
}
