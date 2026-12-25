// Legacy: the greatest of all time, the Hall of Fame, the awards, the record book, the statistics
// leaders, the amateur honours and the sport's history. Each tab opens with its own answer on the
// stage (ui/legacy/, ui/history.tsx).

import { useWorld } from "../../state/store";
import { Tabs } from "../components";
import { History } from "../history";
import { Awards } from "../legacy/awards";
import { Goat } from "../legacy/goat";
import { Hall } from "../legacy/hall";
import { AmateurHonours } from "../legacy/honours";
import { Leaders } from "../legacy/leaders";
import { Records } from "../legacy/records";
import { go } from "../router";

type Tab = "goat" | "hof" | "awards" | "records" | "stats" | "amateur" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "goat", label: "Greatest of all time" },
  { id: "hof", label: "Hall of Fame" },
  { id: "awards", label: "Awards" },
  { id: "records", label: "Records" },
  { id: "stats", label: "Statistics" },
  { id: "amateur", label: "Amateur" },
  { id: "history", label: "History" },
];

export function Legacy({ tab, promo }: { tab?: string; promo?: string }) {
  const w = useWorld();
  const t: Tab = TABS.find((x) => x.id === tab)?.id ?? "goat";
  const tabs = <Tabs<Tab> value={t} onChange={(x) => go(`/legacy${x === "goat" ? "" : `/${x}`}`, { keepScroll: true })} tabs={TABS} />;
  if (t === "hof") return <Hall w={w} tabs={tabs} />;
  if (t === "awards") return <Awards w={w} tabs={tabs} />;
  if (t === "records") return <Records w={w} promo={promo} tabs={tabs} />;
  if (t === "stats") return <Leaders w={w} promo={promo} tabs={tabs} />;
  if (t === "amateur") return <AmateurHonours w={w} tabs={tabs} />;
  if (t === "history") return <History w={w} tabs={tabs} />;
  return <Goat w={w} tabs={tabs} />;
}
