import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { splitHistory } from "./scripts/split-history.mjs";
import { buildDefine } from "./scripts/buildinfo.mjs";
import { serviceWorker } from "./scripts/pwa.mjs";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The project's own folder: the files below are read from here, wherever the server is started from. */
const here = dirname(fileURLToPath(import.meta.url));

/** The website's security headers (vercel.json), served by the preview too, so the built game is tested under them. */
const siteHeaders = (): Record<string, string> => {
  const v = JSON.parse(readFileSync(join(here, "vercel.json"), "utf8")) as { headers?: { headers: { key: string; value: string }[] }[] };
  // Without HTTPS on localhost: the HTTPS-only rules stay on the real site.
  return Object.fromEntries((v.headers ?? []).flatMap((h) => h.headers).filter((x) => x.key !== "Strict-Transport-Security").map((x) => [x.key, x.value.replace("; upgrade-insecure-requests", "")]));
};

/** The real fight histories in small files, made fresh on every dev start and build. */
const historyShards = (): Plugin => ({ name: "history-shards", buildStart() { splitHistory(here); } });

export default defineConfig({
  plugins: [react(), historyShards(), serviceWorker()],
  define: buildDefine(here),
  build: { target: "es2022", chunkSizeWarningLimit: 1400 },
  preview: { headers: siteHeaders() },
});
