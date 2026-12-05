// The game's version and its updates, as a game shows them: which version runs, whether a newer
// one is out, a button to look now, and a restart once it's downloaded. Updates still come by
// themselves (state/app.ts); this is to see it, and not to wait for it.

import { checkForUpdates, restartToUpdate, useUpdate, type Stamp, type UpdateState } from "../state/app";
import { desktop } from "../state/desktop";
import { Icons } from "./icons";

const B = __BUILD__;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
};

/** What the update line says, and how it looks. */
function status(u: UpdateState): { text: string; tone: "good" | "warn" | "dim" | "busy" } {
  switch (u.phase) {
    case "checking":
      return { text: "Checking for updates…", tone: "busy" };
    case "downloading":
      return { text: "Downloading the update…", tone: "busy" };
    case "ready":
      return { text: "Update ready: restart to play it", tone: "warn" };
    case "current":
      return { text: "Up to date", tone: "good" };
    case "offline":
      return { text: "Offline: can't check now", tone: "dim" };
    case "none":
      return import.meta.env.PROD ? { text: "Up to date", tone: "good" } : { text: "Development build: always the newest", tone: "dim" };
    default:
      return { text: "Updates install themselves", tone: "dim" };
  }
}

const label = (s: Stamp | undefined) => (s ? `${s.app.replace(/\.0$/, "")} · build ${s.v.slice(0, 6)}` : B.version.replace(/\.0$/, ""));

/** The title screen's version line: the number, and the state of updates; a click checks, or restarts. */
export function VersionLine() {
  const u = useUpdate();
  const s = status(u);
  const busy = s.tone === "busy";
  return (
    <button
      type="button"
      className={`ts-ver ts-upd ${s.tone}`}
      disabled={busy}
      onClick={() => void (u.phase === "ready" ? restartToUpdate() : checkForUpdates())}
      title={u.phase === "ready" ? "Restart now on the new version" : `Check for updates${u.running ? `\nBuilt ${when(u.running.built)}` : ""}`}
    >
      <span>v{label(u.running)}</span>
      <span className="ts-upd-s">
        {busy ? <i className="upd-spin" /> : u.phase === "ready" ? Icons.down() : u.phase === "current" || u.phase === "none" ? Icons.check() : null}
        {u.phase === "ready" ? "Restart to update" : s.text}
      </span>
    </button>
  );
}

/** Settings: the version, the PC game's window, and the buttons. */
export function UpdatePanel() {
  const u = useUpdate();
  const s = status(u);
  const d = desktop();
  const busy = s.tone === "busy";
  return (
    <div className="upd">
      <div className="upd-rows">
        <div><span className="k">Game</span><b>{label(u.running)}</b>{u.running && <span className="dim small">built {when(u.running.built)}</span>}</div>
        {u.latest && u.running && u.latest.v !== u.running.v && <div><span className="k">Newest</span><b>{label(u.latest)}</b><span className="dim small">out {when(u.latest.built)}</span></div>}
        {d && <div><span className="k">PC game window</span><b>{d.version}</b><span className="dim small">the game inside it updates itself</span></div>}
      </div>
      <p className={`upd-s ${s.tone}`}>
        {busy ? <i className="upd-spin" /> : u.phase === "current" || u.phase === "none" ? Icons.check() : null}
        {s.text}
        {u.checked && !busy && <span className="dim"> · checked {ago(u.checked)}</span>}
      </p>
      <div className="row">
        {u.phase === "ready" ? (
          <button className="btn primary" onClick={() => void restartToUpdate()}>Save and restart to update</button>
        ) : (
          <button className="btn" disabled={busy} onClick={() => void checkForUpdates()}>Check for updates</button>
        )}
      </div>
      <p className="small dim">Updates download by themselves while you play and start the next time the game opens, or now with a restart. Your careers are kept.</p>
    </div>
  );
}
