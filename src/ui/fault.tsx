// When a page can't be drawn: it says so and offers the ways on, where there used to be a blank
// screen. The rest of the game goes on around it, the career is as it was saved, and Settings
// lists what went wrong, to copy (core/faults.ts).

import { Component, useState, type ReactNode } from "react";
import { faultText, noteFault, type Fault } from "../core/faults";
import { fmtDate } from "../core/time";
import { exportWorld } from "../state/persist";
import { changed, getState, save, setWorld, toast, useWorld } from "../state/store";
import { OptRow } from "./components";
import { Link, go } from "./router";

/** A part of the game that isn't on the server any more: the tab was open while a new version went up. */
const oldVersion = (e: unknown) => /dynamically imported module|module script|ChunkLoad|preload CSS/i.test(String((e as Error | undefined)?.message ?? e));

/** What to send on with the faults: the game's version, the career's date, the page. */
function about(): string {
  const w = getState().world;
  return `MMA Manager ${__BUILD__.version}${w ? `, ${w.career.mode} career, ${fmtDate(w.day)}` : ""}, at ${window.location.hash || "#/"}\n${navigator.userAgent}`;
}

export async function copyFaults(list: readonly Fault[]): Promise<void> {
  try {
    await navigator.clipboard.writeText(faultText(list, about()));
    toast("Copied: paste it wherever you report it.", "good");
  } catch {
    toast("The browser didn't allow copying.", "bad");
  }
}

interface Props {
  /** What is drawn inside, in words: "the page /rankings". Another one starts afresh. */
  where: string;
  /** The whole game, not a page of it. */
  whole?: boolean;
  /** A part nobody needs to go on (the ticker): nothing is drawn in its place. */
  quiet?: boolean;
  children: ReactNode;
}

/** Keeps a failure inside: whatever is drawn in it can break without taking the rest of the screen along. */
export class Boundary extends Component<Props, { error: unknown; fault: Fault | null }> {
  state: { error: unknown; fault: Fault | null } = { error: null, fault: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error("unknown") };
  }
  componentDidCatch(e: unknown) {
    if (!oldVersion(e)) this.setState({ fault: noteFault(getState().world, this.props.where, e) });
  }
  componentDidUpdate(prev: Props) {
    if (prev.where !== this.props.where && this.state.error !== null) this.setState({ error: null, fault: null });
  }
  render() {
    const { error, fault } = this.state;
    if (error === null) return this.props.children;
    if (this.props.quiet) return null;
    return <FaultScreen old={oldVersion(error)} whole={!!this.props.whole} fault={fault} retry={() => this.setState({ error: null, fault: null })} />;
  }
}

function FaultScreen({ old, whole, fault, retry }: { old: boolean; whole: boolean; fault: Fault | null; retry: () => void }) {
  const w = getState().world;
  const reload = async () => {
    if (w) await save();
    window.location.reload();
  };
  if (old)
    return (
      <div className="wrap page-body">
        <section className="fault" role="alert">
          <h2>A newer version is out</h2>
          <p>This page belongs to the version you opened, and the game has been updated since. Your career is saved; reload to go on in the new version.</p>
          <div className="fault-acts"><button className="btn primary" onClick={() => void reload()}>Save and reload</button></div>
        </section>
      </div>
    );
  return (
    <div className="wrap page-body">
      <section className="fault" role="alert">
        <h2>{whole ? "The game hit a problem" : "This page couldn't be drawn"}</h2>
        <p>Something went wrong in the game's own code, not in anything you did. {w ? (whole ? "Your career is saved as it was before this." : "Your career is safe, and the other pages work as before.") : "Your careers are safe."}</p>
        {fault && <p className="fault-what">{fault.text}</p>}
        <div className="fault-acts">
          <button className="btn primary" onClick={retry}>Try again</button>
          {whole ? (
            <button className="btn" onClick={() => void reload()}>Reload the game</button>
          ) : (
            <button className="btn" onClick={() => { retry(); go("/home"); }}>Go to Home</button>
          )}
          {whole && w && <button className="btn" onClick={() => { setWorld(null); go("/"); retry(); }}>To the title screen</button>}
          {w && <button className="btn" onClick={() => exportWorld(w)}>Export the career</button>}
          {fault && <button className="btn" onClick={() => void copyFaults([fault])}>Copy the details</button>}
        </div>
      </section>
    </div>
  );
}

/** Settings: what has gone wrong in this career, if anything, to copy or to clear. */
export function FaultsPanel() {
  const w = useWorld();
  const [open, setOpen] = useState(false);
  const list = w.faults ?? [];
  return (
    <div className="opt-list">
      <OptRow
        wide={list.length > 0}
        label={list.length ? `${list.length} ${list.length === 1 ? "problem" : "problems"} noted` : "Nothing has gone wrong in this career"}
        help={list.length ? "The game skipped the part that failed and went on. Copy the details to pass them on." : "If a part of the game fails, it's skipped and noted here, and the career goes on."}
      >
        {list.length > 0 && (
          <>
            <button className="btn" onClick={() => void copyFaults(list)}>Copy the details</button>
            <button className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Hide them" : "Show them"}</button>
            <button className="btn" onClick={() => { delete w.faults; changed(); }}>Clear the list</button>
          </>
        )}
      </OptRow>
      {open && list.length > 0 && (
        <ul className="fault-list">
          {list.map((f) => (
            <li key={`${f.where}|${f.text}`}><b>{f.where}</b><span className="dim">{fmtDate(f.day)}{f.n > 1 ? ` · ${f.n} times` : ""}</span><code>{f.text}</code></li>
          ))}
        </ul>
      )}
      <p className="tiny dim fault-help">Something odd that isn't listed here? The <Link to="/help">guide</Link> explains how each part works, and <Link to="/settings?tab=saves">the monthly backups</Link> can take the career back to an earlier month.</p>
    </div>
  );
}
