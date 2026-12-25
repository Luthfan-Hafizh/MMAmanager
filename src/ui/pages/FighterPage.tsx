// A fighter's page: the stage (fighter/stage.tsx), and under its tabs one part at a time. The tab is
// in the address (/fighter/<id>/stats), so a link opens it and Back comes back to it; another
// fighter's page opens on the overview.

import { useWorld } from "../../state/store";
import { Band } from "../art";
import { Tabs } from "../components";
import { Fights } from "../fighter/fights";
import { hasLegacy, Legacy } from "../fighter/legacy";
import { Life, storied } from "../fighter/life";
import { Numbers } from "../fighter/numbers";
import { Overview } from "../fighter/overview";
import { FighterStage, type FighterTab } from "../fighter/stage";
import { Style } from "../fighter/style";
import { JumpPage } from "../jump";
import { go, Link } from "../router";

const TABS: { id: FighterTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "story", label: "Story" },
  { id: "stats", label: "Numbers" },
  { id: "fights", label: "Fights" },
  { id: "legacy", label: "Legacy" },
  { id: "techniques", label: "Style" },
];

export function FighterPage({ id, tab }: { id: string; tab?: string }) {
  const w = useWorld();
  const f = w.fighters[id];
  if (!f)
    return (
      <Band eyebrow="Fighters" title="Nobody by that name here" sub="The fighter may belong to another career, or the link is an old one.">
        <Link to="/fighters" className="btn primary" style={{ marginTop: 22 }}>Find a fighter</Link>
      </Band>
    );
  // The story and the legacy have a tab once there's something in them.
  const tabs = TABS.filter((t) => (t.id === "story" ? storied(w, f) : t.id === "legacy" ? hasLegacy(w, f) : true));
  const t = tabs.find((x) => x.id === tab)?.id ?? "overview";
  const open = (x: FighterTab) => go(`/fighter/${id}${x === "overview" ? "" : `/${x}`}`, { keepScroll: true });
  return (
    <>
      <FighterStage w={w} f={f} tab={t} tabs={<Tabs<FighterTab> value={t} onChange={open} tabs={tabs} />} />
      <div className="wrap page-body">
        {t === "overview" ? <JumpPage page="fighter"><Overview f={f} /></JumpPage>
          : t === "story" ? <Life f={f} />
          : t === "stats" ? <Numbers f={f} />
          : t === "fights" ? <Fights f={f} />
          : t === "legacy" ? <Legacy f={f} />
          : <Style f={f} />}
      </div>
    </>
  );
}
