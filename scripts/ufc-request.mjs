// Pages from UFC.com for the data builders, the way the site asks to be read: robots.txt
// sets a crawl delay of 15 seconds and keeps crawlers out of the filtered athlete listing
// (/athletes/all?...), so only the rankings page and single athlete pages are fetched, one
// every 15 seconds (counted across runs), and every answer is kept on disk: a run that
// stops picks up where it was, and a page is only fetched again when asked to be.
//   import { ufcPage } from "./ufc-request.mjs";  const html = await ufcPage("https://www.ufc.com/rankings");
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const CACHE = "node_modules/.cache/ufc";
const DELAY = 15000;
const UA = "game-data-builder/1.0 (hobby use)";
mkdirSync(CACHE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileOf = (url) => `${CACHE}/${createHash("sha1").update(url).digest("hex")}.html`;
const LAST = `${CACHE}/last-request.txt`;

/** Only these paths: robots.txt allows them. */
function allowed(url) {
  const u = new URL(url);
  return u.hostname === "www.ufc.com" && (u.pathname === "/rankings" || /^\/athlete\/[a-z0-9-]+$/.test(u.pathname)) && !u.search;
}

/** Whether a page is already on disk. */
export function haveUfcPage(url) {
  return existsSync(fileOf(url));
}

/**
 * A UFC.com page's HTML (from the disk when it's there, unless `fresh`). A missing
 * athlete page answers null. Throws after repeated failures.
 */
export async function ufcPage(url, { fresh = false } = {}) {
  if (!allowed(url)) throw new Error(`not a page the builders read: ${url}`);
  const file = fileOf(url);
  if (!fresh && existsSync(file)) {
    const t = readFileSync(file, "utf8");
    return t === "\u0000missing" ? null : t;
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    const last = existsSync(LAST) ? Number(readFileSync(LAST, "utf8")) || 0 : 0;
    const wait = last + DELAY - Date.now();
    if (wait > 0) await sleep(wait);
    writeFileSync(LAST, String(Date.now()));
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow" });
      if (r.status === 404) {
        writeFileSync(file, "\u0000missing");
        return null;
      }
      if (r.status === 429 || r.status >= 500) {
        const after = Number(r.headers.get("retry-after")) || 60 * (attempt + 1);
        process.stdout.write(`\n  HTTP ${r.status} for ${url}: waiting ${after}s\n`);
        await sleep(after * 1000);
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const html = await r.text();
      writeFileSync(file, html);
      return html;
    } catch (e) {
      if (attempt === 5) throw e;
      await sleep(30000 * (attempt + 1));
    }
  }
  throw new Error(`UFC.com did not answer: ${url}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  if (url) {
    const html = await ufcPage(url);
    console.log(html ? `${html.length} characters` : "missing");
  }
}
