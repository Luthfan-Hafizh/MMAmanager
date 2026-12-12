// The sound settings, laid out as a game's audio menu: sound on or off and a master volume on
// top, then a volume for each kind of sound in three groups (the music, fight night, the menus
// and messages), each with a sample and a reset. The speaker in the title screen and the top bar
// opens the same mixer, smaller, so every volume is one click away anywhere in the game.

import { useEffect, useRef, useState } from "react";
import { applause, bell, chime, hit, referee, roar, setSound, slam, sting, uiSound, unlockAudio, useSound, SOUND_DEFAULTS, type SoundSettings } from "../state/sound";

type Vol = "master" | "music" | "crowd" | "fx" | "voice" | "alerts" | "ui";

interface Row { k: Vol; label: string; what: string; sample?: () => void }

const GROUPS: { name: string; rows: Row[] }[] = [
  {
    name: "Music",
    rows: [{ k: "music", label: "Music", what: "The title screen, the walkout and the quiet music in a career" }],
  },
  {
    name: "Fight night",
    rows: [
      { k: "crowd", label: "Crowd and gym", what: "The arena on fight night, the gym on the Training page", sample: () => { roar(0.6); window.setTimeout(() => applause(2, 0.6), 900); } },
      { k: "fx", label: "Fight effects", what: "The bell, the shots landing, knockdowns and slams", sample: () => { bell(1); window.setTimeout(() => { hit("punch", "head", 0.6); hit("punch", "head", 0.85, { delay: 0.17 }); hit("kick", "leg", 0.8, { delay: 0.55 }); hit("kick", "body", 0.8, { delay: 0.95 }); }, 700); window.setTimeout(() => slam(0.7), 2000); } },
      { k: "voice", label: "Referee", what: "\"Let's get it on!\" and the calls between rounds", sample: () => referee("Let's get it on!") },
    ],
  },
  {
    name: "Menus and messages",
    rows: [
      { k: "alerts", label: "Results and inbox", what: "A win, a loss, a belt, offers, messages and milestones", sample: () => { chime("offer"); window.setTimeout(() => sting("win"), 700); } },
      { k: "ui", label: "Menus", what: "Every button, option, switch, slider and page", sample: () => { uiSound("click"); window.setTimeout(() => uiSound("select"), 220); window.setTimeout(() => uiSound("on"), 440); window.setTimeout(() => uiSound("page"), 700); } },
    ],
  },
];

const ALL_ROWS = GROUPS.flatMap((g) => g.rows);

function Slider({ s, k, label }: { s: SoundSettings; k: Vol; label: string }) {
  const v = Math.round(s[k] * 100);
  return (
    <input
      type="range"
      className="snd-range"
      min={0}
      max={100}
      step={5}
      value={v}
      disabled={!s.on}
      onChange={(e) => setSound({ [k]: Number(e.target.value) / 100 })}
      aria-label={`${label} volume`}
      aria-valuetext={`${v}%`}
      style={{ ["--v" as string]: `${v}%` }}
    />
  );
}

function play(r: Row) {
  unlockAudio();
  window.setTimeout(r.sample!, 30);
}

/** Sound on or off, as a switch. */
function OnSwitch({ s }: { s: SoundSettings }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={s.on}
      className={`snd-switch${s.on ? " on" : ""}`}
      data-snd="none"
      onClick={() => {
        unlockAudio();
        setSound({ on: !s.on });
        if (!s.on) window.setTimeout(() => uiSound("on"), 60);
      }}
    >
      <i aria-hidden="true" />
      {s.on ? "Sound on" : "Sound off"}
    </button>
  );
}

/** The master volume: the biggest slider, beside the switch. */
function Master({ s }: { s: SoundSettings }) {
  return (
    <div className="snd-master">
      <OnSwitch s={s} />
      <div className="snd-mk">
        <b>Master</b>
        <span>Everything</span>
      </div>
      <Slider s={s} k="master" label="Master" />
      <span className="snd-v num">{Math.round(s.master * 100)}</span>
    </div>
  );
}

export function SoundPanel() {
  const s = useSound();
  const changed = ALL_ROWS.some((r) => s[r.k] !== SOUND_DEFAULTS[r.k]) || s.master !== SOUND_DEFAULTS.master;
  return (
    <div className={`snd${s.on ? "" : " snd-off"}`}>
      <Master s={s} />
      {GROUPS.map((g) => (
        <section key={g.name} className="snd-group" aria-label={g.name}>
          <div className="snd-gh">{g.name}</div>
          {g.rows.map((r) => (
            <div key={r.k} className="snd-row">
              <div className="snd-k">
                <b>{r.label}</b>
                <span>{r.what}</span>
              </div>
              <Slider s={s} k={r.k} label={r.label} />
              <span className="snd-v num">{Math.round(s[r.k] * 100)}</span>
              {r.sample ? (
                <button className="btn sm snd-play" disabled={!s.on || s[r.k] <= 0} onClick={() => play(r)} title="Play a sample" aria-label={`Play a sample of ${r.label.toLowerCase()}`} data-snd="none">
                  <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="currentColor" /></svg>
                </button>
              ) : (
                <span className="snd-gap" />
              )}
            </div>
          ))}
        </section>
      ))}
      <div className="snd-opts">
        <label className="row small">
          <input type="checkbox" checked={s.gameMusic} disabled={!s.on} onChange={(e) => setSound({ gameMusic: e.target.checked })} />
          Quiet music while playing a career, not only on the title screen
        </label>
        <label className="row small">
          <input type="checkbox" checked={s.bgMute} onChange={(e) => setSound({ bgMute: e.target.checked })} />
          Silent when the game isn't the window in front
        </label>
      </div>
      <div className="snd-foot">
        <p className="tiny dim">Every sound is made by the game itself: nothing to download, and it works offline. The browser starts sound after the first click.</p>
        <button type="button" className="btn sm" disabled={!changed} onClick={() => setSound({ master: SOUND_DEFAULTS.master, ...Object.fromEntries(ALL_ROWS.map((r) => [r.k, SOUND_DEFAULTS[r.k]])) })}>
          Reset volumes
        </button>
      </div>
    </div>
  );
}

/** The mixer in a small panel: the master and every volume, no descriptions. */
function QuickMixer({ onSettings }: { onSettings?: () => void }) {
  const s = useSound();
  return (
    <div className={`snd snd-quick${s.on ? "" : " snd-off"}`}>
      <Master s={s} />
      {ALL_ROWS.map((r) => (
        <div key={r.k} className="snd-row">
          <div className="snd-k"><b>{r.label}</b></div>
          <Slider s={s} k={r.k} label={r.label} />
          <span className="snd-v num">{Math.round(s[r.k] * 100)}</span>
        </div>
      ))}
      {onSettings && (
        <button type="button" className="snd-more" onClick={onSettings}>
          All sound settings
        </button>
      )}
    </div>
  );
}

/** A speaker: opens the mixer. Right-click (or the M key in the mixer) mutes in one go. */
export function SoundToggle({ className = "", settingsHref }: { className?: string; settingsHref?: string }) {
  const s = useSound();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div className={`snd-pop-wrap ${className}`} ref={box}>
      <button
        type="button"
        className={`snd-toggle${s.on ? "" : " off"}${open ? " open" : ""}`}
        onClick={() => {
          unlockAudio();
          setOpen(!open);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          unlockAudio();
          setSound({ on: !s.on });
        }}
        title={`Sound${s.on ? "" : " (off)"}: volumes. Right-click to ${s.on ? "mute" : "unmute"}.`}
        aria-label="Sound and volume"
        aria-expanded={open}
        aria-haspopup="dialog"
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
      {open && (
        <div className="snd-pop" role="dialog" aria-label="Sound">
          <QuickMixer onSettings={settingsHref ? () => { setOpen(false); location.hash = settingsHref; } : undefined} />
        </div>
      )}
    </div>
  );
}
