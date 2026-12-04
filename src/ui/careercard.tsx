// A shareable career card: the fighter's name, record, belts and the best of the story on one
// image, drawn in the page and saved as a PNG (or copied as text) for posting anywhere.

import { useRef } from "react";
import { money } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { brandOf } from "../career/brand";
import { legacyText } from "../world/legacy";
import { fullName, rankOf } from "../world/core";
import { toast } from "../state/store";
import { Panel } from "./components";

function cardFacts(w: World, f: Fighter) {
  const fc = w.career.fc[f.id];
  const reigns = Object.values(w.promos).flatMap((p) => p.reigns.filter((r) => r.fighter === f.id && !r.interim));
  const belts = [...new Set(reigns.map((r) => `${PROMOTIONS[r.promo].short} ${DIVISIONS[r.div].name}`))];
  const r = rankOf(w, f);
  const earned = w.career.ledger.filter((e) => e.fighter === f.id && (e.cat === "purse" || e.cat === "bonus") && e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const lines: string[] = [];
  lines.push(`${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""} · ${f.rec.koW} KO · ${f.rec.subW} SUB`);
  lines.push(belts.length ? `Champion: ${belts.slice(0, 2).join(", ")}` : f.status === "retired" ? "Retired" : f.promo ? `${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name}${r === 0 ? " champion" : r ? ` · #${r}` : ""}` : "Free agent");
  if (fc?.signature) lines.push(`The "${fc.signature.name}" · ${fc.signature.n} finishes`);
  if (fc?.nemesis?.beaten) lines.push(`Beat the nemesis, ${w.fighters[fc.nemesis.id]?.surname ?? ""}`);
  lines.push(`Legacy ${Math.round(f.legacy ?? 0)} · ${legacyText(f.legacy ?? 0)}`);
  if (earned) lines.push(`Career earnings ${money(earned)}`);
  return { lines, brand: brandOf(w, f) };
}

export function CareerCard({ w, f }: { w: World; f: Fighter }) {
  const ref = useRef<SVGSVGElement>(null);
  const { lines, brand } = cardFacts(w, f);
  const c = countryOf(f.country);
  const save = () => {
    const svg = ref.current;
    if (!svg) return;
    const data = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = 1200;
      cv.height = 630;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 1200, 630);
      const a = document.createElement("a");
      a.href = cv.toDataURL("image/png");
      a.download = `${f.first}-${f.surname}-career.png`.replace(/\s+/g, "-");
      a.click();
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
  };
  const copy = async () => {
    const text = `${fullName(f)} (${c.name})\n${lines.join("\n")}\nMMA Manager`;
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied to the clipboard.", "good");
    } catch {
      toast("The clipboard isn't available here.", "bad");
    }
  };
  return (
    <Panel title="Career card" acts={<div className="row tight"><button className="btn sm" onClick={save}>Save image</button><button className="btn sm" onClick={() => void copy()}>Copy text</button></div>}>
      <svg ref={ref} className="career-card" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`Career card for ${fullName(f)}`}>
        <rect width="1200" height="630" fill="#121212" />
        <rect x="0" y="0" width="18" height="630" fill="#d2201f" />
        <text x="70" y="120" fill="#c8962e" fontFamily="Arial, sans-serif" fontSize="30" fontWeight="700" letterSpacing="6">{c.name.toUpperCase()} · {DIVISIONS[f.div].name.toUpperCase()}</text>
        <text x="70" y="215" fill="#f4f3f0" fontFamily="Arial Narrow, Arial, sans-serif" fontSize="92" fontWeight="800">{f.first.toUpperCase()}</text>
        <text x="70" y="305" fill="#f4f3f0" fontFamily="Arial Narrow, Arial, sans-serif" fontSize="92" fontWeight="800">{f.surname.toUpperCase()}</text>
        {lines.map((l, i) => (
          <text key={i} x="70" y={375 + i * 42} fill={i === 0 ? "#f4f3f0" : "#bdbab3"} fontFamily="Arial, sans-serif" fontSize={i === 0 ? 34 : 28} fontWeight={i === 0 ? 700 : 400}>{l}</text>
        ))}
        <text x="1130" y="120" fill="#f4f3f0" textAnchor="end" fontFamily="Arial Narrow, Arial, sans-serif" fontSize="120" fontWeight="800">{ovr(f.attrs)}</text>
        <text x="1130" y="160" fill="#bdbab3" textAnchor="end" fontFamily="Arial, sans-serif" fontSize="24" letterSpacing="4">OVERALL</text>
        <text x="1130" y="250" fill="#c8962e" textAnchor="end" fontFamily="Arial Narrow, Arial, sans-serif" fontSize="64" fontWeight="800">{brand}</text>
        <text x="1130" y="285" fill="#bdbab3" textAnchor="end" fontFamily="Arial, sans-serif" fontSize="24" letterSpacing="4">BRAND</text>
        <text x="1130" y="600" fill="#6d6a64" textAnchor="end" fontFamily="Arial, sans-serif" fontSize="22" letterSpacing="4">MMA MANAGER</text>
      </svg>
    </Panel>
  );
}
