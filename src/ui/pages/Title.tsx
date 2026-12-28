// The opening screen, one window high: the game's menu down the left, and beside it whose career goes
// on, in letters as wide as there is room for (docs/plans/version-6.md). What the menu opens (the careers,
// what's new, the real world on day one) stands in the poster's place; Settings and the guide are pages of
// their own.

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { fmtDate, yearOf } from "../../core/time";
import { compatible, importFile, listSaves, loadWorld, type SaveMeta } from "../../state/persist";
import { install, useCanInstall } from "../../state/app";
import { canFull, toggleFull, useFull } from "../../state/screen";
import { desktop } from "../../state/desktop";
import { databaseSize, readDatabase } from "../../state/database";
import { forgetCareer, lastCareer, save, setWorld, toast } from "../../state/store";
import { pushMusic } from "../../state/sound";
import { chooseBox } from "../components";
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

/** The cage from above, in thin lines, turning very slowly behind it all. */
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

/** A name as wide as the poster: on one line, or a word a line. */
function Across({ first, name }: { first?: string; name: string }) {
  const lines = name.length > 12 && name.includes(" ") ? name.split(/\s+/) : [name];
  const em = Math.max(...lines.map(emOf));
  return (
    <div className="ts-name">
      <h1 style={{ "--em": (em * 1.02).toFixed(2) } as CSSProperties}>{first && <span className="first">{first}</span>}{lines.map((l, i) => <span key={i} className="ln">{l}</span>)}</h1>
    </div>
  );
}

type View = "careers" | "news" | "world" | null;

export function Title() {
  // The title screen's music (it starts with the first click: browsers wait for one).
  useEffect(() => pushMusic("title"), []);
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => void listSaves().then(setSaves);
  const canInstall = useCanInstall();
  const full = useFull();
  const [drag, setDrag] = useState(false);
  const [view, setView] = useState<View>(null);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem("mmam:seen") === B.version;
    } catch {
      return true;
    }
  });
  const show = (v: View) => setView(view === v ? null : v);
  const openNews = () => {
    show("news");
    setSeen(true);
    try {
      localStorage.setItem("mmam:seen", B.version);
    } catch {
      /* private mode */
    }
  };
  const own = (() => {
    const d = readDatabase();
    if (!d.edits.length) return undefined;
    const n = databaseSize(d);
    return `${n.fighters + n.gyms} changed`;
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
    if (last && at && at !== "/" && !at.startsWith("/new") && !at.startsWith("/help") && !at.startsWith("/editor") && !at.startsWith("/settings")) void load(last, null);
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

  // Escape closes what the menu opened.
  useEffect(() => {
    if (!view) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"]')) setView(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [view]);

  const facts = (s: SaveMeta): { n: string; k: string }[] => {
    const p = promoOf(s);
    return [
      // (A save from before 4.1 says nothing of its fighter: nothing is said for it.)
      ...(s.mode === "manager" ? (s.clients !== undefined ? [{ n: String(s.clients), k: s.clients === 1 ? "Client" : "Clients" }] : []) : s.rec ? [{ n: s.rec, k: "Record" }, { n: placeOf(s) ?? (p ? "Unranked" : "Free"), k: [p?.short ?? "No promotion", divOf(s)?.name.toLowerCase()].filter(Boolean).join(", ") }] : []),
      { n: fmtDate(s.day, { year: false }), k: `${yearOf(s.day)}, in the game` },
      ...(levelOf(s) ? [{ n: levelOf(s)!, k: "Difficulty" }] : []),
    ];
  };
  const poster = last ? (
    <section className="ts-poster" key="last" aria-label="Your last career">
      <p className="ts-eye">Last played {ago(last.savedAt)}</p>
      <Across first={namesOf(last).first} name={namesOf(last).last} />
      <p className="ts-line">{last.line ?? "The career waits where you left it."}</p>
      <ul className="ts-edge">{facts(last).map((x) => <li key={x.k}><b>{x.n}</b><span>{x.k}</span></li>)}</ul>
    </section>
  ) : (
    <section className="ts-poster" key="first" aria-label="MMA Manager">
      <p className="ts-eye">A career in mixed martial arts, a day at a time</p>
      <Across name="MMA Manager" />
      <p className="ts-line">It starts in a sports hall with forty chairs. Where it ends depends on who you train with, what you sign, and what you say when somebody holds a microphone under your nose.</p>
      <ul className="ts-edge">{FACTS.map((x) => <li key={x.k}><b>{x.n}</b><span>{x.k}</span></li>)}</ul>
    </section>
  );
  const box = (title: string, hint: ReactNode, body: ReactNode) => (
    <section className="ts-view" key={title} aria-label={title}>
      <header><h2 className="cap">{title}</h2><span>{hint}</span><button className="btn sm" onClick={() => setView(null)}>Close</button></header>
      <div data-keep="title">{body}</div>
    </section>
  );
  const item = (label: string, act: (() => void) | string, more?: { note?: ReactNode; on?: boolean; fresh?: boolean }) => {
    const body = <><span>{label}</span>{more?.note !== undefined && <small>{more.note}</small>}{more?.fresh && <i aria-label="New" />}</>;
    const cls = more?.on ? "on" : undefined;
    return <li key={label}>{typeof act === "string" ? <a href={act} className={cls}>{body}</a> : <button onClick={act} className={cls} aria-expanded={more?.on}>{body}</button>}</li>;
  };
  const file_ = <button className="btn sm" onClick={() => file.current?.click()}>Open a save file</button>;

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
      <Cage />
      <aside className="ts-side">
        <header><Logo size={36} /><b className="ts-brand">MMA Manager</b><VersionLine /></header>
        <nav aria-label="Main menu">
          {last ? (
            <button className="go ts-play" onClick={() => void load(last.id)}><span><b>Continue</b><small>{namesOf(last).last}, {fmtDate(last.day)}</small></span>{Icons.arrow()}</button>
          ) : (
            <button className="go ts-play" onClick={() => go("/new")}><span><b>New career</b><small>A fighter, an agency or a challenge</small></span>{Icons.arrow()}</button>
          )}
          <ul className="ts-menu">
            {last && item("New career", () => go("/new"))}
            {item("Quick start", () => go("/new?quick=1"))}
            {item(saves && saves.length > 1 ? "Load a career" : "Careers and saves", () => show("careers"), { note: saves && saves.length > 1 ? saves.length : undefined, on: view === "careers" })}
            {item("Settings", "#/settings")}
            {item("Guide", "#/help")}
            {item("Editor", "#/editor", { note: own })}
            {item("The world on day one", () => show("world"), { on: view === "world" })}
            {item("What's new", openNews, { note: VERSION, on: view === "news", fresh: !seen })}
            {desktop() && item("Quit", () => desktop()?.quit())}
          </ul>
        </nav>
        <footer>
          <SoundToggle settingsHref="#/settings" />
          {canFull() && (
            <button className="ts-full" onClick={() => void toggleFull()} aria-label={full ? "Leave full screen" : "Full screen"} title={`${full ? "Leave full screen" : "Full screen"} (Alt+Enter)`}>
              {full ? Icons.unfull() : Icons.full()}
            </button>
          )}
          {canInstall && <button className="btn sm ts-install" onClick={() => void install()} title="Put the game in your Start menu: it opens in its own window and plays offline">Install the game</button>}
        </footer>
      </aside>
      <main id="main" className="ts-main">
        {saves === null ? <p className="ts-eye">Looking for your careers…</p> : view === "careers" ? box("Careers", <>Saved {desktop() ? "on this computer" : "in this browser"} as you play</>, <>{saves.length ? <Careers list={saves} load={(id) => void load(id)} refresh={refresh} /> : <p className="ts-none">No careers yet. A new one saves itself as you play; a file of one can be opened here or dropped anywhere on this page.</p>}<p className="ts-file">{file_}</p></>) : view === "news" ? box(`New in ${VERSION}`, "Since the last version", <ul className="ts-news">{WHATS_NEW.map((x) => <li key={x.h}><b>{x.h}</b>{x.t}</li>)}</ul>) : view === "world" ? box("The real world on day one", "Monday 30 November 2026", <DayOne />) : poster}
        <p className="ts-legal">An unofficial fan game, not affiliated with or endorsed by the UFC, the PFL, MVP, ONE or any promotion named. Real names are used for identification only. Rosters as they stood on {new Date(`${B.rosterDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.</p>
      </main>
      <input ref={file} type="file" accept=".json,.gz,application/json" hidden onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0])} />
      {drag && <div className="ts-drop" aria-hidden="true"><b>Drop the save file to open it</b></div>}
    </div>
  );
}
