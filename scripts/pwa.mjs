// The installed app: after a build, writes dist/sw.js, the service worker that keeps every file
// of this build on the computer, so the game opens in its own window with no connection. Its
// version is a hash of the files: any change to the game makes a new worker, and the app updates.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

// The whole history file is only a fallback for when the shards are missing: not kept.
// version.json is always asked of the server: it's how the game knows a newer one is out.
const SKIP = new Set(["sw.js", "version.json", "data/history.json"]);

function files(dir, root = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p, root));
    else out.push(relative(root, p).split("\\").join("/"));
  }
  return out;
}

export function writeServiceWorker(dist = "dist", base = "/") {
  const list = files(dist).filter((f) => !SKIP.has(f)).sort();
  const h = createHash("sha256");
  for (const f of list) h.update(f).update(readFileSync(join(dist, f)));
  const version = h.digest("hex").slice(0, 12);
  const urls = list.map((f) => base + (f === "index.html" ? "" : f));
  const app = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  const built = new Date().toISOString();
  // The build's stamp: the running game asks its worker for it, and the server's copy says what's newest.
  writeFileSync(join(dist, "version.json"), JSON.stringify({ v: version, app, built }));
  const src = readFileSync(new URL("./sw-template.js", import.meta.url), "utf8")
    .replace("__VERSION__", version)
    .replace("__APP__", app)
    .replace("__BUILT__", built)
    .replace("__BASE__", JSON.stringify(base))
    .replace("__FILES__", JSON.stringify(urls));
  writeFileSync(join(dist, "sw.js"), src);
  return { version, count: urls.length };
}

/** The Vite plugin: the worker is written once the build is out. */
export const serviceWorker = () => {
  let dist = "dist";
  let base = "/";
  return {
    name: "service-worker",
    apply: "build",
    configResolved(c) {
      dist = join(c.root, c.build.outDir);
      base = c.base;
    },
    closeBundle() {
      const { version, count } = writeServiceWorker(dist, base);
      console.log(`service worker ${version}: ${count} files kept for offline play`);
    },
  };
};
