// Splits public/data/history.json into HISTORY_SHARDS small files (public/data/history/NN.json),
// so opening a real fighter fetches about a thirty-second of the records instead of all of
// them. history.json stays the source the data scripts read and write; the shards are made
// from it on every dev start and build (vite.config.ts) and are not kept in git.
// The shard of a fighter: src/state/history.ts shardOf, the same hash.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

export const HISTORY_SHARDS = 32;

export function shardOf(id) {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h * 33) ^ id.charCodeAt(i)) >>> 0;
  return h % HISTORY_SHARDS;
}

export function splitHistory(root = ".") {
  const src = `${root}/public/data/history.json`;
  if (!existsSync(src)) return 0;
  const all = JSON.parse(readFileSync(src, "utf8"));
  const out = `${root}/public/data/history`;
  // The folder stays, and a file that would say the same isn't written again: on Windows a dev server
  // watching a folder that is deleted and made anew (by a build, or the page check) spins on it, two
  // processor cores of it, until it's restarted.
  mkdirSync(out, { recursive: true });
  const shards = Array.from({ length: HISTORY_SHARDS }, () => ({}));
  for (const [id, h] of Object.entries(all.f ?? {})) shards[shardOf(id)][id] = h;
  const names = shards.map((f, i) => {
    const name = `${String(i).padStart(2, "0")}.json`;
    const text = JSON.stringify({ v: all.v, snap: all.snap, source: all.source, f });
    if (!existsSync(`${out}/${name}`) || readFileSync(`${out}/${name}`, "utf8") !== text) writeFileSync(`${out}/${name}`, text);
    return name;
  });
  for (const x of readdirSync(out)) if (!names.includes(x)) rmSync(`${out}/${x}`, { recursive: true, force: true });
  return Object.keys(all.f ?? {}).length;
}

if (process.argv[1]?.endsWith("split-history.mjs")) {
  console.log(`${splitHistory()} fighters' histories in ${HISTORY_SHARDS} files -> public/data/history/`);
}
