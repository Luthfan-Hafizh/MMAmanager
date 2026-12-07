// The opening screen, built like a fight poster: the name across the top, the way in right under
// it, the last career as the main event on the right, and the real world's cards running along
// the bottom like a broadcast ticker.

import { DIFFICULTY_NAMES, type Difficulty } from "../../career/difficulty";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent as ReactKey } from "react";
import { createPortal } from "react-dom";
import { fmtDate } from "../../core/time";
import { REGION_IDS } from "../../data/countries";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import { compatible, deleteSave, exportWorld, importFile, listBackups, listCopies, listSaves, loadPoint, loadWorld, type SaveMeta } from "../../state/persist";
import { install, useCanInstall } from "../../state/app";
import { canFull, toggleFull, useFull } from "../../state/screen";
import { desktop } from "../../state/desktop";
import { databaseSize, readDatabase } from "../../state/database";
import { openEditor } from "../../state/store";
import { forgetCareer, lastCareer, save, setBusy, setWorld, toast } from "../../state/store";
import { Icons, Logo } from "../icons";
import { go } from "../router";
import { chooseBox, confirmBox } from "../components";
import { VersionLine } from "../Update";
import { SoundToggle } from "../Sound";
import { pushMusic } from "../../state/sound";

const B = __BUILD__;
const VERSION = B.version.replace(/\.0$/, "");
const PRO = PROMO_IDS.filter((id) => ["major", "league", "regional", "local"].includes(PROMOTIONS[id].tier)).length;
const AMATEUR = PROMO_IDS.filter((id) => PROMOTIONS[id].tier === "amateur").length;

/** What changed in this version. */
const WHATS_NEW: { h: string; t: string }[] = [
  { h: "Events with a story", t: "Every unexpected event says why it's happening now, shows where you stand and what your team thinks, and keeps what changed. Some come back weeks later, and the fighter page keeps the story." },
  { h: "More to ask for", t: "On a short-notice call: a main-card spot, a guaranteed bonus or travel paid. A new opponent's camp may ask you for a catchweight." },
  { h: "Your prime, drawn", t: "The fighter page shows the career's shape against an ordinary fighter of the division, and who develops early." },
  { h: "Coaches and trips", t: "A coach who specialises in your style teaches it faster; the world-class pick who they work with. Trips build styles too, and tire you out." },
  { h: "Early developers", t: "Some arrive early, like Ian Garry: pick it for your fighter, or meet them in the world. The heavier men last longer." },
  { h: "Trips that change you", t: "Thailand, Amsterdam, Dagestan or Rio: each leaves its mark on the stats and a technique. Plus the complete nak muay style." },
  { h: "Techniques from training", t: "The jab, the double leg, the guillotine: every technique grows from the sessions that use it, the style's own moves fastest. One extra focus is optional." },
  { h: "Short-notice deals", t: "Asked to step in? Ask for more money, a catchweight or a ranked fight next. Save a card and the promotion owes you one." },
  { h: "Two new styles", t: "The top-pressure smotherer who holds you down, and the Greco-Roman body-lock wrestler on the fence." },
  { h: "Build your fighter", t: "Your styles shape the stats, points move between attributes, and you can start years ahead of your record." },
  { h: "Born with it", t: "The chin, power and the frame come mostly from birth, not the level; neck work and strength training still build them." },
  { h: "Game plans that win fights", t: "Opponents have habits: find them on tape, build the plan for them, and get a grade after." },
  { h: "Four difficulties", t: "Easy runs the corner for you; Hard and Very hard make you scout. Very hard shows ranges, not numbers." },
  { h: "A new look", t: "The fight poster across the game: a sidebar, poster bands, Ctrl+K to jump anywhere, a tab bar on phones." },
  { h: "ONE Championship", t: "A third big league, mostly Asian, with its own champions and rankings." },
  { h: "Grand Prix", t: "Eight-fighter brackets: the PFL's $1M in even years, ONE's in odd years." },
  { h: "Fight night", t: "The walkout, the crowd, the booth, the towel, and robbed decisions to appeal." },
  { h: "Your story", t: "A nemesis, a signature finish, a brand, trips abroad and a career card to share." },
  { h: "New ways to play", t: "Coach a protégé, buy a promotion, take a challenge, play a scenario." },
  { h: "Contracts on paper", t: "Every deal reads like the real thing, signed in each fighter's own hand." },
];

const PATHS: { to: string; icon: keyof typeof Icons; h: string; t: string }[] = [
  { to: "/new", icon: "glove", h: "Fighter", t: "Create a fighter or take over a real one. Amateurs to a belt." },
  { to: "/new?mode=manager", icon: "briefcase", h: "Manager", t: "Run an agency: sign clients, get them fights, take your cut." },
  { to: "/new?challenge=hardcore", icon: "alert", h: "Challenge", t: "Hardcore, the belt collector or the garage gym." },
];

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function CountUp({ to, ms = 1000 }: { to: number; ms?: number }) {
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
  return <>{n.toLocaleString("en-US")}</>;
}

const ago = (t: number) => {
  const mins = Math.round((Date.now() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 8 ? `${d} day${d === 1 ? "" : "s"} ago` : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const promoOf = (s: SaveMeta) => (s.promo && s.promo in PROMOTIONS ? PROMOTIONS[s.promo as PromoId] : null);
const divOf = (s: SaveMeta) => (s.div && s.div in DIVISIONS ? DIVISIONS[s.div as DivisionId] : null);
const rankWord = (s: SaveMeta) => (s.rank === 0 ? "Champion" : s.rank ? `#${s.rank}` : null);

/** The cage behind it all: an octagon in thin lines, turning very slowly. */
function Cage() {
  const ring = (r: number) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (Math.PI / 8) * (2 * i + 1);
      return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
    }).join(" ");
  return (
    <svg className="ts-cage" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={ring(48)} />
      <polygon points={ring(44)} className="thin" />
      <polygon points={ring(28)} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (Math.PI / 8) * (2 * i + 1);
        return <line key={i} x1={50 + 28 * Math.cos(a)} y1={50 + 28 * Math.sin(a)} x2={50 + 48 * Math.cos(a)} y2={50 + 48 * Math.sin(a)} />;
      })}
      <circle cx="50" cy="50" r="8" className="red" />
    </svg>
  );
}

/** The real world on day one: the cards ahead and the champions, as a broadcast ticker. */
function Ticker() {
  const items: [string, string, string][] = [
    ...B.ahead.map(([p, name, date, city, a, b]): [string, string, string] => [p.toUpperCase(), `${name} · ${shortDate(date)} · ${city}`, `${a} vs ${b}`]),
    ...B.champs.map(([p, d, who]): [string, string, string] => [p.toUpperCase(), `${DIVISIONS[d as DivisionId]?.name ?? d} champion`, who]),
  ];
  if (!items.length) return null;
  const run = (copy: boolean) =>
    items.map(([p, t, b], i) => (
      <span key={`${copy ? "b" : "a"}${i}`} className="ts-tick" aria-hidden={copy || undefined}>
        <em>{p}</em>{t} <b>{b}</b>
      </span>
    ));
  return (
    <div className="ts-ticker" aria-label="The real world on day one">
      <span className="ts-ticker-h"><i />Day one</span>
      <div className="ts-ticker-track">
        <div className="ts-ticker-run">{run(false)}{run(true)}</div>
      </div>
    </div>
  );
}

export function Title() {
  // The title screen's music (it starts with the first click: browsers wait for one).
  useEffect(() => pushMusic("title"), []);
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => listSaves().then(setSaves);
  const [bakFor, setBakFor] = useState<string | null>(null);
  const [baks, setBaks] = useState<SaveMeta[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const canInstall = useCanInstall();
  const dbLine = (() => {
    const d = readDatabase();
    if (!d.edits.length) return "Your database: change real fighters and gyms for new careers";
    const n = databaseSize(d);
    return `My database: ${n.fighters} fighter${n.fighters === 1 ? "" : "s"}, ${n.gyms} gym${n.gyms === 1 ? "" : "s"} changed`;
  })();
  const full = useFull();
  // The row menu floats over the page, held to its button: the list scrolls, the menu is not cut.
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openMenu = (id: string, btn: HTMLElement) => {
    if (menuFor === id) return setMenuFor(null);
    const r = btn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const up = vh - r.bottom < 230;
    setMenuAt({ x: Math.max(8, vw - r.right), y: up ? vh - r.top + 4 : r.bottom + 4, up });
    setMenuFor(id);
  };
  const [drag, setDrag] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem("mmam:seen") === B.version;
    } catch {
      return true;
    }
  });
  const openNews = () => {
    setNewsOpen((o) => !o);
    if (!seen) {
      setSeen(true);
      try {
        localStorage.setItem("mmam:seen", B.version);
      } catch {
        /* private mode */
      }
    }
  };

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
  useEffect(() => {
    document.title = "MMA Manager";
    void refresh();
    // A reload on one of the game's pages (#/fighter/..., #/fightnight) picks the career it
    // belongs to up again, on that page; the bare address and #/ still open this screen.
    const at = window.location.hash.replace(/^#/, "");
    const last = lastCareer();
    if (last && at && at !== "/" && !at.startsWith("/new") && !at.startsWith("/help") && !at.startsWith("/editor")) void load(last, null);
  }, []);

  // Menus and the what's-new card close on a click elsewhere, and on Escape.
  useEffect(() => {
    if (!menuFor && !newsOpen) return;
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (!(e instanceof KeyboardEvent) && e.target instanceof Element && e.target.closest(".ts-dots, .ts-menu-pop, .ts-news, .ts-news-btn")) return;
      if (e instanceof KeyboardEvent && menuFor) document.querySelector<HTMLElement>(`.ts-dots[data-id="${menuFor}"]`)?.focus();
      setMenuFor(null);
      setNewsOpen(false);
    };
    // A menu held to a row can't follow it as the page or the list scrolls: it closes instead.
    const gone = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      setMenuFor(null);
    };
    document.addEventListener("click", off);
    document.addEventListener("keydown", off);
    if (menuFor) {
      window.addEventListener("scroll", gone, true);
      window.addEventListener("resize", gone);
    }
    return () => {
      document.removeEventListener("click", off);
      document.removeEventListener("keydown", off);
      window.removeEventListener("scroll", gone, true);
      window.removeEventListener("resize", gone);
    };
  }, [menuFor, newsOpen]);

  // The first item takes the focus when the menu opens; the arrows move along it.
  useLayoutEffect(() => {
    if (menuFor) menuRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [menuFor]);
  const menuKeys = (e: ReactKey<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? -1 : null;
    if (to === null) {
      if (e.key === "Tab") setMenuFor(null);
      return;
    }
    e.preventDefault();
    items[(to + items.length) % items.length]?.focus();
  };

  const last = saves?.find((s) => compatible(s)) ?? null;
  // Enter carries on the last career.
  useEffect(() => {
    if (!last) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && t.closest("button, a, input, textarea, select, [role=dialog]")) return;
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
  const showBackups = async (id: string) => {
    setMenuFor(null);
    if (bakFor === id) return setBakFor(null);
    setBaks([...(await listCopies(id)), ...(await listBackups(id))]);
    setBakFor(id);
  };
  const restore = async (b: SaveMeta) => {
    if (!(await confirmBox({ title: b.label ? `Load "${b.label}"?` : "Restore this backup?", body: `The career goes back to ${fmtDate(b.day)} (game date). Everything since is lost, unless you save a copy or export the current save first.`, ok: b.label ? "Load it" : "Restore", danger: true }))) return;
    setBusy(b.label ? "Loading the copy…" : "Restoring the backup…");
    try {
      const w = await loadPoint(b);
      if (!w) throw new Error("That save isn't there any more.");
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
  const editWorld = async (s: SaveMeta) => {
    setMenuFor(null);
    if (!compatible(s)) return toast("Saved by a version too old to load.", "bad");
    setBusy("Opening the editor…");
    try {
      const w = await loadWorld(s.id);
      if (!w) throw new Error("Career not found.");
      openEditor(w, "career");
      go("/editor");
    } catch (e) {
      toast(String((e as Error).message), "bad");
    } finally {
      setBusy(null);
    }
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
    if (bakFor === s.id) setBakFor(null);
    void refresh();
  };

  /** The last career as the main event: the name big, the record, where it stands. */
  const poster = (s: SaveMeta) => {
    const p = promoOf(s);
    const d = divOf(s);
    const rk = rankWord(s);
    return (
      <button className="ts-poster" onClick={() => load(s.id)}>
        <span className="ts-poster-top">
          <span className="ts-kicker">Main event · carry on{s.diff && s.diff !== "normal" ? ` · ${DIFFICULTY_NAMES[s.diff as Difficulty] ?? s.diff}` : ""}</span>
          <kbd>Enter</kbd>
        </span>
        <span className="ts-poster-name">{s.who}</span>
        <span className="ts-poster-tape">
          {s.mode === "manager" ? (
            <span><b>{s.clients ?? "—"}</b><small>Clients</small></span>
          ) : (
            <span><b>{s.rec ?? "—"}</b><small>Record</small></span>
          )}
          <span><b>{rk ?? (p ? "—" : "Amateur")}</b><small>{d ? d.name : "Standing"}</small></span>
          <span><b>{p ? p.short : s.mode === "manager" ? "Agency" : "—"}</b><small>{s.mode === "manager" ? "Manager" : "Promotion"}</small></span>
        </span>
        <span className="ts-poster-foot">
          <span>{fmtDate(s.day)} · saved {ago(s.savedAt)}</span>
          <span className="ts-poster-go">Continue {Icons.arrow()}</span>
        </span>
      </button>
    );
  };

  const row = (s: SaveMeta) => {
    const p = promoOf(s);
    const rk = rankWord(s);
    const ok = compatible(s);
    return (
      <li className={`ts-save${s.id === last?.id ? " is-last" : ""}`} key={s.id}>
        <button className="ts-save-main" onClick={() => ok && load(s.id)} disabled={!ok} title={ok ? `Continue ${s.who}` : "Saved by a version too old to load"}>
          <span className="ts-save-mode">{s.mode === "manager" ? "MGR" : "FTR"}</span>
          <span className="ts-save-who">
            <b>{s.who}</b>
            <small>{[s.rec, p && `${p.short}${rk ? ` ${rk}` : ""}`, s.diff && s.diff !== "normal" ? DIFFICULTY_NAMES[s.diff as Difficulty] : null, fmtDate(s.day)].filter(Boolean).join(" · ")}{!ok && " · old version"}</small>
          </span>
          <span className="ts-save-when">{ago(s.savedAt)}</span>
        </button>
        <div className="ts-menu">
          <button className="ts-dots" data-id={s.id} aria-label={`More for ${s.who}`} aria-haspopup="menu" aria-expanded={menuFor === s.id} onClick={(e) => openMenu(s.id, e.currentTarget)}>⋯</button>
          {menuFor === s.id && menuAt && createPortal(
            <div ref={menuRef} className={`ts-menu-pop${menuAt.up ? " is-up" : ""}`} role="menu" aria-label={s.who} onKeyDown={menuKeys}
              style={{ right: menuAt.x, ...(menuAt.up ? { bottom: menuAt.y } : { top: menuAt.y }) }}>
              <span className="ts-menu-h">{s.who}</span>
              <button role="menuitem" onClick={() => void showBackups(s.id)}>{Icons.calendar()}<span>{bakFor === s.id ? "Hide saves" : "Saves and backups"}<small>Your copies, and the last three months</small></span></button>
              <button role="menuitem" onClick={() => void editWorld(s)}>{Icons.pen()}<span>Edit this world<small>Fighters and gyms, without playing</small></span></button>
              <button role="menuitem" onClick={() => void exportSave(s)}>{Icons.contract()}<span>Export the save<small>A file to keep or move</small></span></button>
              <hr />
              <button role="menuitem" className="danger" onClick={() => void remove(s)}>{Icons.x()}<span>Delete…<small>For good, after a check</small></span></button>
            </div>,
            document.body,
          )}
        </div>
        {bakFor === s.id && (
          <div className="ts-baks">
            {baks.length === 0 ? (
              <span>No backups yet: one is kept each month of game time, the last three. Copies of your own are saved from Settings, Saves.</span>
            ) : (
              baks.map((b) => (
                <div key={b.key ?? `bak${b.slot}`} className="ts-bak">
                  <span>{b.label ? <b>{b.label}</b> : "Monthly backup"} · {fmtDate(b.day)} <small>· saved {ago(b.savedAt)}</small></span>
                  <button className="ts-link" onClick={() => void restore(b)}>{b.label ? "Load" : "Restore"}</button>
                </div>
              ))
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div
      className={`ts${drag ? " is-drag" : ""}`}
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
      <div className="ts-bg" aria-hidden="true">
        <Cage />
        <div className="ts-glow" />
        <div className="ts-grain" />
      </div>

      <header className="ts-top">
        <span className="ts-brand"><Logo size={34} /><span>MMA Manager</span></span>
        <VersionLine />
        <nav className="ts-nav">
          <button className={`ts-news-btn${seen ? "" : " fresh"}`} onClick={openNews} aria-expanded={newsOpen}>
            What's new{!seen && <i aria-label="new" />}
          </button>
          <SoundToggle className="ts-snd" />
          <a href="#/help">{Icons.help()} How to play</a>
          {canFull() && (
            <button className="ts-full" onClick={() => void toggleFull()} aria-label={full ? "Leave full screen" : "Full screen"} title={`${full ? "Leave full screen" : "Full screen"} (Alt+Enter)`}>
              {full ? Icons.unfull() : Icons.full()}
            </button>
          )}
          {desktop() && (
            <button className="ts-full" onClick={() => desktop()?.quit()} aria-label="Quit to desktop" title="Quit to desktop">
              {Icons.x()}
            </button>
          )}
          {canInstall && (
            <button className="ts-install" onClick={() => void install()} title="Put the game in your Start menu: it opens in its own window and plays offline">
              {Icons.down()} Install<span className="ts-install-more"> the game</span>
            </button>
          )}
        </nav>
        {newsOpen && (
          <div className="ts-news" role="dialog" aria-label={`What's new in ${VERSION}`}>
            <div className="ts-kicker">New in {VERSION}</div>
            <ul>
              {WHATS_NEW.map((x) => <li key={x.h}><b>{x.h}</b>{x.t}</li>)}
            </ul>
          </div>
        )}
      </header>

      <main className="ts-main">
        <section className="ts-hero">
          <p className="ts-eyebrow"><span />The MMA career and management sim</p>
          <h1 className="ts-title">
            <span className="ts-solid">MMA</span>
            <span className="ts-outline">Manager</span>
          </h1>
          <p className="ts-lede">
            From the amateur circuit to a UFC belt, or a stable of champions. The real UFC, PFL and ONE, an engine tuned to the UFC's own numbers, and camps, cuts and contracts that work the way the sport does.
          </p>
          <div className="ts-ctas">
            <button className="ts-btn primary" onClick={() => go("/new")}>New career {Icons.arrow()}</button>
            <button className="ts-btn" onClick={() => go("/new?quick=1")}>{Icons.bolt()} Quick start</button>
            <button className="ts-btn ghost" onClick={() => file.current?.click()}>Import a save</button>
            <input ref={file} type="file" accept=".json,.gz,application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
          </div>
          <div className="ts-more">
            <a className="ts-more-a" href="#/help">
              <span className="ts-more-i">{Icons.book()}</span>
              <span><b>How to play</b><small>Read before your first fight: the essentials in two minutes</small></span>
            </a>
            <a className="ts-more-a" href="#/editor">
              <span className="ts-more-i">{Icons.pen()}</span>
              <span><b>Editor</b><small>{dbLine}</small></span>
            </a>
          </div>
          <dl className="ts-stats">
            <div><dt>Real UFC and PFL fighters</dt><dd><CountUp to={B.roster} /></dd></div>
            <div><dt>Pro promotions, {REGION_IDS.length} regions</dt><dd><CountUp to={PRO} ms={700} /><small>+{AMATEUR} amateur</small></dd></div>
            <div><dt>KO / sub / decision %, as in the UFC</dt><dd>30<i>/</i>19<i>/</i>50</dd></div>
          </dl>
        </section>

        <aside className="ts-side">
          {saves === null ? (
            <div className="ts-card ts-wait">Looking for saves…</div>
          ) : last ? (
            poster(last)
          ) : (
            <div className="ts-card ts-paths">
              <div className="ts-card-h"><span className="ts-kicker">Pick your path</span></div>
              {PATHS.map((x) => (
                <button key={x.to} className="ts-path" onClick={() => go(x.to)}>
                  <span className="ts-path-i">{Icons[x.icon]()}</span>
                  <span><b>{x.h}</b><small>{x.t}</small></span>
                  <span className="ts-path-go">{Icons.arrow()}</span>
                </button>
              ))}
              <p className="ts-note">Your career saves itself in this browser as you play. Export it from the menu to keep a copy.</p>
            </div>
          )}
          {saves && saves.length > 0 && (
            <div className="ts-card">
              <div className="ts-card-h">
                <span className="ts-kicker">Your careers</span>
                <span className="ts-count">{saves.length}</span>
              </div>
              <ul className="ts-saves">{saves.map(row)}</ul>
              <div className="ts-card-f">
                <button className="ts-link" onClick={() => go("/new?mode=manager")}>New agency</button>
                <button className="ts-link" onClick={() => go("/new?challenge=hardcore")}>A challenge run</button>
                <span>Drop a save file anywhere to import it</span>
              </div>
            </div>
          )}
          <p className="ts-legal">An unofficial fan game, not affiliated with or endorsed by the UFC, the PFL, ONE or any promotion named. Real names are used for identification only.</p>
        </aside>
      </main>

      <Ticker />

      {drag && (
        <div className="ts-drop" aria-hidden="true">
          <div>{Icons.contract()}<span>Drop the save file to load it</span></div>
        </div>
      )}
    </div>
  );
}
