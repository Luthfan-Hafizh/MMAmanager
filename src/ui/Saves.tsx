// Settings, Saves: copies of the career kept under a name ("Before the title fight"), ready to go
// back to, and the monthly backups the game keeps by itself.

import { useEffect, useState } from "react";
import { fmtDate } from "../core/time";
import { MAX_COPIES, deleteCopy, listBackups, listCopies, loadPoint, saveCopy, type SaveMeta } from "../state/persist";
import { getState, save, setBusy, setWorld, toast, useWorld } from "../state/store";
import { confirmBox } from "./components";
import { go } from "./router";

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

export function SavesPanel({ onChange }: { onChange?: () => void }) {
  const w = useWorld();
  const [copies, setCopies] = useState<SaveMeta[]>([]);
  const [baks, setBaks] = useState<SaveMeta[]>([]);
  const [label, setLabel] = useState("");
  const refresh = async () => {
    setCopies(await listCopies(w.id));
    setBaks(await listBackups(w.id));
    onChange?.();
  };
  useEffect(() => {
    void refresh();
  }, [w.id]);

  const make = async () => {
    const cur = getState().world;
    if (!cur) return;
    setBusy("Saving a copy…");
    try {
      const m = await saveCopy(cur, label || `Copy, ${fmtDate(cur.day)}`);
      setLabel("");
      await refresh();
      toast(`Copy saved: ${m.label}.`, "good");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    } finally {
      setBusy(null);
    }
  };
  const load = async (m: SaveMeta) => {
    if (!(await confirmBox({ title: m.label ? `Load "${m.label}"?` : "Restore this backup?", body: `The career goes back to ${fmtDate(m.day)} (game date). Everything since then is lost, unless you save a copy of now first.`, ok: m.label ? "Load it" : "Restore", danger: true }))) return;
    setBusy("Loading…");
    try {
      const back = await loadPoint(m);
      if (!back) throw new Error("That save isn't there any more.");
      setWorld(back);
      await save();
      go("/home");
      toast(`Back to ${fmtDate(back.day)}.`, "good");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    } finally {
      setBusy(null);
    }
  };
  const remove = async (m: SaveMeta) => {
    if (!(await confirmBox({ title: `Delete "${m.label}"?`, body: "This copy is deleted for good. The career itself stays as it is.", ok: "Delete", danger: true }))) return;
    await deleteCopy(m);
    await refresh();
  };

  return (
    <>
      <div className="sv-new">
        <input className="input" value={label} maxLength={60} placeholder={`Copy, ${fmtDate(w.day)}`} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void make()} aria-label="Name of the copy" />
        <button className="btn primary" onClick={() => void make()} disabled={copies.length >= MAX_COPIES}>Save a copy</button>
        <p>{copies.length >= MAX_COPIES ? `${MAX_COPIES} is the most a career keeps: delete one to save another.` : "Before a title fight, a contract, a big decision."}</p>
      </div>
      <h4 className="sv-h">Your copies <span>{copies.length} of {MAX_COPIES}</span></h4>
      {copies.length === 0 && <p className="sv-none">None yet.</p>}
      <ul className="sv">
        {copies.map((m) => (
          <li key={m.key}>
            <div><b>{m.label}</b><span>{fmtDate(m.day)} in the game{m.rec ? `, ${m.rec}` : ""}. Saved {ago(m.savedAt)}</span></div>
            <button className="btn sm" onClick={() => void load(m)}>Load</button>
            <button className="btn sm ghost" onClick={() => void remove(m)} aria-label={`Delete ${m.label}`}>Delete</button>
          </li>
        ))}
      </ul>
      <h4 className="sv-h">Monthly backups <span>Kept by the game, the last three</span></h4>
      {baks.length === 0 && <p className="sv-none">The first one is kept at the start of next month in the game.</p>}
      <ul className="sv">
        {baks.map((m) => (
          <li key={`b${m.slot}`}>
            <div><b>{fmtDate(m.day)}</b><span>{m.rec ? `${m.rec}. ` : ""}Saved {ago(m.savedAt)}</span></div>
            <button className="btn sm" onClick={() => void load(m)}>Restore</button>
          </li>
        ))}
      </ul>
    </>
  );
}
