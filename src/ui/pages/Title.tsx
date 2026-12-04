import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { fmtDate } from "../../core/time";
import { REGION_IDS } from "../../data/countries";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import { compatible, deleteSave, exportWorld, importFile, listBackups, listSaves, loadBackup, loadWorld, type SaveMeta } from "../../state/persist";
import { forgetCareer, lastCareer, save, setBusy, setWorld, toast } from "../../state/store";
import { Icons, Logo } from "../icons";
import { go } from "../router";
import { confirmBox } from "../components";

const B = __BUILD__;
const PRO = PROMO_IDS.filter((id) => ["major", "league", "regional", "local"].includes(PROMOTIONS[id].tier)).length;
const AMATEUR = PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "amateur").length;

/** What changed in this version: the box on the title screen. */
const WHATS_NEW: { h: string; t: string }[] = [
  { h: "ONE Championship", t: "A third big league, mostly Asian, with its own champions, rankings and a lighter weight cut." },
  { h: "Grand Prix", t: "Eight-fighter brackets: the PFL's $1M in even years, ONE's in odd years." },
  { h: "Fight night", t: "The walkout, the crowd, the commentary booth, the towel, and robbed decisions you can appeal." },
  { h: "Your story", t: "A nemesis, a signature finish, a brand, training trips, temptations and a shareable career card." },
  { h: "New ways to play", t: "Coach a protégé, buy a promotion, take a challenge, or play a scenario from the editor." },
  { h: "Contracts on paper", t: "Every deal reads like the real thing, and you sign it at the bottom." },
];

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A number that counts up once when the page opens (still for reduced motion). */
function CountUp({ to, ms = 900, fmt = (n: number) => n.toLocaleString("en-US") }: { to: number; ms?: number; fmt?: (n: number) => string }) {
  const [n, setN] = useState(() => (reduced() ? to : 0));
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{fmt(n)}</>;
}

const savedWhen = (t: number) => {
  const mins = Math.round((Date.now() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 8 ? `${d} day${d === 1 ? "" : "s"} ago` : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** "UFC Lightweight #4", "PFL Welterweight champion", "Manager · 5 clients". */
function standing(s: SaveMeta): string | null {
  if (s.mode === "manager") return s.clients ? `${s.clients} client${s.clients === 1 ? "" : "s"}` : null;
  const promo = s.promo && s.promo in PROMOTIONS ? PROMOTIONS[s.promo as PromoId].short : null;
  const div = s.div && s.div in DIVISIONS ? DIVISIONS[s.div as DivisionId].name : null;
  if (!promo && !div) return null;
  const r = s.rank === 0 ? " champion" : s.rank ? ` #${s.rank}` : "";
  return [promo, div].filter(Boolean).join(" ") + r;
}

/** The real world the career starts in: its champions and the real cards ahead, as a slow ticker. */
function Ticker() {
  const items: [string, string, string][] = [
    ...B.ahead.map(([p, name, date, city, a, b]): [string, string, string] => [p.toUpperCase(), `${name} · ${fmtShort(date)} · ${city}:`, `${a} vs ${b}`]),
    ...B.champs.map(([p, d, who]): [string, string, string] => [p.toUpperCase(), `${DIVISIONS[d as DivisionId]?.name ?? d} champion:`, who]),
  ];
  if (!items.length) return null;
  const run = (copy: boolean): ReactNode[] => items.map(([p, t, b], i) => <span key={`${copy ? "d" : "a"}${i}`} aria-hidden={copy || undefined}><em>{p}</em> {t} <b>{b}</b></span>);
  return (
    <div className="title-ticker" aria-label="The real world on day one">
      <span className="title-ticker-h">Day one</span>
      <div className="title-ticker-track">
        <div className="title-ticker-run">{run(false)}{run(true)}</div>
      </div>
    </div>
  );
}

function fmtShort(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The cage behind the title: an octagon drawn in thin lines. */
function Cage() {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) * (2 * i + 1);
    return `${(50 + 48 * Math.cos(a)).toFixed(2)},${(50 + 48 * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  const inner = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) * (2 * i + 1);
    return `${(50 + 30 * Math.cos(a)).toFixed(2)},${(50 + 30 * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  return (
    <svg className="title-cage" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={pts} />
      <polygon points={inner} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (Math.PI / 8) * (2 * i + 1);
        return <line key={i} x1={50 + 30 * Math.cos(a)} y1={50 + 30 * Math.sin(a)} x2={50 + 48 * Math.cos(a)} y2={50 + 48 * Math.sin(a)} />;
      })}
      <circle cx="50" cy="50" r="9" />
    </svg>
  );
}

const MODES: { to: string; icon: keyof typeof Icons; h: string; t: string; primary?: boolean }[] = [
  { to: "/new", icon: "glove", h: "Fighter career", t: "Create a fighter or take over a real one, from the amateurs to a belt.", primary: true },
  { to: "/new?mode=manager", icon: "briefcase", h: "Manager", t: "Run an agency: sign clients, get them fights, take your cut." },
  { to: "/new?challenge=hardcore", icon: "alert", h: "Challenge", t: "Hardcore, the belt collector or the garage gym: a career with rules." },
  { to: "/new?quick=1", icon: "bolt", h: "Quick start", t: "A random prospect, a pro debut next. No setup, straight in." },
];

export function Title() {
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => listSaves().then(setSaves);
  const [bakFor, setBakFor] = useState<string | null>(null);
  const [baks, setBaks] = useState<SaveMeta[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [news, setNews] = useState(() => {
    try {
      return localStorage.getItem("mmam:seen") !== B.version;
    } catch {
      return true;
    }
  });
  const closeNews = () => {
    setNews(false);
    try {
      localStorage.setItem("mmam:seen", B.version);
    } catch {
      /* private mode */
    }
  };
  const showBackups = async (id: string) => {
    setMenuFor(null);
    if (bakFor === id) return setBakFor(null);
    setBaks(await listBackups(id));
    setBakFor(id);
  };
  const restore = async (b: SaveMeta) => {
    if (!(await confirmBox({ title: "Restore this backup?", body: `The career goes back to ${fmtDate(b.day)} (game date). Everything since is lost, unless you export the current save first.`, ok: "Restore", danger: true }))) return;
    setBusy("Restoring the backup…");
    try {
      const w = await loadBackup(b.backupOf!, b.slot!);
      if (!w) throw new Error("Backup not found.");
      setWorld(w);
      await save();
      go("/home");
      toast(`Restored to ${fmtDate(w.day)}.`, "good");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => {
    document.title = "MMA Manager";
    void refresh();
    // A reload on one of the game's pages (#/fighter/..., #/fightnight) picks the career it
    // belongs to up again, on that page; the bare address and #/ still open the title screen.
    const at = window.location.hash.replace(/^#/, "");
    const last = lastCareer();
    if (last && at && at !== "/" && !at.startsWith("/new") && !at.startsWith("/help")) void load(last, null);
  }, []);
  // The "⋯" menu closes on any click outside it, and on Escape.
  useEffect(() => {
    if (!menuFor) return;
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.target instanceof Element && e.target.closest(".save-menu")) return;
      setMenuFor(null);
    };
    document.addEventListener("click", off);
    document.addEventListener("keydown", off);
    return () => {
      document.removeEventListener("click", off);
      document.removeEventListener("keydown", off);
    };
  }, [menuFor]);
  const load = async (id: string, to: string | null = "/home") => {
    setBusy("Loading the career…");
    try {
      const w = await loadWorld(id);
      if (!w) {
        if (to === null) {
          forgetCareer(id);
          return;
        }
        throw new Error("Save not found.");
      }
      setWorld(w);
      if (to) go(to);
    } catch (e) {
      toast(String((e as Error).message), "bad");
    } finally {
      setBusy(null);
    }
  };
  const onImport = async (f: File) => {
    try {
      const w = await importFile(f);
      setWorld(w);
      go("/home");
      toast("Career imported.", "good");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    }
  };
  const last = saves?.find((s) => compatible(s)) ?? null;
  // Enter on the title screen carries on the last career.
  useEffect(() => {
    if (!last) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("button, a, input, textarea, select, [role=dialog]"))) return;
      e.preventDefault();
      void load(last.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [last?.id]);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void onImport(f);
  };

  const exportSave = async (s: SaveMeta) => {
    setMenuFor(null);
    const w = await loadWorld(s.id);
    if (w) exportWorld(w);
  };
  const remove = async (s: SaveMeta) => {
    setMenuFor(null);
    if (!(await confirmBox({ title: "Delete this career?", body: `The career of ${s.who} is deleted for good. Export it first to keep a copy.`, ok: "Delete", danger: true }))) return;
    await deleteSave(s.id);
    forgetCareer(s.id);
    void refresh();
  };

  // The last career, first thing on the screen: beside the title on a wide screen, under it on a phone.
  const continueCard = (s: SaveMeta, where: "wide" | "narrow") => (
    <button className={`title-continue ${where}`} onClick={() => load(s.id)}>
      <span className="label">Carry on{where === "wide" ? " · press Enter" : ""}</span>
      <span className="title-continue-who">{s.who}</span>
      <span className="title-continue-meta">{[s.mode === "manager" ? "Manager" : s.rec, standing(s), fmtDate(s.day)].filter(Boolean).join(" · ")}</span>
      <span className="title-continue-go">Continue {Icons.arrow()}</span>
    </button>
  );
  const row = (s: SaveMeta) => {
    const st = standing(s);
    return (
      <div className="save-row" key={s.id}>
        <div className="save-who">
          <div className="disp up ellip" style={{ fontSize: 20 }}>{s.who}</div>
          <div className="save-meta">
            <span className="save-mode">{s.mode === "manager" ? "Manager" : "Fighter"}</span>
            {s.rec && <span>{s.rec}</span>}
            {st && <span>{st}</span>}
            <span>{fmtDate(s.day)}</span>
            <span className="save-when">saved {savedWhen(s.savedAt)}</span>
          </div>
        </div>
        {compatible(s) ? (
          <button className="btn primary sm" onClick={() => load(s.id)}>Continue</button>
        ) : (
          <span className="badge bad" title="Saved by a version too old to load">Old version</span>
        )}
        <div className="save-menu">
          <button className="btn sm icon-btn" aria-label={`More for ${s.who}`} aria-haspopup="menu" aria-expanded={menuFor === s.id} onClick={() => setMenuFor(menuFor === s.id ? null : s.id)}>⋯</button>
          {menuFor === s.id && (
            <div className="save-pop" role="menu">
              <button role="menuitem" onClick={() => void showBackups(s.id)}>{bakFor === s.id ? "Hide backups" : "Backups"}</button>
              <button role="menuitem" onClick={() => void exportSave(s)}>Export the save</button>
              <button role="menuitem" className="danger" onClick={() => void remove(s)}>Delete…</button>
            </div>
          )}
        </div>
        {bakFor === s.id && (
          <div className="save-baks">
            {baks.length === 0 ? (
              <span className="small" style={{ color: "var(--band-ink-3)" }}>No backups yet: one is kept each month of game time, the last three.</span>
            ) : (
              baks.map((b) => (
                <div key={b.slot} className="save-bak">
                  <span>{fmtDate(b.day)} <span style={{ color: "var(--band-ink-3)" }}>· saved {savedWhen(b.savedAt)}</span></span>
                  <button className="btn sm" onClick={() => void restore(b)}>Restore</button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`title-screen${drag ? " dragging" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={onDrop}
    >
      <Cage />
      <div className="title-wrap">
        <div className="title-hero">
          <div className="title-top">
            <Logo size={40} />
            <span className="label">Version {B.version.replace(/\.0$/, "")} · updated {fmtShort(B.date)} {B.date.slice(0, 4)}</span>
            <a className="title-link" href="#/help">{Icons.help()} How to play</a>
          </div>
          <h1>
            MMA
            <span>Manager</span>
          </h1>
          {last && continueCard(last, "narrow")}
          <p className="lede">
            Take a fighter from the amateur circuit to a UFC belt, run a management stable, coach a protégé or buy a promotion. The real UFC, PFL and ONE, an engine tuned to the UFC's own numbers, and camps, cuts and contracts that work the way the sport does.
          </p>
          <div className="title-facts">
            <div><b><CountUp to={B.roster} /></b><span>Real UFC and PFL fighters</span></div>
            <div><b><CountUp to={PRO} ms={700} /></b><span>Pro promotions in {REGION_IDS.length} regions, {AMATEUR} amateur circuits</span></div>
            <div><b>30 / 19 / 50</b><span>KO, sub and decision %, as in the UFC</span></div>
          </div>
          {news && (
            <div className="title-news">
              <div className="title-news-h">
                <span className="label">What's new in {B.version.replace(/\.0$/, "")}</span>
                <button className="title-news-x" onClick={closeNews} aria-label="Hide what's new">{Icons.x()}</button>
              </div>
              <ul>
                {WHATS_NEW.map((x) => <li key={x.h}><b>{x.h}.</b> {x.t}</li>)}
              </ul>
            </div>
          )}
        </div>
        <div className="title-side stack">
          {last && continueCard(last, "wide")}
          <div className="panel">
            <div className="panel-h"><h3>{last ? "Start another" : "Play"}</h3></div>
            <div className="panel-b">
              <div className="title-modes">
                {MODES.map((m) => (
                  <button key={m.to} className={`title-mode${m.primary && !last ? " primary" : ""}`} onClick={() => go(m.to)}>
                    <span className="title-mode-i">{Icons[m.icon]()}</span>
                    <span className="title-mode-h">{m.h}</span>
                    <span className="title-mode-t">{m.t}</span>
                  </button>
                ))}
              </div>
              <button className="btn title-import" onClick={() => file.current?.click()}>Import a save file <span>or drop it anywhere here</span></button>
              <input ref={file} type="file" accept=".json,.gz,application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            </div>
          </div>
          {saves === null ? (
            <div className="panel"><div className="empty">Looking for saves…</div></div>
          ) : saves.length > 0 ? (
            <div className="panel">
              <div className="panel-h"><h3>Saved careers</h3><span className="hint">{saves.length}</span></div>
              {saves.map(row)}
            </div>
          ) : (
            <p className="title-first">Your career saves itself in this browser as you play. Export it from the menu to keep a copy or move it to another device.</p>
          )}
          <p className="tiny title-legal">
            An unofficial fan game, not affiliated with or endorsed by the UFC, the PFL, ONE or any promotion named. Real names are used for identification only.
          </p>
        </div>
      </div>
      <Ticker />
      {drag && (
        <div className="title-drop" aria-hidden="true">
          <div>{Icons.contract()} Drop the save file to load it</div>
        </div>
      )}
    </div>
  );
}
