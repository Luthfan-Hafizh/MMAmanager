// A contract offer wherever it's read: its clauses in a few words, everything in it with what it means,
// several side by side, and the offers on the table of the Contracts page, each with who would sign it
// and why, and the three things you can do about it.

import { Fragment } from "react";
import { adviseContract, adviserOf } from "../../career/advisor";
import { wordsFor } from "../../career/clientwords";
import { contractFacts, rejectContract, walksAsChampion } from "../../career/offers";
import { perFight } from "../../career/standing";
import { fmtDate } from "../../core/time";
import { countWord, money, plural } from "../../core/util";
import { PROMOTIONS, the, The } from "../../data/promotions";
import type { ContractOffer, Fact, Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { confirmBox, Panel, PromoBadge, Table, type Col } from "../components";
import { Link } from "../router";

/** What's written in beside the money, a word or two each. */
export function clausesOf(o: ContractOffer): string[] {
  return [
    o.champClause ? "champion's clause" : "",
    o.rematch ? "rematch" : "",
    o.headline ? `${money(o.headline)} a main event` : "",
    o.outClause ? "UFC out clause" : "",
    o.matchRight ? "right to match" : "",
  ].filter(Boolean);
}

/** What kind of offer it is: the UFC's approach, an answer to a rival, one that's come back. */
export const kindOf = (o: ContractOffer): string => (o.approach ? "An approach" : o.matches ? `Matches ${the(o.matches)}` : o.renewal ? "A new deal" : o.trial ? "One fight" : o.friday ? "Friday Fights" : o.last ? "Back with an offer" : "An offer");

/** Everything in an offer, with what each part means. */
export function offerFacts(w: World, f: Fighter, o: ContractOffer): Fact[] {
  const say = wordsFor(w, f);
  const list = contractFacts(w, f, o);
  const at = list.findIndex((x) => x.k === "A fight, all in");
  list.splice(at + 1, 0, { k: "After each win", v: `${money(o.escal)} more` });
  if (o.champClause) list.push({ k: "Champion's clause", v: say("While you hold a belt, a finished deal runs on a fight at a time") });
  if (o.rematch) list.push({ k: "Rematch clause", v: "A belt that's lost is fought for again in the next fight", tone: "good" });
  if (o.headline) list.push({ k: "Headliner bonus", v: `${money(o.headline)} for every main event`, tone: "good" });
  if (o.outClause) list.push({ k: "UFC out clause", v: "The UFC can sign the fighter at any time", tone: "good" });
  return list;
}

export function OfferNotes({ w, f, o }: { w: World; f: Fighter; o: ContractOffer }) {
  const say = wordsFor(w, f);
  return (
    <>
      {o.note && o.status === "open" && <p className="bd-note">{say(o.note)}</p>}
      <dl className="kv bd-kv">
        {offerFacts(w, f, o).map((x) => (
          <Fragment key={x.k}>
            <dt>{x.k}</dt>
            <dd className={x.tone ?? ""}>{x.v}</dd>
          </Fragment>
        ))}
      </dl>
    </>
  );
}

/** Offers side by side. */
export function OffersTable({ offers, at }: { offers: ContractOffer[]; at?: string }) {
  const best = Math.max(...offers.map((o) => perFight(o.show, o.win)));
  const cols: Col<ContractOffer>[] = [
    { key: "p", label: "Promotion", render: (o) => <span className="bd-who"><PromoBadge p={o.promo} /> {kindOf(o)}</span> },
    { key: "n", label: "Fights", render: (o) => o.fights, align: "r" },
    { key: "s", label: "To show", render: (o) => money(o.show), align: "r" },
    { key: "w", label: "To win", render: (o) => (o.win ? money(o.win) : "Flat"), align: "r" },
    { key: "a", label: "All in", render: (o) => <b className={perFight(o.show, o.win) >= best ? "good" : ""}>{money(perFight(o.show, o.win))}</b>, align: "r" },
    { key: "e", label: "Until", render: (o) => fmtDate(o.expires, { year: false }), align: "r" },
    { key: "x", label: "", render: (o) => (o.id === at ? <span className="small">This one</span> : <Link to={`/contracts/table/${o.id}`} className="btn sm">Sit down</Link>), align: "r" },
  ];
  return <Table keep="offers.side" cols={cols} rows={offers} rowKey={(o) => o.id} highlight={(o) => o.id === at} cards compact />;
}

/** Turning one down for good, with what that means first when it ends a reign. */
export function turnDown(w: World, f: Fighter, o: ContractOffer): void {
  const walks = walksAsChampion(w, f, o);
  const free = !!o.renewal && f.promo === o.promo && !!f.contract && f.contract.left <= 0;
  const short = PROMOTIONS[o.promo].short;
  void confirmBox({
    title: `Turn down ${the(o.promo)}?`,
    body: walks
      ? `That makes ${wordsFor(w, f)("you")} a free agent, and the ${short} title is vacated.`
      : free
      ? `That makes ${wordsFor(w, f)("you")} a free agent. ${The(o.promo)} may come back with about the same money.`
      : `${The(o.promo)} may come back later, with less patience for haggling.`,
    ok: walks ? "Walk away" : "Turn it down",
    danger: true,
  }).then((yes) => {
    if (!yes) return;
    toast(rejectContract(w, o.id));
    changed();
  });
}

/** The offers on the table: the numbers large, the adviser's word on each, and what to do about it. */
export function OnTheTable({ w, f, offers, onSign }: { w: World; f: Fighter; offers: ContractOffer[]; onSign: (o: ContractOffer) => void }) {
  const adv = adviserOf(w, f);
  // One alone has its numbers and the adviser's word on the stage above: what's left is what's in it.
  if (offers.length === 1) {
    const o = offers[0];
    return (
      <Panel
        title="What's in it"
        hint={PROMOTIONS[o.promo].name}
        className="bd-one"
        acts={<><button className="btn sm" onClick={() => onSign(o)}>Read the contract</button><button className="textlink" onClick={() => turnDown(w, f, o)}>{walksAsChampion(w, f, o) ? "Walk away" : "Turn it down"}</button></>}
      >
        <OfferNotes w={w} f={f} o={o} />
      </Panel>
    );
  }
  return (
    <section className="bd-offers" aria-label={plural(offers.length, "contract offer")}>
      {offers.map((o) => {
        const a = adviseContract(w, f, o);
        const talked = !!o.table;
        const facts = offerFacts(w, f, o).filter((x) => !["Fights", "Purse", "A fight, all in", "Signing bonus"].includes(x.k));
        return (
          <article key={o.id} className="bd-offer">
            <header>
              <PromoBadge p={o.promo} />
              <h2>{PROMOTIONS[o.promo].name}</h2>
              <span>{kindOf(o)}</span>
              <em>Answer by {fmtDate(o.expires, { year: false, dow: true })}</em>
            </header>
            <div className="bd-nums">
              <div><b>{o.fights}</b><span>{o.fights === 1 ? "fight" : "fights"}</span></div>
              <div><b>{money(o.show)}</b><span>{o.win ? "to show" : "a fight, win or lose"}</span></div>
              {o.win > 0 && <div><b>{money(o.win)}</b><span>more to win</span></div>}
              <div><b>{money(perFight(o.show, o.win))}</b><span>a fight, all in</span></div>
              {o.signBonus > 0 && <div><b>{money(o.signBonus)}</b><span>to sign</span></div>}
            </div>
            <p className="bd-word"><span>{adv.name}</span>{a.headline}</p>
            <ul className="bd-in">
              {facts.map((x) => <li key={x.k} className={x.tone ?? ""}><b>{x.k}</b> {x.v}</li>)}
            </ul>
            <footer>
              <Link to={`/contracts/table/${o.id}`} className="btn primary lg">{talked ? "Back to the table" : "Sit down with them"}</Link>
              <button className="btn lg" onClick={() => onSign(o)}>Sign…</button>
              <button className="textlink" onClick={() => turnDown(w, f, o)}>{walksAsChampion(w, f, o) ? "Walk away" : "Turn it down"}</button>
              {talked && <small>{countWord(o.table!.gave.length + o.rounds)} {o.table!.gave.length + o.rounds === 1 ? "thing" : "things"} said so far</small>}
            </footer>
          </article>
        );
      })}
    </section>
  );
}
