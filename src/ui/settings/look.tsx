// How the game looks, sounds and talks: what belongs to this computer and not to a career. The Settings
// page has it as a tab; on the title screen it's the whole page, before there is a career.

import { useState, type ReactNode } from "react";
import { desktop } from "../../state/desktop";
import { canFull, setStartFull, startFull, toggleFull, useFull } from "../../state/screen";
import { colours, setColours, setSkin, skin, SKINS, type Colours, type Skin } from "../../state/theme";
import { OptRow, Panel, radioKeys, Seg } from "../components";
import { openControls, padConnected } from "../controls";
import { Icons } from "../icons";
import { setTalkFx, setTalkPace, talkFx, talkPace, type Pace } from "../scene";
import { SoundPanel } from "../Sound";
import { UpdatePanel } from "../Update";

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

export function LookPanels({ onSkin, outside }: { onSkin?: (s: Skin) => void; /** On the title screen: the game's version stands here too. */ outside?: boolean }) {
  const [shade, setShade] = useState<Skin>(skin);
  const [tint, setTint] = useState<Colours>(colours);
  const [pace, setPace] = useState<Pace>(talkPace);
  const [fx, setFx] = useState(talkFx);
  const [opening, setOpening] = useState(startFull);
  const full = useFull();
  const side = shade === "day" ? "light" : "dark";
  return (
    <div className="grid">
      <div className="c6 stack">
        <Panel title="Colour scheme" hint={SKINS.find((x) => x.v === shade)!.say}>
          <Looks name="Colour scheme" value={shade} onPick={(t) => { setShade(t); setSkin(t); onSkin?.(t); }} list={SKINS.map((x) => ({ v: x.v, label: x.name, look: PAGE, className: `sk-${x.v}` }))} />
        </Panel>
        <Panel title="Colours" hint="What good and bad look like">
          <Looks name="Colours" value={tint} onPick={(c) => { setTint(c); setColours(c); }} list={[{ v: "usual", label: "Green and red", look: PAIR, className: `pair ${side}` }, { v: "cb", label: "Blue and orange, for colour-blind eyes", look: PAIR, className: `pair cb ${side}` }]} />
        </Panel>
        <Panel title="Conversations">
          <div className="opt-list">
            <OptRow label="People speak" help={pace === "said" ? "A line at a time, as they would. A click or Space brings the next one at once." : "Everything somebody says is there at once, and you answer."}>
              <Seg value={pace} onChange={(v) => { setPace(v); setTalkPace(v); }} options={[{ v: "said", label: "Line by line" }, { v: "atonce", label: "All at once" }]} />
            </OptRow>
            <OptRow label="What an answer does" help={fx ? "Shown on each answer before you give it: trust, morale, money, a promise." : "Only how it sounds. What it did is told afterwards."}>
              <Seg value={fx ? "on" : "off"} onChange={(v) => { setFx(v === "on"); setTalkFx(v === "on"); }} options={[{ v: "on", label: "Shown" }, { v: "off", label: "Hidden" }]} />
            </OptRow>
          </div>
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
            <OptRow label="Bigger or smaller" help="Ctrl and + makes everything bigger, Ctrl and − smaller, Ctrl and 0 puts it back. The pages arrange themselves to fit."><span className="row"><kbd className="kbd-s">Ctrl +</kbd><kbd className="kbd-s">Ctrl −</kbd></span></OptRow>
            <OptRow label="Keyboard and controller" help={<>The whole game plays from the keyboard or a controller (Xbox, PlayStation and most others): plug one in and press a button.{padConnected() ? <> <b>A controller is connected.</b></> : null}</>}>
              <button className="btn" onClick={openControls}>Show the controls <kbd className="kbd-s">?</kbd></button>
            </OptRow>
          </div>
        </Panel>
      </div>
      <div className="c6 stack">
        <Panel title="Sound" hint="Made by the game, nothing to download">
          <SoundPanel />
        </Panel>
        {outside && <Panel title="Game version" hint="Updates install themselves"><UpdatePanel /></Panel>}
      </div>
    </div>
  );
}

/** Settings from the title screen (#/settings, with no career open). */
export function TitleSettings() {
  return (
    <div className="ts-alone">
      <header className="bar-top ts-bar">
        <a className="btn" href="#/"><Icons.arrow /> Title screen</a>
        <span className="ts-brand">Settings</span>
        <span className="ts-note">Kept on this computer, for every career. A career's own (difficulty, saves) are in its Settings.</span>
      </header>
      <main id="main"><div className="wrap page-body"><LookPanels outside /></div></main>
    </div>
  );
}
