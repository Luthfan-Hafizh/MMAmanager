// The sound settings: on or off, a master volume and one for each kind of sound, with a sample
// of each, and a speaker button for the title screen and the top bar.

import { applause, bell, chime, roar, setSound, strike, uiSound, unlockAudio, useSound, type SoundSettings } from "../state/sound";
import { Seg } from "./components";

type Vol = "master" | "crowd" | "fx" | "ui" | "music";

const ROWS: { k: Vol; label: string; what: string; sample?: () => void }[] = [
  { k: "master", label: "Master", what: "Everything" },
  { k: "crowd", label: "Crowd and gym", what: "The arena on fight night, the gym on the Training page", sample: () => { roar(0.6); window.setTimeout(() => applause(2, 0.6), 900); } },
  { k: "fx", label: "Effects", what: "The bell, the shots landing, results, the inbox and milestones", sample: () => { bell(1); window.setTimeout(() => { strike(0.7); strike(0.9, true, 0.25); }, 700); window.setTimeout(() => chime("offer"), 1500); } },
  { k: "ui", label: "Interface", what: "Clicks, pages and Continue: off unless turned up", sample: () => { uiSound("click"); window.setTimeout(() => uiSound("page"), 300); window.setTimeout(() => uiSound("continue"), 700); } },
  { k: "music", label: "Music", what: "The title screen and the walkout" },
];

function Slider({ s, k, on }: { s: SoundSettings; k: Vol; on: boolean }) {
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={5}
      value={Math.round(s[k] * 100)}
      disabled={!on}
      onChange={(e) => setSound({ [k]: Number(e.target.value) / 100 })}
      aria-label={`${k} volume`}
      style={{ flex: 1, minWidth: 0 }}
    />
  );
}

export function SoundPanel() {
  const s = useSound();
  return (
    <div className="stack" style={{ gap: 10 }}>
      <Seg value={s.on ? "on" : "off"} onChange={(v) => { unlockAudio(); setSound({ on: v === "on" }); }} options={[{ v: "on", label: "Sound on" }, { v: "off", label: "Sound off" }]} />
      {ROWS.map((r) => (
        <div key={r.k} className="snd-row">
          <div className="snd-k">
            <b>{r.label}</b>
            <span className="tiny dim">{r.what}</span>
          </div>
          <Slider s={s} k={r.k} on={s.on} />
          <span className="snd-v num">{Math.round(s[r.k] * 100)}</span>
          {r.sample ? (
            <button className="btn sm" disabled={!s.on || s[r.k] <= 0} onClick={() => { unlockAudio(); window.setTimeout(r.sample!, 30); }} title="Play a sample">Play</button>
          ) : (
            <span className="snd-gap" />
          )}
        </div>
      ))}
      <label className="row small">
        <input type="checkbox" checked={s.gameMusic} disabled={!s.on} onChange={(e) => setSound({ gameMusic: e.target.checked })} />
        Quiet music while playing a career, not only on the title screen
      </label>
      <label className="row small">
        <input type="checkbox" checked={s.bgMute} onChange={(e) => setSound({ bgMute: e.target.checked })} />
        Silent when the game isn't the window in front
      </label>
      <p className="tiny dim" style={{ margin: 0 }}>Every sound is made by the game itself: nothing to download, and it works offline. The browser starts sound after the first click.</p>
    </div>
  );
}

/** A speaker: sound on or off in one click. */
export function SoundToggle({ className = "" }: { className?: string }) {
  const s = useSound();
  return (
    <button
      type="button"
      className={`snd-toggle ${className}${s.on ? "" : " off"}`}
      onClick={() => { unlockAudio(); setSound({ on: !s.on }); }}
      title={s.on ? "Sound on: click to mute" : "Sound off: click to turn it on"}
      aria-label={s.on ? "Mute the sound" : "Turn the sound on"}
      aria-pressed={!s.on}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {s.on ? (
          <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        ) : (
          <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
