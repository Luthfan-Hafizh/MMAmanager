// Settings, in four tabs (/settings?tab=look): how this career plays, how the game looks and sounds,
// the saves, and the game itself. The stage answers for the open one; saving and leaving stand beside
// it on all four.

import { useEffect, useState, type ReactNode } from "react";
import { DIFFICULTY_DESC, DIFFICULTY_NAMES, difficultyOf, type Difficulty } from "../../career/difficulty";
import { TWIST_RATES } from "../../career/twists";
import { fmtDate, fmtLong } from "../../core/time";
import { plural } from "../../core/util";
import { desktop } from "../../state/desktop";
import { exportWorld, listBackups, listCopies, listSaves, MAX_COPIES } from "../../state/persist";
import { canFull, setStartFull, startFull, toggleFull, useFull } from "../../state/screen";
import { useSound } from "../../state/sound";
import { changed, openEditor, save, setWorld, toast, useWorld } from "../../state/store";
import { colours, setColours, setTheme, theme, type Colours, type Theme } from "../../state/theme";
import { EXPORTS } from "../../world/export";
import { Fig } from "../art";
import { OptRow, Panel, radioKeys, Seg, Tabs } from "../components";
import { openControls, padConnected } from "../controls";
import { downloadText } from "../download";
import { FaultsPanel } from "../fault";
import { go, useRoute } from "../router";
import { setTalkPace, talkPace, type Pace } from "../scene";
import { DifficultyTable } from "../settings/difficulty";
import { SavesPanel } from "../Saves";
import { SoundPanel } from "../Sound";
import { NextUp, Stage, type StageText } from "../stage";
import { UpdatePanel } from "../Update";

type SetTab = "play" | "look" | "saves" | "game";
const TABS: { id: SetTab; label: string }[] = [
  { id: "play", label: "How it plays" },
  { id: "look", label: "Look and sound" },
  { id: "saves", label: "Saves" },
  { id: "game", label: "The game" },
];

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${plural(Math.round(s / 86400), "day")} ago`;
};

/** One of two or three looks, each drawn as it is. */
function Looks<T extends string>({ name, value, list, onPick }: { name: string; value: T; list: { v: T; label: string; look: ReactNode; className?: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="lk" role="radiogroup" aria-label={name} onKeyDown={(e) => radioKeys(e, list.map((x) => x.v), onPick)}>
      {list.map((x) => (
        <button key={x.v} type="button" role="radio" aria-checked={value === x.v} tabIndex={value === x.v ? 0 : -1} className={`${value === x.v ? "on" : ""}`} onClick={() => onPick(x.v)}>
          <span className={`lk-p ${x.className ?? ""}`} aria-hidden="true">{x.look}</span>
          <b>{x.label}</b>
        </button>
      ))}
    </div>
  );
}

const PAGE = <><i /><u>Aa</u><s /><s /><em /></>;
const PAIR = <><span>+4.2</span><span>−1.8</span></>;

export function Settings() {
  const w = useWorld();
  const asked = useRoute().query.get("tab");
  const tab = TABS.find((x) => x.id === asked)?.id ?? "play";
  const [shade, setShade] = useState<Theme>(theme);
  const [tint, setTint] = useState<Colours>(colours);
  const [pace, setPace] = useState<Pace>(talkPace);
  const [opening, setOpening] = useState(startFull);
  const full = useFull();
  const sound = useSound();
  const media = !!w.career.teamMedia;
  const twists = w.career.twists ?? "normal";
  const diff = difficultyOf(w);
  // The save on disk: when it was written, and what's kept beside it.
  const [kept, setKept] = useState<{ at: number; copies: number; backups: number } | null>(null);
  const [saves, again] = useState(0);
  useEffect(() => {
    let on = true;
    void Promise.all([listSaves(), listCopies(w.id), listBackups(w.id)]).then(([all, c, b]) => {
      if (on) setKept({ at: all.find((m) => m.id === w.id)?.savedAt ?? 0, copies: c.length, backups: b.length });
    });
    return () => {
      on = false;
    };
  }, [w.id, saves, tab]);
  const saveNow = () => void save().then((ok) => {
    if (ok) toast("Saved.", "good");
    again((x) => x + 1);
  });
  const leave = () => void save().then(() => {
    setWorld(null);
    go("/");
  });

  const stage: StageText =
    tab === "play"
      ? {
          first: "This career plays on",
          title: DIFFICULTY_NAMES[diff],
          say: DIFFICULTY_DESC[diff],
          figs: <><Fig n={media ? "The team" : "You"} k={media ? "Takes the questions" : "Take the questions"} /><Fig n={TWIST_RATES.find((x) => x.v === twists)!.label} k="The unexpected" /></>,
        }
      : tab === "look"
        ? {
            first: "The game looks like",
            title: shade === "dark" ? "Night" : "Day",
            say: shade === "dark" ? "Dark all over, and easier on the eyes in a dark room." : "Light paper under a dark stage, like the sport's own pages.",
            figs: <><Fig n={sound.on ? `${Math.round(sound.master * 100)}%` : "Off"} k="Sound" /><Fig n={full ? "Full screen" : "A window"} k="Shown in" />{padConnected() && <Fig n="Connected" k="A controller" />}</>,
          }
        : tab === "saves"
          ? {
              first: "Your career is safe",
              title: kept?.at ? `Saved ${ago(kept.at)}` : "Saved",
              say: `It saves itself ${desktop() ? "on this computer" : "in this browser"} after every Continue. A copy keeps it as it is today, to come back to.`,
              figs: kept && <><Fig n={String(kept.copies)} k={`Of ${MAX_COPIES} copies`} /><Fig n={String(kept.backups)} k={kept.backups === 1 ? "Monthly backup" : "Monthly backups"} /></>,
            }
          : {
              first: "MMA Manager",
              title: `Version ${__BUILD__.version.replace(/\.0$/, "")}`,
              say: "Updates download by themselves while you play and start the next time the game opens.",
              figs: <><Fig n={w.faults?.length ? String(w.faults.length) : "None"} k={w.faults?.length === 1 ? "Problem noted" : "Problems noted"} tone={w.faults?.length ? "bad" : undefined} /><Fig n={w.edits?.length ? String(w.edits.length) : "None"} k={w.edits?.length === 1 ? "Change made in the editor" : "Changes made in the editor"} /></>,
            };

  return (
    <>
      <Stage
        eyebrow="Settings"
        {...stage}
        tabs={<Tabs tabs={TABS} value={tab} onChange={(t) => go(`/settings?tab=${t}`, { keepScroll: true })} />}
        right={
          <NextUp k={fmtDate(w.day)} title={w.career.agency?.name ?? w.career.name} acts={<><button className="btn primary" onClick={leave}>Save and quit</button><button className="btn" onClick={saveNow}>Save now</button></>}>
            <p>{kept?.at ? `Last saved ${ago(kept.at)}.` : "Saved after every Continue."} Quitting saves it first.{desktop() && <> <button className="textlink" onClick={() => void save().then(() => desktop()?.quit())}>Quit to desktop</button></>}</p>
          </NextUp>
        }
      />
      <div className="wrap page-body">
        {tab === "play" && (
          <div className="stack">
            <Panel title="Difficulty" hint="Change it at any time: it counts from the next fight camp. The starting money and talent stay as they were">
              <div className="df-pick"><Seg value={diff} onChange={(v: Difficulty) => { w.career.difficulty = v; changed(); toast(`Difficulty: ${DIFFICULTY_NAMES[v]}.`, "good"); }} options={(Object.keys(DIFFICULTY_NAMES) as Difficulty[]).map((v) => ({ v, label: DIFFICULTY_NAMES[v] }))} /></div>
              <DifficultyTable now={diff} />
            </Panel>
            <Panel title="How this career plays">
              <div className="opt-list">
                <OptRow label="Media days and face-offs" help={media ? "The team takes the questions and the stare-downs, Continue never stops for them, and a message says how it went." : "Media day and the face-off each stop Continue with a decision: what to say, how to face the opponent."}>
                  <Seg value={media ? "team" : "me"} onChange={(v) => { w.career.teamMedia = v === "team"; changed(); toast(v === "team" ? "The team answers media days and face-offs now." : "Media days and face-offs wait for you again.", "good"); }} options={[{ v: "me", label: "I answer" }, { v: "team", label: "The team answers" }]} />
                </OptRow>
                <OptRow label="The unexpected" help={<>{TWIST_RATES.find((x) => x.v === twists)!.what} Fire alarms, storms and call-outs in fight week, and the years between: every one is a decision.</>}>
                  <Seg value={twists} onChange={(v: "calm" | "normal" | "chaos") => { w.career.twists = v === "normal" ? undefined : v; changed(); toast(`The unexpected: ${TWIST_RATES.find((x) => x.v === v)!.label}.`, "good"); }} options={TWIST_RATES.map((x) => ({ v: x.v, label: x.label }))} />
                </OptRow>
                <OptRow label="Conversations" help={pace === "said" ? "People speak a line at a time, as they would. A click or Space brings the next one at once." : "Everything somebody says is there at once, and you answer."}>
                  <Seg value={pace} onChange={(v) => { setPace(v); setTalkPace(v); }} options={[{ v: "said", label: "Line by line" }, { v: "atonce", label: "All at once" }]} />
                </OptRow>
              </div>
            </Panel>
          </div>
        )}
        {tab === "look" && (
          <div className="grid">
            <div className="c6 stack">
              <Panel title="Day or night">
                <Looks name="Day or night" value={shade} onPick={(t) => { setShade(t); setTheme(t); }} list={[{ v: "light", label: "Day", look: PAGE, className: "day" }, { v: "dark", label: "Night", look: PAGE, className: "night" }]} />
              </Panel>
              <Panel title="Colours" hint="What good and bad look like">
                <Looks name="Colours" value={tint} onPick={(c) => { setTint(c); setColours(c); }} list={[{ v: "usual", label: "Green and red", look: PAIR, className: `pair ${shade}` }, { v: "cb", label: "Blue and orange, for colour-blind eyes", look: PAIR, className: `pair cb ${shade}` }]} />
              </Panel>
              <Panel title="Display and controls">
                <div className="opt-list">
                  {canFull() && (
                    <>
                      <OptRow label="The game opens" help={desktop() ? "The whole monitor, or a window you can size and move." : "The whole monitor, like a game on Steam. While it's on, hold Esc to leave it."}>
                        <Seg value={opening ? "full" : "window"} onChange={(v) => { setOpening(v === "full"); setStartFull(v === "full"); }} options={[{ v: "full", label: "In full screen" }, { v: "window", label: "In a window" }]} />
                      </OptRow>
                      <OptRow label="Full screen" help={desktop() ? "Alt+Enter or F11 switches it any time." : "Alt+Enter switches it any time."}>
                        <button className="btn" onClick={() => void toggleFull()}>{full ? "Leave full screen" : "Go full screen now"}</button>
                      </OptRow>
                    </>
                  )}
                  <OptRow label="Keyboard and controller" help={<>The whole game plays from the keyboard or a controller (Xbox, PlayStation and most others): plug one in and press a button.{padConnected() ? <> <b>A controller is connected.</b></> : null}</>}>
                    <button className="btn" onClick={openControls}>Show the controls <kbd className="kbd-s">?</kbd></button>
                  </OptRow>
                </div>
              </Panel>
            </div>
            <div className="c6">
              <Panel title="Sound" hint="Made by the game, nothing to download">
                <SoundPanel />
              </Panel>
            </div>
          </div>
        )}
        {tab === "saves" && (
          <div className="grid">
            <div className="c7">
              <Panel title="Saves" hint="Copies to come back to, and the monthly backups">
                <SavesPanel onChange={() => again((x) => x + 1)} />
              </Panel>
            </div>
            <div className="c5 stack">
              <Panel title="Take it with you">
                <div className="opt-list">
                  <OptRow label="This career as a file" help="To keep somewhere safe, or to go on with on another device: the title screen opens it.">
                    <button className="btn" onClick={() => exportWorld(w)}>Export save file</button>
                  </OptRow>
                </div>
              </Panel>
              <Panel title="The world as spreadsheets" hint="CSV files for Excel, Google Sheets or Numbers">
                <p className="muted">Everything the game shows, as tables: every fighter with the attributes, the rankings, every result and the career statistics in this world.</p>
                <div className="row">
                  {EXPORTS.map((x) => (
                    <button key={x.id} className="btn" onClick={() => { downloadText(`mma-manager-${x.file}-day${w.day}.csv`, x.make(w)); toast(`${x.label} saved as a CSV file.`, "good"); }}>{x.label}</button>
                  ))}
                </div>
              </Panel>
              <Panel title="Editor" hint="Outside the game, as in FIFA">
                <p className="muted">Names, gyms, coaches and attributes are changed outside the game: the title screen's Editor makes your database for new careers, and here you edit this career's world without playing it.{w.edits?.length ? ` It has ${plural(w.edits.length, "change")} so far.` : ""}</p>
                <button className="btn" onClick={() => { void save().then(() => { openEditor(w, "career"); go("/editor"); }); }}>Save and edit this world</button>
              </Panel>
            </div>
          </div>
        )}
        {tab === "game" && (
          <div className="grid">
            <div className="c5 stack">
              <Panel title="Game version" hint="Updates install themselves">
                <UpdatePanel />
              </Panel>
              <Panel title="If something goes wrong" hint={w.faults?.length ? "Noted by the game" : "All well"}>
                <FaultsPanel />
              </Panel>
            </div>
            <div className="c7">
              <Panel title="About the game">
                <div className="prose">
                  <p>MMA Manager is a rebuild from zero, reworked for its fifth version. The real UFC roster, rankings and official statistics come from UFC.com: the official roster of 1 October 2026, brought up to 30 November 2026 with the rankings and the profiles of everyone who has fought or signed since, and Wikipedia's results and roster. The PFL's roster is of 15 November 2026. KSW's champions, rankings and fighters, and the fighter in the LFA, come from Wikipedia's articles, English and Polish, as of 30 November 2026; the rest of the regional scene is the game's own. This career began on {fmtLong(w.start)}; everything after its first day is simulated.</p>
                  <p>The engine is calibrated to the UFC: about a third of fights end by KO or TKO, one in six by submission and half go to the judges, with every weight class at its own rate: heavyweights and light heavyweights finish far more often than the women's flyweights. Pay follows the 2026 numbers: $12,000 to show and $12,000 to win for a UFC newcomer, $100,000 Fight and Performance of the Night bonuses and $25,000 for every finish.</p>
                  <p className="small dim">An unofficial fan game, not affiliated with or endorsed by any promotion named.</p>
                </div>
              </Panel>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
