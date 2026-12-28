// What the search finds besides pages, fighters and promotions: the options inside the pages
// (owning a promotion or a gym, the investments, the buyout, a call-out, the saves...), each with
// the page it's on and the panel it opens. A pick goes to the page, opens the panel if it's folded
// and brings it into view (focusPanel).

import { plainName } from "../core/util";
import type { World } from "../model/types";
import { mayHeadline } from "../career/homenight";

export interface Findable {
  label: string;
  /** The page it's on. */
  to: string;
  /** The panel to open, by its title (the first one on the page wins). */
  panel?: string[];
  /** Other words for it. */
  keys: string;
  /** Only in one kind of career. */
  mode?: "fighter" | "manager";
  /** Only when it can matter. */
  when?: (w: World) => boolean;
}

export const FINDABLE: Findable[] = [
  { label: "Who answers what", to: "/settings", panel: ["Who answers what"], keys: "always same answer from now on automatic delegate responsibilities media day face-off microphone tickets team skip ask" },
  { label: "Own a promotion", to: "/promoter", panel: ["Buy a promotion"], keys: "buy a promotion promoter owner run shows events tickets", when: (w) => !w.career.promoter },
  { label: "Book a main event", to: "/promoter", panel: ["Book a main event"], keys: "promoter headline card book fight own promotion", when: (w) => !!w.career.promoter },
  { label: "Ticket prices", to: "/promoter", panel: ["Ticket prices"], keys: "promoter gate crowd own promotion", when: (w) => !!w.career.promoter },
  { label: "A gym of your own", to: "/finances", panel: ["A gym of your own", "Your gym", "The agency's gym"], keys: "own gym buy open build start membership sell gym" },
  { label: "Investments", to: "/finances", panel: ["Investments"], keys: "invest savings stocks shares grow money withdraw" },
  { label: "Monthly costs and income", to: "/finances", panel: ["The month"], keys: "budget bills costs spending expenses living sponsors sponsorship salary job" },
  { label: "Every payment", to: "/finances", panel: ["Every payment"], keys: "ledger payments transactions history purse paid money books" },
  { label: "What the next purse leaves", to: "/finances", panel: ["The next purse"], keys: "net purse take home gym cut manager cut tax show win", mode: "fighter" },
  { label: "A job, a loan, how you live", to: "/finances", panel: ["The month"], keys: "job work loan borrow advance lifestyle living lean comfortable", mode: "fighter" },
  { label: "Contract and buyout", to: "/contracts", panel: ["The deal"], keys: "contract deal buyout buy out release renegotiate clauses champion clause out clause fights left" },
  { label: "Contract offers", to: "/contracts", keys: "sign promotion offer negotiate table free agency counter" },
  { label: "Pitch to a promotion", to: "/contracts", panel: ["The promotions"], keys: "pitch call promotion bidding war manager contender series one-fight deal ask" },
  { label: "Your manager", to: "/contracts", panel: ["Your manager"], keys: "manager agent hire fire part ways commission cut", mode: "fighter" },
  { label: "Standing orders", to: "/contracts", panel: ["Standing orders"], keys: "accept every fight automatic answer short notice terms champion active defences" },
  { label: "Matchmakers", to: "/contracts", panel: ["The promotions"], keys: "matchmaker relationship rapport ask for a fight request turned down decline" },
  { label: "Headline a card at home", to: "/contracts", panel: ["A main event at home", "A main event near home"], keys: "main event home country city card headline ask promoter homecoming", when: (w) => w.career.fighters.some((id) => !!w.fighters[id] && mayHeadline(w, w.fighters[id])) },
  { label: "Fly early for a fight abroad", to: "/fight?tab=camp", panel: ["Fight camp"], keys: "travel trip flight fly jet lag time zone abroad altitude settle" },
  { label: "Road to the UFC", to: "/contracts", panel: ["Road to the UFC"], keys: "ufc contender series dwcs get signed what it looks for" },
  { label: "Job security", to: "/contracts", panel: ["Job security"], keys: "cut released job safe warned", mode: "fighter" },
  { label: "Call someone out", to: "/media", panel: ["Call someone out"], keys: "callout call out challenge rival want next" },
  { label: "How the fight sells", to: "/media", panel: ["How the fight sells"], keys: "hype road to the fight media day press schedule interest" },
  { label: "Fight talk", to: "/media", panel: ["Fight talk"], keys: "talk about a fight mock credit doubt comment opinion" },
  { label: "The BMF title", to: "/media", panel: ["The BMF title"], keys: "bmf baddest belt" },
  { label: "Rivalries", to: "/media", panel: ["Rivalries"], keys: "rival heat feud bad blood trash talk" },
  { label: "In the press", to: "/media", panel: ["In the press"], keys: "press conference media day interview headlines quotes" },
  { label: "Fight camp", to: "/fight?tab=camp", panel: ["Fight camp"], keys: "camp away camp altitude sparring partners opponent drills game plan" },
  { label: "Change gym", to: "/training?tab=gym", panel: ["Gym"], keys: "move gym switch gym new gym find a gym team" },
  { label: "Change weight class", to: "/training?tab=body", panel: ["Weight class"], keys: "move up move down division weight cut" },
  { label: "Training sessions", to: "/training", panel: ["Sessions"], keys: "train week plan drills schedule rest" },
  { label: "Style coaching", to: "/training?tab=styles", panel: ["Style coaching"], keys: "style coach fighting style learn technique" },
  { label: "Longevity", to: "/training?tab=body", panel: ["Longevity"], keys: "age decline prime body clock wear" },
  { label: "Your own staff", to: "/team", panel: ["Your own people"], keys: "hire staff coach nutritionist strength cutman psychologist own people fire" },
  { label: "Manager", to: "/team", panel: ["Manager"], keys: "manager agent representation", mode: "fighter" },
  { label: "Retire", to: "/fighter/story", panel: ["The end"], keys: "retire retirement farewell fight last fight quit stop", mode: "fighter" },
  { label: "What the promotions need", to: "/agency?tab=market", panel: ["What the promotions need"], keys: "needs board matchmakers looking for ties", mode: "manager" },
  { label: "Sign a prospect", to: "/scouting", keys: "sign pitch prospect scout recruit new client", mode: "manager" },
  { label: "Commission", to: "/agency?tab=office", panel: ["What you ask of new clients"], keys: "commission cut percentage fee", mode: "manager" },
  { label: "Agents and specialists", to: "/agency?tab=office", panel: ["The staff"], keys: "specialist hire staff agency agent scout lawyer liaison places capacity", mode: "manager" },
  { label: "Promises", to: "/agency", panel: ["Promises", "Your clients"], keys: "promise client happy unhappy", mode: "manager" },
  { label: "Other agencies", to: "/agency?tab=market", panel: ["The agencies"], keys: "rival agencies competition reputation", mode: "manager" },
  { label: "Compare two fighters", to: "/compare", keys: "versus vs head to head tale of the tape compare" },
  { label: "Medal tables", to: "/amateur", panel: ["The medallists"], keys: "medals amateur championships immaf gamma table country" },
  { label: "Title history", to: "/titles", keys: "lineage champions belts history reigns" },
  { label: "Hall of fame and records", to: "/legacy", keys: "hall of fame records legacy all time" },
  { label: "Saves", to: "/settings?tab=saves", panel: ["Saves"], keys: "save load backup export import file slot" },
  { label: "Data editor", to: "/settings?tab=saves", panel: ["Editor"], keys: "edit editor database data pack mod change fighters" },
  { label: "Colour scheme", to: "/settings?tab=look", panel: ["Colour scheme"], keys: "day night gym mode dark theme light skin appearance colours colour blind" },
  { label: "Display and controls", to: "/settings?tab=look", panel: ["Display and controls"], keys: "full screen window keyboard shortcuts controller gamepad" },
  { label: "Difficulty", to: "/settings?tab=play", panel: ["Difficulty"], keys: "difficulty easy normal hard very hard help odds" },
  { label: "Media days, surprises, conversations", to: "/settings?tab=play", panel: ["How this career plays"], keys: "media day face-off team answers unexpected twists chaos calm talk pace speed text" },
  { label: "Sound and music", to: "/settings?tab=look", panel: ["Sound"], keys: "music sound volume mute" },
  { label: "Version and updates", to: "/settings?tab=game", panel: ["Game version"], keys: "version update restart build about" },
  { label: "The world as spreadsheets", to: "/settings?tab=saves", panel: ["The world as spreadsheets"], keys: "export csv spreadsheet excel data download" },
];

/** Every word typed is somewhere in the text: "own promotion" finds "Own a promotion". */
export function matchesAll(text: string, query: string): boolean {
  const hay = plainName(text);
  return plainName(query).split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
}

/** The options for this career that match what's typed. */
export function findOptions(w: World, query: string): Findable[] {
  return FINDABLE.filter((x) => (!x.mode || x.mode === w.career.mode) && (!x.when || x.when(w)) && matchesAll(`${x.label} ${x.keys}`, query));
}

/**
 * After a pick: find the panel by its title once the page has drawn (pages load lazily), open it if
 * it's folded, mark it for a moment and bring it into view. Nothing found in a few seconds: the page
 * stays at the top.
 */
export function focusPanel(titles: string[]): void {
  if (typeof document === "undefined") return;
  const want = titles.map((t) => t.toLowerCase());
  const t0 = Date.now();
  const look = () => {
    const hit = [...document.querySelectorAll<HTMLElement>("section.panel")].find((s) => want.includes((s.querySelector(".panel-h h3")?.textContent ?? "").trim().toLowerCase()));
    if (!hit) {
      if (Date.now() - t0 < 4000) setTimeout(look, 60);
      return;
    }
    hit.dispatchEvent(new CustomEvent("jump-open"));
    requestAnimationFrame(() => pointAt(hit, "start"));
  };
  setTimeout(look, 30);
}

/** Bring something on the page into view and mark it for a moment. */
export function pointAt(hit: HTMLElement, block: ScrollLogicalPosition): void {
  // An attribute, not a class: React redraws the class when a folded panel opens.
  hit.removeAttribute("data-found");
  void hit.offsetWidth;
  hit.setAttribute("data-found", "");
  setTimeout(() => hit.removeAttribute("data-found"), 2000);
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  hit.scrollIntoView({ behavior: still ? "auto" : "smooth", block });
}
