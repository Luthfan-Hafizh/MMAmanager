// A shareable career card: the fighter's name, place, record, belts and the best of the story on one
// picture, in the game's own type. It's drawn once on a canvas: what the page shows is what's saved.

import { useEffect, useRef } from "react";
import { money, plural } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, reignShort } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { brandOf } from "../career/brand";
import { legacyText } from "../world/legacy";
import { fullName, nameLines, rankOf } from "../world/core";
import { toast } from "../state/store";
import { Panel } from "./components";

interface Card {
  first?: string;
  last: string;
  from: string;
  /** The place at the weight: "#3", "C", or the overall for somebody without one. */
  place: string;
  under: string;
  gold: boolean;
  figs: { n: string; k: string }[];
  lines: string[];
}

function cardOf(w: World, f: Fighter): Card {
  const fc = w.career.fc[f.id];
  const reigns = Object.values(w.promos).flatMap((p) => p.reigns.filter((r) => r.fighter === f.id && !r.interim));
  const belts = [...new Set(reigns.map((r) => `${reignShort(r)} ${DIVISIONS[r.div].name}`))];
  const r = rankOf(w, f);
  const earned = w.career.ledger.filter((e) => e.fighter === f.id && (e.cat === "purse" || e.cat === "bonus") && e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const name = nameLines(f);
  const lines = [
    belts.length ? `Champion: ${belts.slice(0, 2).join(", ")}` : f.status === "retired" ? "Retired" : f.promo ? `${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name}` : "Free agent",
    fc?.signature ? `The "${fc.signature.name}", ${plural(fc.signature.n, "finish", "finishes")}` : "",
    fc?.nemesis?.beaten ? `Beat the nemesis, ${w.fighters[fc.nemesis.id]?.surname ?? ""}` : "",
    `Legacy ${Math.round(f.legacy ?? 0)}: ${legacyText(f.legacy ?? 0).toLowerCase()}`,
    earned ? `Career earnings ${money(earned)}` : "",
  ].filter(Boolean);
  return {
    first: name.first,
    last: name.last,
    from: `${DIVISIONS[f.div].name} · ${countryOf(f.country).name}`,
    place: r === 0 ? "C" : r ? `#${r}` : `${ovr(f.attrs)}`,
    under: r === 0 ? "Champion" : r ? `${DIVISIONS[f.div].name} rank` : "Overall",
    gold: r === 0 || belts.length > 0,
    figs: [
      { n: `${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}`, k: "Record" },
      { n: `${f.rec.koW}`, k: "Knockouts" },
      { n: `${f.rec.subW}`, k: "Submissions" },
      { n: `${ovr(f.attrs)}`, k: "Overall" },
      { n: `${brandOf(w, f)}`, k: "Brand" },
    ],
    lines,
  };
}

const W = 1200;
const H = 630;
const FONT = '"Archivo", "Arial Narrow", Arial, sans-serif';
/** The four widths of the type (ui/css/base.css), as a canvas takes them. */
const face = (width: "name" | "row" | "text" | "bold", px: number) =>
  `${width === "name" ? "850 extra-condensed" : width === "row" ? "400 condensed" : width === "bold" ? "600" : "400"} ${px}px ${FONT}`;

function draw(cv: HTMLCanvasElement, c: Card): void {
  const g = cv.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#0c0d10";
  g.fillRect(0, 0, W, H);
  const light = g.createRadialGradient(820, -140, 0, 820, -140, 900);
  light.addColorStop(0, "#353841");
  light.addColorStop(0.72, "rgba(12, 13, 16, 0)");
  g.fillStyle = light;
  g.fillRect(0, 0, W, H);
  // The cage, seen from above.
  g.strokeStyle = "rgba(255, 255, 255, 0.07)";
  g.lineWidth = 2;
  for (const s of [430, 392]) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 8) * (2 * i + 1);
      g[i ? "lineTo" : "moveTo"](1010 + s * Math.cos(a), 300 + s * Math.sin(a));
    }
    g.closePath();
    g.stroke();
  }
  // Two corners along the foot.
  g.fillStyle = "#de1220";
  g.fillRect(0, H - 10, W / 2, 10);
  g.fillStyle = "#1f5ae0";
  g.fillRect(W / 2, H - 10, W / 2, 10);

  const X = 64;
  const write = (text: string, x: number, y: number, font: string, color: string, end = false) => {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = end ? "right" : "left";
    g.fillText(text, x, y);
    return g.measureText(text).width;
  };
  const fit = (text: string, most: number, room: number) => {
    let px = most;
    for (g.font = face("name", px); px > 60 && g.measureText(text).width > room; px -= 4) g.font = face("name", px - 4);
    return px;
  };
  write(c.from, X, 92, face("text", 26), "#b6b9c1");
  const big = fit(c.place, 230, 330);
  write(c.place, W - X, 92 + big * 0.68, face("name", big), c.gold ? "#e2b04d" : "#f5f5f2", true);
  write(c.under, W - X, 92 + big * 0.68 + 42, face("text", 26), "#b6b9c1", true);
  const last = c.last.toUpperCase();
  const px = fit(last, 176, 720);
  const top = c.first ? 158 : 118;
  if (c.first) write(c.first, X, 158, face("row", 52), "#b6b9c1");
  const base = top + 18 + px * 0.72;
  write(last, X - px * 0.032, base, face("name", px), "#f5f5f2");
  // The figures on one line, each with its words under it.
  let x = X;
  const y = base + 100;
  for (const s of c.figs) {
    const wide = write(s.n, x, y, face("name", 62), "#f5f5f2");
    const words = write(s.k, x, y + 32, face("text", 22), "#8f929b");
    x += Math.max(wide, words) + 44;
  }
  c.lines.slice(0, 4).forEach((l, i) => write(l, X, y + 92 + i * 36, face(i ? "text" : "bold", 26), i ? "#b6b9c1" : c.gold ? "#e2b04d" : "#f5f5f2"));
  write("MMA Manager", W - X, H - 44, face("bold", 24), "#8f929b", true);
}

export function CareerCard({ w, f }: { w: World; f: Fighter }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const card = cardOf(w, f);
  const key = JSON.stringify(card);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const c = JSON.parse(key) as Card;
    draw(cv, c);
    // Drawn again once the letters are there: a picture doesn't wait for them by itself.
    let on = true;
    void Promise.all((["name", "row", "text", "bold"] as const).map((x) => document.fonts?.load(face(x, 40)))).then(() => on && draw(cv, c), () => {});
    return () => {
      on = false;
    };
  }, [key]);
  const save = () => {
    const cv = ref.current;
    if (!cv) return;
    const a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = `${fullName(f)}-career.png`.replace(/\s+/g, "-");
    a.click();
  };
  const said = [`${card.figs[0].n}, ${card.figs[1].n} by knockout, ${card.figs[2].n} by submission`, ...card.lines];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${fullName(f)} (${countryOf(f.country).name})\n${said.join("\n")}\nMMA Manager`);
      toast("Copied to the clipboard.", "good");
    } catch {
      toast("The clipboard isn't available here.", "bad");
    }
  };
  return (
    <Panel title="Career card" acts={<div className="row tight"><button className="btn sm" onClick={save}>Save image</button><button className="btn sm" onClick={() => void copy()}>Copy text</button></div>}>
      <canvas ref={ref} className="career-card" width={W} height={H} role="img" aria-label={`Career card for ${fullName(f)}: ${card.place}, ${card.under.toLowerCase()}. ${said.join(". ")}`} />
    </Panel>
  );
}
