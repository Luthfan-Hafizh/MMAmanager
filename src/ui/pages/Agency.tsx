// The agency, in three tabs (/agency?tab=office): the stable, with what's most pressing on the stage; the
// office, with what it asks, employs and costs; and the market, with the promotions' needs and the
// other agencies.

import { useMemo, type ReactNode } from "react";
import { AGENT_COST, AGENTS_MAX, clientCapacity, hireRole, hireStaff, ROLES, rolesCost } from "../../career/agency";
import { broughtIn, leads, monthlyIn, stableNotes, standings, yesAt } from "../../career/stable";
import { capital, countWord, listText, money, nth, plural } from "../../core/util";
import { PROMOTIONS, The } from "../../data/promotions";
import type { World } from "../../model/types";
import { changed, toast, useWorld } from "../../state/store";
import { offeredFight, signedFight } from "../../world/core";
import { ClientsPanel, FightWeekPanel, PromisesPanel, WaitingPanel } from "../agency/clients";
import { AgenciesPanel, TiesPanel } from "../agency/market";
import { CutPanel, OfficeMoney, StaffPanel } from "../agency/office";
import { Fig } from "../art";
import { Empty, Tabs } from "../components";
import { focusPanel } from "../findable";
import { Flow } from "../flow";
import { NeedsBoard, postedNeeds } from "../pitch";
import { go, Link, useRoute } from "../router";
import { NextUp, Stage, type StageText } from "../stage";

type AgencyTab = "clients" | "office" | "market";
const TABS: { id: AgencyTab; label: string }[] = [
  { id: "clients", label: "Clients" },
  { id: "office", label: "The office" },
  { id: "market", label: "The market" },
];

const clientsOf = (w: World) => w.career.fighters.map((id) => w.fighters[id]).filter((f) => f?.status === "active");

/** The stable in a sentence: how many are busy, and who isn't happy. */
function stableWord(w: World): string {
  const list = clientsOf(w);
  if (!list.length) return "A desk, a telephone, and nobody to ring for yet.";
  const busy = list.filter((f) => signedFight(w, f)).length;
  const asked = list.filter((f) => offeredFight(w, f)).length;
  const low = list.filter((f) => f.morale < 35);
  const first = list.length === 1 ? (busy ? `${list[0].surname} has a fight booked.` : `${list[0].surname} has nothing booked.`) : busy === list.length ? "Every one of them has a fight booked." : busy ? `${countWord(busy)} of ${countWord(list.length).toLowerCase()} ${busy === 1 ? "has" : "have"} a fight booked.` : "Nobody has a fight booked.";
  const second = low.length ? ` ${listText(low.slice(0, 3).map((f) => f.surname))} ${low.length === 1 ? "isn't" : "aren't"} happy.` : asked ? ` ${countWord(asked)} ${asked === 1 ? "offer waits" : "offers wait"} for an answer.` : "";
  return first + second;
}

export function Agency() {
  const w = useWorld();
  const a = w.career.agency;
  const asked = useRoute().query.get("tab");
  const tab = TABS.find((t) => t.id === asked)?.id ?? "clients";
  const list = useMemo(() => (tab === "office" && a ? leads(w, 10) : []), [w, tab, w.stamp]);
  if (!a) return <div className="wrap page-body"><Empty title="Not a manager career" /></div>;
  const clients = clientsOf(w);
  const cap = clientCapacity(w);
  const costs = w.career.living + a.staff * AGENT_COST + rolesCost(a);
  const year = clients.reduce((s, f) => s + broughtIn(w, f.id), 0);
  const coming = monthlyIn(w);
  const inn = coming.purses + coming.sponsors;
  const notes = stableNotes(w);
  const table = standings(w);
  const at = table.findIndex((x) => x.mine);

  const clientsStage = (): StageText => {
    const n = notes[0];
    return {
      eyebrow: "Your agency",
      title: a.name,
      say: stableWord(w),
      figs: <><Fig n={`${clients.length} / ${cap}`} k="Clients, and places" /><Fig n={Math.round(a.rep)} k={`Reputation, ${nth(at + 1)} of ${countWord(table.length).toLowerCase()} agencies`} /><Fig n={money(year)} k="Brought in over a year" /></>,
      right: n ? (
        <NextUp k={n.k} title={n.title} acts={<Link to={n.to} className="btn primary">{n.act}</Link>}><p>{n.text}</p></NextUp>
      ) : (
        <NextUp k="Nobody waits for you" title="A quiet day"><p>{clients.every((f) => signedFight(w, f)) ? "Every client has a fight, a contract and a reason to pick up when you ring." : "Whoever has no fight booked is healing, resting or only just out of the last one."}</p></NextUp>
      ),
    };
  };

  const officeStage = (): StageText => {
    const roles = (["liaison", "scout", "lawyer"] as const).filter((r) => (a.roles?.[r] ?? 0) === 0);
    const full = clients.length >= cap;
    const spare = w.career.money / Math.max(1, costs);
    const hire = full && a.staff < AGENTS_MAX
      ? { k: "Every place is taken", title: "Another agent", text: "Room for two more clients. Until then, everybody you'd like to sign goes to somebody else.", act: `Hire one, ${money(AGENT_COST)} a month`, go: () => toast(hireStaff(w)) }
      : roles[0] && spare >= 8
        ? { k: "The hire that would help most", title: ROLES[roles[0]].name, text: ROLES[roles[0]].does, act: `Hire, ${money(ROLES[roles[0]].cost)} a month`, go: () => toast(hireRole(w, roles[0])) }
        : null;
    return {
      eyebrow: "The office",
      first: "It costs",
      title: `${money(costs)} a month`,
      say: `${a.staff ? `${countWord(a.staff)} ${a.staff === 1 ? "agent" : "agents"}` : "No agents"}${Object.values(a.roles ?? {}).some(Boolean) ? ` and ${listText((["scout", "liaison", "lawyer"] as const).filter((r) => a.roles?.[r]).map((r) => `a ${ROLES[r].name.toLowerCase()}`))}` : ", no specialists"}. ${inn > costs ? "The clients pay for it, with some left over." : inn ? "The clients don't pay for it yet." : "Nothing has come in yet."}`,
      figs: <><Fig n={money(inn)} k="In, a month on average" tone={inn >= costs ? "good" : "bad"} /><Fig n={`${a.cut}%`} k="Asked of new clients" /><Fig n={`${clients.length} / ${cap}`} k="Clients, and places" /></>,
      right: hire ? (
        <NextUp k={hire.k} title={hire.title} acts={<button className="btn primary" onClick={() => { hire.go(); changed(); }}>{hire.act}</button>}><p>{hire.text}</p></NextUp>
      ) : (
        <NextUp k="At this cut" title={list.length ? `${Math.round(yesAt(w, list, a.cut) * 100)}% say yes` : `${a.cut}%`} acts={<button className="btn primary" onClick={() => focusPanel(["What you ask of new clients"])}>Change the cut</button>}>
          <p>That's the {list.length ? countWord(list.length).toLowerCase() : "few"} fighters most worth a call. A point less brings about three more in a hundred to the table.</p>
        </NextUp>
      ),
    };
  };

  const marketStage = (): StageText => {
    const above = at > 0 ? table[at - 1] : null;
    const need = postedNeeds(w).find((x) => x.fits.length);
    return {
      eyebrow: "The market",
      first: "Among the agencies",
      title: at === 0 ? "The biggest name" : `${capital(nth(at + 1))} of ${countWord(table.length).toLowerCase()}`,
      say: above ? `${above.name} ${above.rep - Math.round(a.rep) > 0 ? `${above.rep - Math.round(a.rep) === 1 ? "is a point" : `is ${above.rep - Math.round(a.rep)} points`} ahead of you` : "is level with you"}, with ${plural(above.n, "fighter")} and ${above.big ? `${countWord(above.big).toLowerCase()} of them on the biggest stages` : "none on the biggest stages"}.` : "Everybody else is looking up at you.",
      figs: <><Fig n={Math.round(a.rep)} k="Reputation" /><Fig n={clients.length} k={clients.length === 1 ? "Client" : "Clients"} /><Fig n={table[at]?.big ?? 0} k={`In the UFC, ${PROMOTIONS.pfl.short} or ONE`} /></>,
      right: need ? (
        <NextUp k={`${The(need.n.promo)} is looking`} title={`${need.fits[0].surname} fits`} acts={<button className="btn primary" onClick={() => focusPanel(["What the promotions need"])}>What they need</button>}><p>{need.n.why}</p></NextUp>
      ) : (
        <NextUp k="What the promotions need" title="Nobody of yours fits" acts={<Link to="/scouting" className="btn primary">Find somebody who does</Link>}><p>The needs change every month. A matchmaking liaison hears them two weeks before anybody else.</p></NextUp>
      ),
    };
  };

  const stage = tab === "office" ? officeStage() : tab === "market" ? marketStage() : clientsStage();
  const body: Record<AgencyTab, () => ReactNode> = {
    clients: () => (
      <div className="stack">
        <ClientsPanel w={w} notes={notes} />
        <Flow min={430} max={2}>
          {notes.length > 1 && <WaitingPanel notes={notes.slice(1, 7)} />}
          <FightWeekPanel w={w} />
          <PromisesPanel w={w} />
        </Flow>
      </div>
    ),
    office: () => (
      <div className="stack">
        <StaffPanel w={w} />
        <Flow min={430} max={2}>
          <CutPanel w={w} list={list} />
          <OfficeMoney w={w} />
        </Flow>
      </div>
    ),
    market: () => (
      <Flow min={430} max={2}>
        <NeedsBoard w={w} limit={8} />
        <TiesPanel w={w} />
        <AgenciesPanel w={w} />
      </Flow>
    ),
  };
  return (
    <>
      <Stage
        {...stage}
        className={a.name.length > 16 ? "ag-long" : ""}
        tabs={<Tabs tabs={TABS} value={tab} onChange={(t) => go(t === "clients" ? "/agency" : `/agency?tab=${t}`, { keepScroll: true })} />}
        acts={<Link to="/scouting" className="btn sm">Sign fighters</Link>}
      />
      <div className="wrap page-body">{body[tab]()}</div>
    </>
  );
}
