import { useState } from "react";
import { DIFFICULTY_DESC, DIFFICULTY_NAMES, difficultyOf, type Difficulty } from "../../career/difficulty";
import { exportWorld } from "../../state/persist";
import { changed, openEditor, save, setWorld, toast, useWorld } from "../../state/store";
import { go } from "../router";
import { Panel, Seg } from "../components";
import { TWIST_RATES } from "../../career/twists";
import { EXPORTS } from "../../world/export";
import { downloadText } from "../download";
import { fmtLong } from "../../core/time";
import { canFull, setStartFull, startFull, toggleFull, useFull } from "../../state/screen";
import { desktop } from "../../state/desktop";
import { setTheme, theme, type Theme } from "../../state/theme";
import { UpdatePanel } from "../Update";
import { SoundPanel } from "../Sound";
import { SavesPanel } from "../Saves";
import { openControls, padConnected } from "../controls";

export function Settings() {
  const w = useWorld();
  const [shade, setShade] = useState<Theme>(theme);
  const applyTheme = (t: Theme) => {
    setShade(t);
    setTheme(t);
  };
  const full = useFull();
  const [opening, setOpening] = useState(startFull);
  return (
    <div className="grid">
      <div className="c6 stack">
        <Panel title="Appearance">
          <Seg value={shade} onChange={applyTheme} options={[{ v: "light", label: "Day" }, { v: "dark", label: "Night" }]} />
        </Panel>
        <Panel title="Sound" hint="Made by the game, nothing to download">
          <SoundPanel />
        </Panel>
        {canFull() && (
          <Panel title="Full screen" hint={desktop() ? "Alt+Enter or F11 switches it any time" : "Alt+Enter switches it any time"}>
            <p className="muted">{desktop() ? "The whole monitor, or a window you can size and move." : "The whole monitor, like a game on Steam. While it's on, hold Esc to leave it."}</p>
            <div className="row">
              <span className="muted">The game opens</span>
              <Seg value={opening ? "full" : "window"} onChange={(v) => { setOpening(v === "full"); setStartFull(v === "full"); }} options={[{ v: "full", label: "In full screen" }, { v: "window", label: "In a window" }]} />
            </div>
            <div className="row">
              <button className="btn" onClick={() => void toggleFull()}>{full ? "Leave full screen" : "Go full screen now"}</button>
            </div>
          </Panel>
        )}
        <Panel title="Keyboard and controller">
          <p className="muted" style={{ marginTop: 0 }}>The whole game plays from the keyboard or a controller (Xbox, PlayStation and most others): plug one in and press a button. {padConnected() ? <b>A controller is connected.</b> : null}</p>
          <button className="btn" onClick={openControls}>Show the controls <kbd className="kbd-s">?</kbd></button>
        </Panel>
        <Panel title="Saves" hint="Copies to come back to, and the monthly backups">
          <SavesPanel />
        </Panel>
        <Panel title="This career">
          <p className="muted">Careers save themselves {desktop() ? "on this computer" : "in this browser"} after every Continue. Export a file to keep a copy or move to another device.</p>
          <div className="row">
            <button className="btn" onClick={() => { void save().then(() => toast("Saved.", "good")); }}>Save now</button>
            <button className="btn" onClick={() => exportWorld(w)}>Export save file</button>
            <button className="btn danger" onClick={() => { void save().then(() => { setWorld(null); go("/"); }); }}>Save and quit to the title screen</button>
            {desktop() && <button className="btn danger" onClick={() => { void save().then(() => desktop()?.quit()); }}>Save and quit to desktop</button>}
          </div>
        </Panel>
        <Panel title="Difficulty" hint={DIFFICULTY_NAMES[difficultyOf(w)]}>
          <Seg value={difficultyOf(w)} onChange={(v: Difficulty) => { w.career.difficulty = v; changed(); toast(`Difficulty: ${DIFFICULTY_NAMES[v]}.`, "good"); }} options={(Object.keys(DIFFICULTY_NAMES) as Difficulty[]).map((v) => ({ v, label: DIFFICULTY_NAMES[v] }))} />
          <p className="muted" style={{ marginTop: 10 }}>{DIFFICULTY_DESC[difficultyOf(w)]}</p>
          <p className="small dim">It can change at any time and counts from the next fight camp. The starting money and talent stay as they were.</p>
        </Panel>
        <Panel title="Media days and face-offs" hint="Who answers in fight week">
          <Seg value={w.career.teamMedia ? "team" : "me"} onChange={(v) => { w.career.teamMedia = v === "team"; changed(); toast(v === "team" ? "The team answers media days and face-offs now." : "Media days and face-offs wait for you again.", "good"); }} options={[{ v: "me", label: "I answer" }, { v: "team", label: "The team answers" }]} />
          <p className="muted" style={{ marginTop: 10 }}>{w.career.teamMedia ? "The team takes the questions and the stare-downs: calm and respectful, a confident prediction from a fighter who likes the cameras, a handshake when real bad blood meets a short temper. Continue never stops for them, and a note in the inbox says how it went." : "Media day and the face-off each stop Continue with a decision: what to say, how to face the opponent. Hand them to the team to keep the weeks moving."}</p>
        </Panel>
        <Panel title="The unexpected" hint="Fire alarms, arrests, storms, call-outs">
          <Seg value={w.career.twists ?? "normal"} onChange={(v: "calm" | "normal" | "chaos") => { w.career.twists = v === "normal" ? undefined : v; changed(); toast(`The unexpected: ${TWIST_RATES.find((x) => x.v === v)!.label}.`, "good"); }} options={TWIST_RATES.map((x) => ({ v: x.v, label: x.label }))} />
          <p className="muted" style={{ marginTop: 10 }}>{TWIST_RATES.find((x) => x.v === (w.career.twists ?? "normal"))!.what}</p>
          <p className="small dim">Fight week (a fire alarm, a stranded coach, a broken scale, a storm), fight night (an accidental foul, a call-out, a war) and the years between (a legend's comeback, a rich new league, a merger). Every one is a decision.</p>
        </Panel>
        <Panel title="Editor" hint="Outside the game, as in FIFA">
          <p className="muted">Names, nationalities, gyms, coaches and attributes are changed outside the game: the title screen's Editor makes your database for new careers, and a career's menu there edits its world without playing it.{w.edits?.length ? ` This career has ${w.edits.length} change${w.edits.length === 1 ? "" : "s"}.` : ""}</p>
          <div className="row">
            <button className="btn" onClick={() => { void save().then(() => { openEditor(w, "career"); go("/editor"); }); }}>Save and edit this world</button>
          </div>
        </Panel>
        <Panel title="The world as spreadsheets" hint="CSV files for Excel, Google Sheets or Numbers">
          <p className="muted">Everything the game shows, as tables: every fighter with the attributes, the rankings, every result and the career statistics in this world.</p>
          <div className="row wrap">
            {EXPORTS.map((x) => (
              <button key={x.id} className="btn" onClick={() => { downloadText(`mma-manager-${x.file}-day${w.day}.csv`, x.make(w)); toast(`${x.label} saved as a CSV file.`, "good"); }}>{x.label}</button>
            ))}
          </div>
        </Panel>
      </div>
      <div className="c6">
        <Panel title="Game version" hint="Updates install themselves">
          <UpdatePanel />
        </Panel>
        <Panel title="About the game">
          <div className="prose">
            <p>MMA Manager 4 is a rebuild from zero. The real UFC roster, rankings and official statistics come from UFC.com: the official roster of 1 October 2026, brought up to 30 November 2026 with the rankings and the profiles of everyone who has fought or signed since, and Wikipedia's results and roster. The PFL's roster is of 15 November 2026. This career began on {fmtLong(w.start)}; everything after its first day is simulated.</p>
            <p>The engine is calibrated to the UFC: about 30% of fights end by KO or TKO, 19% by submission and 50% go to the judges, with heavyweights finishing far more often than the women's strawweights. Pay follows the 2026 numbers: $12,000 to show and $12,000 to win for a UFC newcomer, $100,000 Fight and Performance of the Night bonuses and $25,000 for every finish.</p>
            <p className="small dim">Keyboard: Ctrl+Space continues.</p>
            <p className="small dim">An unofficial fan game, not affiliated with or endorsed by any promotion named.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
