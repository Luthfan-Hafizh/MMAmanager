// A fighter the source doesn't rate gets the ratings, tendencies, development and personality of
// its own early-career fighters most like them: by the official statistics where there are any,
// by how they win, their record, their age and their height. Used for the UFC's signings
// (scripts/build-ufc.mjs) and the regional fighters (scripts/build-regional.mjs).

/** `UFC` is the source's fighters; the answer rates one fighter in the source's shape. */
export function likeThemIn(UFC) {
  const RT = ["striking", "grappling", "wrestling", "submissions", "cardio", "durability"];
  const T_KEYS = Object.keys(UFC[0].tendencies);
  const P_KEYS = Object.keys(UFC[0].personality);
  const women = (d) => String(d).startsWith("womens");
  const fightsOf = (r) => (r ? r.w + r.l + r.d : 0);
  // Early in a UFC career, as a signing is: the source's fighters with six UFC fights or fewer.
  const early = UFC.filter((f) => fightsOf(f.majorRecord) <= 6 && f.ratings && f.tendencies);
  const FEATS = [
    (f) => f.stats?.slpm, (f) => f.stats?.sapm, (f) => f.stats?.acc, (f) => f.stats?.def, (f) => f.stats?.td, (f) => f.stats?.tdDef, (f) => f.stats?.sub, (f) => f.stats?.kd,
    (f) => (f.methods ? f.methods.koWins / Math.max(1, f.record.w) : null), (f) => (f.methods ? f.methods.subWins / Math.max(1, f.record.w) : null),
    (f) => f.record.w / Math.max(1, fightsOf(f.record)), (f) => fightsOf(f.record), (f) => f.age, (f) => f.heightIn,
  ];
  const spread = FEATS.map((g) => {
    const v = early.map(g).filter((x) => typeof x === "number" && Number.isFinite(x));
    const m = v.reduce((a, x) => a + x, 0) / Math.max(1, v.length);
    const sd = Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, v.length)) || 1;
    return { m, sd };
  });
  const hash = (s) => [...s].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
  const median = (v) => {
    const s = [...v].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  /** The simulated half of a source entry for a signing, from the most similar early-career fighters. */
  function likeThem(f) {
    const pool = early.filter((x) => women(x.divisionId) === women(f.divisionId));
    const near = pool
      .map((x) => {
        let d = 0;
        let n = 0;
        FEATS.forEach((g, k) => {
          const a = g(f);
          const b = g(x);
          if (typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b)) return;
          d += ((a - b) / spread[k].sd) ** 2;
          n++;
        });
        // The same division counts: the same weight, the same kind of field.
        return { x, d: n ? Math.sqrt(d / n) + (x.divisionId === f.divisionId ? 0 : 0.35) : 9 };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 10);
    const wsum = near.reduce((a, y) => a + 1 / (y.d + 0.5), 0);
    const avg = (g) => near.reduce((a, y) => a + g(y.x) / (y.d + 0.5), 0) / wsum;
    const r1 = (v) => Math.round(v * 100) / 100;
    const ratings = Object.fromEntries(RT.map((k) => [k, Math.round(avg((x) => x.ratings[k]))]));
    const tendencies = Object.fromEntries(T_KEYS.map((k) => [k, r1(avg((x) => x.tendencies[k]))]));
    const h = hash(f.id);
    const personality = Object.fromEntries(P_KEYS.map((k, i) => [k, Math.max(5, Math.min(95, Math.round(median(UFC.map((x) => x.personality[k])) + (((h >>> (i * 4)) & 15) - 7.5) * 2)))]));
    const ageGap = avg((x) => x.age) - f.age;
    const builds = new Map();
    for (const y of near.slice(0, 5)) builds.set(y.x.build, (builds.get(y.x.build) ?? 0) + 1);
    return {
      ratings,
      tendencies,
      personality,
      development: { peakAge: r1(avg((x) => x.development.peakAge)), growth: r1(avg((x) => x.development.growth)), decline: r1(avg((x) => x.development.decline)), coachability: r1(avg((x) => x.development.coachability ?? 1)) },
      potential: Math.round(Math.max(45, Math.min(95, avg((x) => x.potential ?? 70) + ageGap * 0.8))),
      popularity: Math.round(avg((x) => x.popularity ?? 20)),
      build: [...builds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "balanced",
      near: near.slice(0, 3).map((y) => y.x.id),
    };
  }
  return likeThem;
}
