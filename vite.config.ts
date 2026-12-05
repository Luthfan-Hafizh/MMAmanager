import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { splitHistory } from "./scripts/split-history.mjs";
import { buildDefine } from "./scripts/buildinfo.mjs";
import { serviceWorker } from "./scripts/pwa.mjs";

/** The real fight histories in small files, made fresh on every dev start and build. */
const historyShards = (): Plugin => ({ name: "history-shards", buildStart() { splitHistory("."); } });

export default defineConfig({
  plugins: [react(), historyShards(), serviceWorker()],
  define: buildDefine("."),
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
});
