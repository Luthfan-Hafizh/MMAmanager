// The opening screen. With a career on this computer it opens on it: the name across the stage,
// where things stand in a sentence, and one button to go on. Without one, the game's own name has
// the stage and the three ways in stand under it. Then the careers, and the real world on day one.

import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { fmtDate, yearOf } from "../../core/time";
import { compatible, importFile, listSaves, loadWorld, type SaveMeta } from "../../state/persist";
import { install, useCanInstall } from "../../state/app";
import { canFull, toggleFull, useFull } from "../../state/screen";
import { desktop } from "../../state/desktop";
import { databaseSize, readDatabase } from "../../state/database";
import { forgetCareer, lastCareer, save, setWorld, toast } from "../../state/store";
import { pushMusic } from "../../state/sound";
import { Modal, Panel, chooseBox } from "../components";
import { Icons, Logo } from "../icons";
import { go } from "../router";
import { emOf } from "../screen";
import { SoundToggle } from "../Sound";
import { VersionLine } from "../Update";
import { Careers, ago, divOf, during, levelOf, namesOf, placeOf, promoOf } from "../start/careers";
import { DayOne, FACTS } from "../start/dayone";
import { WHATS_NEW } from "../start/news";

const B = __BUILD__;
const VERSION = B.version.replace(/\.0$/, "");

const WAYS: { to: string; h: string; t: string }[] = [
  { to: "/new", h: "Fighter", t: "Make a fighter or take over a real one. A sports hall first, a belt if you get there." },
  { to: "/new?mode=manager", h: "Manager", t: "Run an agency: sign people, find them fights, live on your cut of the purses." },
  { to: "/new?challenge=hardcore", h: "Challenge", t: "One life on Hardcore, every belt there is, or a garage and no money." },
];

/** The cage from above, in thin lines, turning very slowly behind the stage. */
function Cage() {
  const at = (r: number, i: number) => [50 + r * Math.cos((Math.PI / 8) * (2 * i + 1)), 50 + r * Math.sin((Math.PI / 8) * (2 * i + 1))];
  const ring = (r: number) => Array.from({ length: 8 }, (_, i) => at(r, i).map((x) => x.toFixed(2)).join(",")).join(" ");
  return (
    <svg className="ts-cage" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={ring(48)} />
      <polygon points={ring(44)} />
      <polygon points={ring(28)} />
      {Array.from({ length: 8 }, (_, i) => <line key={i} x1={at(28, i)[0]} y1={at(28, i)[1]} x2={at(48, i)[0]} y2={at(48, i)[1]} />)}
      <circle cx="50" cy="50" r="8" />
    </svg>
  );
}

/** A name as wide as the stage: on one line, or a word a line on a phone. */
function Across({ first, name }: { first?: string; name: string }) {
  const words = Math.max(...name.split(/\s+/).map(emOf));
  return (
    <div className="ts-name">
      <h1 style={{ "--em": (emOf(name) * 1.02).toFixed(2), "--word": (words * 1.03).toFixed(2) } as CSSProperties}>{first && <span className="first">{first}</span>}{name}</h1>
    </div>
  );
}

export function Title() {
  // The title screen's music (it starts with the first click: browsers wait for one).
  useEffect(() => pushMusic("title"), []);
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => void listSaves().then(setSaves);
  const canInstall = useCanInstall();
  const full = useFull();
  const [drag, setDrag] = useState(false);
  const [news, setNews] = useState(false);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem("mmam:seen") === B.version;
    } catch {
      return true;
    }
  });
  const openNews = () => {
    setNews(true);
    setSeen(true);
    try {
      localStorage.setItem("mmam:seen", B.version);
    } catch {
      /* private mode */
    }
  };
  const own = (() => {
    const d = readDatabase();
    if (!d.edits.length) return "Change real fighters and gyms for new careers";
    const n = databaseSize(d);
    return `Yours: ${n.fighters} fighter${n.fighters === 1 ? "" : "s"} and ${n.gyms} gym${n.gyms === 1 ? "" : "s"} changed`;
  })();

  const load = (id: string, to: string | null = "/home") => during("Loading the career…", async () => {
    // A damaged save opens from its newest backup, and that is said once the page is up.
    let said = "";
    const w = await loadWorld(id, (what) => (said = what));
    if (!w) {
      if (to === null) return forgetCareer(id);
      throw new Error("Save not found.");
    }
    setWorld(w);
    if (to) go(to);
    if (said) toast(said, "info");
  });
  useEffect(() => {
    document.title = "MMA Manager";
    refresh();
    // A reload on one of the game's pages (#/fighter/..., #/fightnight) picks the career it
    // belongs to up again, on that page; the bare address and #/ still open this screen.
    const at = window.location.hash.replace(/^#/, "");
    const last = lastCareer();
    if (last && at && at !== "/" && !at.startsWith("/new") && !at.startsWith("/help") && !at.startsWith("/editor")) void load(last, null);
  }, []);

  const last = saves?.find((s) => compatible(s)) ?? null;
  // Enter carries on the last career.
  useEffect(() => {
    if (!last) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if ((t && t.closest("button, a, input, textarea, select, [role=dialog]")) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      void load(last.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [last?.id]);

  const onImport = async (f: File) => {
    try {
      const { world: w, fixes } = await importFile(f);
      // The same career is already here: replace it, or keep both.
      const same = (await listSaves()).find((s) => s.id === w.id);
      if (same) {
        const replace = await chooseBox({ title: "This career is already here", body: `${same.who}'s career (${fmtDate(same.day)}, game date) is already on this ${desktop() ? "computer" : "browser"}. Replace it with the file (${fmtDate(w.day)}), or keep both? Keeping both adds the file as a separate career.`, ok: "Replace it", cancel: "Keep both" });
        // Closed without an answer: nothing imported.
        if (replace === null) return;
        if (!replace) {
          w.id = `${w.id.split("~")[0]}~${Date.now().toString(36)}`;
          w.name = `${w.name} (copy)`;
        }
      }
      setWorld(w);
      // Saved straight away: the imported career is on the list even if the game closes now.
      await save();
      go("/home");
      if (fixes.length) toast(`Career imported, with ${fixes.length} ${fixes.length === 1 ? "problem" : "problems"} put right: ${fixes.join("; ")}.`, "info");
      else toast("Career imported.", "good");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void onImport(f);
  };

  const pick = <button className="textlink" onClick={() => file.current?.click()}>Open a save file</button>;
  const stage = (s: SaveMeta) => {
    const p = promoOf(s);
    const n = namesOf(s);
    return (
      <>
        <p className="eyebrow">Carry on<span>Last played {ago(s.savedAt)}</span>{levelOf(s) && <span>{levelOf(s)}</span>}</p>
        <Across first={n.first} name={n.last} />
        <div className="ts-foot">
          <p className="st-say">{s.line ?? "The career waits where you left it."}</p>
          <ul className="figs">
            {/* (A save from before 4.1 says nothing of its fighter: nothing is said for it.) */}
            {s.mode === "manager" ? s.clients !== undefined && <li><b>{s.clients}</b><span>{s.clients === 1 ? "Client" : "Clients"}</span></li> : s.rec && <li><b>{s.rec}</b><span>Record</span></li>}
            {s.mode !== "manager" && s.rec && <li><b>{placeOf(s) ?? (p ? "Unranked" : "Free")}</b><span>{[p?.short ?? "No promotion", divOf(s)?.name.toLowerCase()].filter(Boolean).join(", ")}</span></li>}
            <li><b>{fmtDate(s.day, { year: false })}</b><span>{yearOf(s.day)}, in the game</span></li>
          </ul>
          <div className="ts-go">
            <button className="go" onClick={() => void load(s.id)}>Continue {Icons.arrow()}</button>
            <kbd>Enter</kbd>
            <div><button className="btn" onClick={() => go("/new")}>New career</button><button className="btn" onClick={() => go("/new?quick=1")}>Quick start</button>{pick}</div>
          </div>
        </div>
      </>
    );
  };
  const opening = (
    <>
      <p className="eyebrow">A career in mixed martial arts, a day at a time</p>
      <Across name="MMA Manager" />
      <div className="ts-foot">
        <p className="st-say">It starts in a sports hall with forty chairs. Where it ends depends on who you train with, what you sign, and what you say when somebody holds a microphone under your nose.</p>
        <ul className="figs ts-facts">{FACTS.map((x) => <li key={x.k}><b>{x.n}</b><span>{x.k}</span></li>)}</ul>
        <div className="ts-go">
          <button className="go" onClick={() => go("/new")}>New career {Icons.arrow()}</button>
          <div><button className="btn" onClick={() => go("/new?quick=1")}>Quick start</button>{pick}</div>
        </div>
      </div>
    </>
  );
  const ways = (
    <ul className="ts-ways">
      {WAYS.map((x) => (
        <li key={x.to}><button onClick={() => go(x.to)}><b>{x.h}</b><span>{x.t}</span>{Icons.arrow()}</button></li>
      ))}
    </ul>
  );
  const links = (
    <ul className="ts-links">
      <li><a href="#/help"><b>How to play</b><span>The essentials in two minutes, before your first fight</span></a></li>
      <li><a href="#/editor"><b>Editor</b><span>{own}</span></a></li>
      <li><button onClick={openNews}><b>What's new in {VERSION}</b><span>A manager's desk in three colours, heavyweights at their own weight, ONE's five series</span></button></li>
    </ul>
  );

  return (
    <div
      className="ts"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={onDrop}
    >
      <header className="bar-top ts-bar">
        <span className="bar-logo"><Logo size={36} /></span>
        <span className="ts-brand">MMA Manager</span>
        <VersionLine />
        <nav className="sub-own">
          <button className={`ts-nb${seen ? "" : " fresh"}`} onClick={openNews}>What's new</button>
          <a href="#/help">How to play</a>
          <a href="#/editor">Editor</a>
          <SoundToggle />
          {canFull() && (
            <button className="ts-full" onClick={() => void toggleFull()} aria-label={full ? "Leave full screen" : "Full screen"} title={`${full ? "Leave full screen" : "Full screen"} (Alt+Enter)`}>
              {full ? Icons.unfull() : Icons.full()}
            </button>
          )}
          {desktop() && <button onClick={() => desktop()?.quit()}>Quit</button>}
        </nav>
        {canInstall && (
          <button className="btn sm ts-install" onClick={() => void install()} title="Put the game in your Start menu: it opens in its own window and plays offline"><b>Install<span> the game</span></b></button>
        )}
      </header>

      <main id="main">
        <section className="band ts-stage">
          <div className="wrap"><Cage />{saves === null ? <p className="eyebrow">Looking for your careers…</p> : last ? stage(last) : opening}</div>
        </section>
        <input ref={file} type="file" accept=".json,.gz,application/json" hidden onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0])} />
        <div className="wrap page-body">
          {saves && saves.length > 0 && (
            <Panel title={saves.length === 1 ? "Your career" : "Your careers"} hint={<>Saved {desktop() ? "on this computer" : "in this browser"} as you play<span className="sm-hide">. Drop a save file anywhere to add one</span></>}>
              <Careers list={saves} load={(id) => void load(id)} refresh={refresh} />
            </Panel>
          )}
          {saves && (
            <section className={`ts-in${saves.length ? " more" : ""}`}>
              <div className="sec-h"><h2>{saves.length ? "Start another" : "Three ways in"}</h2>{!saves.length && <span className="hint">The career saves itself {desktop() ? "on this computer" : "in this browser"} as you play; a file of it can be exported at any time</span>}</div>
              {ways}
              {links}
            </section>
          )}
          <DayOne />
          <p className="ts-legal">An unofficial fan game, not affiliated with or endorsed by the UFC, the PFL, MVP, ONE or any promotion named. Real names are used for identification only. Rosters as they stood on {new Date(`${B.rosterDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.</p>
        </div>
      </main>

      {news && (
        <Modal title={`New in ${VERSION}`} onClose={() => setNews(false)} wide>
          <ul className="ts-news">{WHATS_NEW.map((x) => <li key={x.h}><b>{x.h}</b>{x.t}</li>)}</ul>
        </Modal>
      )}
      {drag && <div className="ts-drop" aria-hidden="true"><b>Drop the save file to open it</b></div>}
    </div>
  );
}
