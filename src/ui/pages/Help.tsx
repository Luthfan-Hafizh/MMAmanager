// How to play: the game in one page, from the first week to a world title. Read inside a career
// (its links go to the pages) or from the title screen before the first fight (plain words).

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { go, Link } from "../router";
import { Icons, Logo } from "../icons";
import { Band } from "../art";

interface Part {
  id: string;
  title: string;
  /** What the part is about, in a line. */
  lede: string;
  lines: (string | [string, string, string])[];
}

/** A line, or [text before, link label, route] for a line that ends in a link. */
const PARTS: Part[] = [
  {
    id: "week",
    title: "The week",
    lede: "Continue moves time on, and the game stops whenever it needs you.",
    lines: [
      "Continue moves the world on, up to a week at a time (Ctrl+Space does it from any page). It stops for anything that needs you: an offer, a contract, an injury in camp, media day, the weigh-ins, fight night.",
      "A first career can start with the guided first camp: seven steps from the first offer to the purse, the head coach's line beside each control. It's a switch on New Career's first screen, and Skip the guide ends it at any point.",
      "The sidebar holds every page: your career on top, the sport below; fold it to a rail of icons from its foot. Ctrl+K (or Search in the top bar) jumps to any page, fighter or promotion by name. On a phone the five places you go most sit in the tab bar at the bottom, the rest under Menu.",
      ["Messages and decisions arrive in the ", "Inbox", "/inbox"],
      "A decision left unanswered is answered for you when it runs out, usually the careful way. The game saves by itself in a quiet moment and whenever you leave the tab.",
    ],
  },
  {
    id: "fighter",
    title: "Your fighter",
    lede: "How a fighter gets better, and older: attributes, training, coaches, styles and the body clock.",
    lines: [
      "Attributes run from 1 to 20 and add up to the overall. A fighter grows toward a hidden ceiling through the twenties, holds the prime to about 32 (a little longer for the heavier men and the women) and fades after it; scouting words on the fighter page hint at the room left.",
      ["The head coach builds each week's ten sessions from the focus you agree, round the camp, the taper, the fatigue and any injury, and says why; the intensity and a technique to drill are yours. Write the week yourself if you'd rather. All on ", "Training", "/training"],
      "Better coaches make each session count for more, and elite coaching lifts how far training can take you (up to four points above your talent). So does the room: partners near your weight at your level or better, and a champion most of all. A private coach adds one-on-one time on top of the gym's coaches. Moving gyms costs money, a few weeks of settling in, and the year it takes to feel at home again; your manager says when a gym is holding you back. The walking weight drifts toward the target you set: a lighter one makes the cut easier, a heavier one adds strength.",
      "Three fighting styles shape how a fighter fights: how they strike, how they wrestle and how they grapple. A wrestler who rides and rarely tries a submission (Belal Muhammad, Merab Dvalishvili) is a different problem from a submission hunter (Charles Oliveira). Styles are trained like attributes, each with its own coach; switching keeps the old one in case you come back.",
      "Fight IQ in the cage: a fighter works the opponent out as the fight goes. The reads build every round (faster with fight IQ, a thinking style or the Thinking fighter trait, slower against a smart or unpredictable opponent) and bring sharper counters, cleaner shots and the range that's working. Two smart fighters make a slower, closer fight; a low fight IQ panics when hurt or tired and doesn't always take in the corner. A thinking fighter knows the scorecards in the last round, and remembers the first fight in a rematch. The fight report shows each round's reads.",
      "The thinking styles (Adaptive boxer, Long-and-short kickboxer, Distance tactician, Feinting kicker, Sanda tactician, Timing wrestler, Grip-fighting tactician, Strategic grappler) are built on Fight IQ: tagged in the style picker, trained in the film room as much as in sparring, and taught faster by a smart head coach. Fight IQ keeps growing into the thirties while the speed goes; a smart fighter in another style shows a Fight IQ twist.",
      "The fighter page rates the three sides of the game (striking, wrestling, grappling) from 1 to 99, like the overall, each over the style it's done in.",
      "The week's fatigue shows under the plan: past 55 growth slows, past 70 it drops by a third and the injuries come, and past 80 the fighter is overtrained. A normal week settles around 50.",
      "Every fighter has a body clock. An early starter peaks in the late twenties and starts to fade at about 30; a late bloomer keeps learning into the thirties and holds the prime to about 34, as Makhachev and Volkanovski did; a rare durable one goes on near 40. Knockout losses, hard cuts and overtraining bring the fade forward, and a nutritionist, a strength coach and good habits push it back: the Longevity panel on Training keeps count.",
      "Traits come from how a fighter fights and what the record shows: a granite chin, heavy hands, a fast starter or a diesel engine, a bleeder. A few are earned (comeback heart after winning from a knockdown, a big-fight fighter after three belt wins), and a granite chin can crack.",
      "Real fighters train at their real teams where their records name one, and a real gym's head coach is named only where one is on record; the rest train at the world's own gyms.",
    ],
  },
  {
    id: "team",
    title: "Your team",
    lede: "The people you hire beyond the gym: what their numbers do, what they cost, and trust.",
    lines: [
      ["Hire your own striking, wrestling and grappling coaches, a strength coach, a nutritionist, a scout and a head coach. The market shows who would work with you, what each would add and what they cost, with the head coach's pick marked, on ", "Team", "/team"],
      "The numbers: each person has three, and each does a job, from how fast a session teaches to how well the gas tank peaks on the night. Point at one to read what it does.",
      "A head coach of your own takes a share of every purse instead of a wage, builds the week and the game plan, and leads the corner. Their read of a fight comes with how sure they are, and it can be wrong; the Team page keeps count.",
      "Trust runs between the fighter and each person, and morale is the fighter's own, both with the reasons beside them. Time, wins and listening build it; missed wages cost it, and so does overruling someone who was right. After a big win people ask for more, other camps come for the good ones, and somebody with no trust left walks.",
    ],
  },
  {
    id: "ladder",
    title: "The road to a title",
    lede: "How a career climbs, from an amateur circuit to the UFC.",
    lines: [
      "Most careers start on an IMMAF amateur circuit, turn pro on a local show, and move up to the region's promotion, with rankings and a belt. From there: a Contender Series invitation, a direct UFC signing for a champion with a run of defences, or the PFL.",
      "Prospects from Asia and Oceania can be invited to Road to UFC: four brackets of eight every year, the opening round in May and the semifinals in August in Shanghai, the final on a UFC card, and a UFC contract for each winner. In a bracket, there are no other fights until you're out, and a fight level after three rounds goes to an extra round that decides it.",
      "The amateur circuits are ranked to ten at every weight. Each circuit's top four meet at its championship between March and September; each country sends its best-ranked amateur at the weight to the world championships, GAMMA's in October and IMMAF's in November (seniors and, at IMMAF's, juniors of 18 to 20). Rounds are fought on following days, with no elbows to the head and shin guards on; a fight level after three rounds goes to an extra round, as IMMAF's rules have it. Gold, silver and two bronzes.",
      ["The amateur rankings, the brackets and the medal tables are on ", "Amateur", "/amateur"],
      "Medals and a background at the top of another sport (an Olympic wrestler, a world sambo champion) open doors: the local shows call sooner, a world medallist goes straight to a pro debut at the regional promotion, and the first deal pays more.",
      "Retired fighters sometimes come back: a few a year, older for the time away.",
      "The world's first months follow the real calendar: the UFC's, the PFL's and KSW's real events to February 2027 on their real dates and in their real venues, with their real fights booked between the roster's fighters (who wins is the game's). Your own fighter's real fight isn't booked for you: the matchmaker offers fights as usual.",
      "Who is real: the UFC's and the PFL's rosters, and KSW's champions, contenders and regulars with a Wikipedia article. The rest of the regional scene, the local shows and the amateurs are the game's own.",
      "The matchmaker offers fights; turning them down has reasons and costs a little goodwill. When someone pulls out late the phone may ring with a short-notice call: less camp, more money, and the matchmaker remembers who said yes.",
      ["Call out a name or talk about a fight on ", "Media", "/media"],
    ],
  },
  {
    id: "camp",
    title: "Camp and fight week",
    lede: "From a signed fight to fight night: the plan, the camp and fight week.",
    lines: [
      ["A signed fight starts the camp. Set the fight plan (the style, the instructions, a plan B) on ", "Next fight", "/fight"],
      "The camp is paid for at the start and never locked: sparring partners, the place, partners who copy the opponent and the cut can change any week. A change costs the difference for the weeks left, and counts for those weeks only. When an order of yours signed the fight, Continue stops for the camp, so it's never missed.",
      "Takedowns set to Never means never: no shots, no trips, no sweeping a caught kick, in a fight watched, simulated or skipped to the end.",
      "A fight abroad: fly in for fight week, as most do and the promotion pays, or go ten days or three weeks early at your own cost. A body clock moves about an hour a day flying east and an hour and a half flying west, and thin air takes about three weeks. The head coach asks when it would tell on the night; the camp panel has the choice for every trip.",
      "Bring in partners who fight like the opponent (their striking, or their wrestling and grappling): what they copy is no surprise on the night. The coaches say which, from the game plan they expect.",
      "The range battle: a fight on the feet happens at long range (kicks, the jab, the teep), boxing range, inside (elbows, uppercuts, short hooks) or in the clinch (knees). Reach wins at long range and gets jammed inside, unless the style is built for close range: an elbow or knee fighter doesn't need reach in there, and in the clinch the taller fighter drives the knees up. The Next fight page shows each side's edge at every range and who's likelier to get the fight there; the plan's Range dial and the corner's \"Get inside!\" take it where you want it, and the way in can cost a teep to the chest.",
      "The ground battle: the Next fight page plays the fight 60 times with the plan as it stands and shows who gets it down, how long each spends on top and how often it ends in a submission. Change the plan and the numbers follow. The game plan marks with a red dot what the fighter's styles would choose on the mat, and says when the plan goes against them.",
      "The game plan matters more than the style. Every fighter has one to three habits (drops the hand after the jab, fades late, panics on his back...): a plan built to walk through them gives your fighter more, and a plan that plays into his strengths gives him more. The Next fight page grades the fit, and the commentary calls it when a habit pays off on the night.",
      "The scout's report: what kind of fighter the opponent is, how he fights, the weak spot, whether he fades, and his habits, each marked sure, likely or a hunch. It comes in three parts over the camp, the camp prepares for what it says, and it can be wrong, a sure line too. Your gym's analyst writes it, or a scout of your own, paid by the camp, who sees more.",
      "The film room: watch the opponent's fights (a few tapes a week) to find his habits and to check the report, and study any finished fight from the Events pages. The camp drills the plan week by week; a big change late (another style, the wrestling turned round, a new target) costs much of that sharpness. After the fight the plan gets a grade.",
      "The camp timeline shows every week to the fight, what arrives in it and how ready you'd be on the night, part by part; the team says what's wrong while there's still time to fix it.",
      "Difficulty (in Settings): Easy picks the plan and runs the corner for you. Normal is the classic game. Hard hides the coach's suggestion, the odds, his expected plan and the corner's tips, and nobody writes a report unless you pay a scout: otherwise you know what you find on tape. Very hard shows unstudied opponents' attributes as ranges, starts poorer, and their camps watch your tape: fight the same way every time and they'll be ready for it.",
      "Fight week brings media day and, for big fights, a press conference: what you say changes the hype, the rivalry and a little of the preparation. Miss weight at the scale and you lose part of the purse; a champion who misses is stripped.",
      "ONE tests hydration before the scale: cut too much water and you fail it. Its classes are set near walking weight instead, so its lightweight is 170 lb.",
      "Hurt in camp and healed just in time (a concussion, weeks lost): carry on with what's left of the camp, or ask for a later card. The doctor's message says which card and how likely a yes is; a no changes nothing.",
      "Hurt, and under UFC contract: the UFC Performance Institute can take the rehab and bring you back about 15% sooner. The choice is on the injury card.",
    ],
  },
  {
    id: "night",
    title: "Fight night",
    lede: "Live or simulated: the corner, the scorebug, the judges and the fouls.",
    lines: [
      "Watch it live or simulate it. Live, the corner calls what it sees (answer with keys 1 to 3, or let the corner or instinct decide), you change what your fighter does round by round, and between rounds you use the minute and adjust the plan. On the mat the scorebug says what's going on: riding, passing, ground and pound, or a submission attempt from on top or off the back.",
      "The scorebug shows each side's chance to win from here: the betting line at first, then more and more the cards, the round under way and the state of both fighters (a model fitted on thousands of simulated fights). The Stats tab and the minute between rounds chart it over the fight, knockdowns marked.",
      "Stance: a southpaw against an orthodox fighter (or a switch hitter who takes it when it suits) makes an open-stance fight, where the rear straight and the body kick to the open side land more for both and the jab less. In real fights neither stance wins more, and in the game neither does: real fighters carry their real stance.",
      "Three judges score every round, each with a leaning: to damage (the harder, cleaner shots), to volume (the strikes landed) or to grappling (takedowns and control); the report shows each one's. A home crowd sways some judges in close rounds: in real fights outside the United States the home fighter won 61% of the time and 66% of decisions, and in the game an even fight at home is worth about 55%.",
      "Why did it go that way? After each of your fights, three to five lines say what moved the result most, with their numbers: the plan, the gas tank, the cut, the scout's report, the corner's changes, the damage, and luck.",
      "Fouls happen: a warning first, then a point off every card; an accidental foul that ends a fight early is a no contest, a deliberate one a disqualification.",
      "Leave the fight screen and the fight waits, paused, where you left it, even after a reload. The result is saved the moment the fight ends.",
    ],
  },
  {
    id: "money",
    title: "Contracts and money",
    lede: "Purses, deals, pitches and what you keep.",
    lines: [
      "A contract is a number of fights at a show and a win purse. Out of every purse come the gym's cut, the manager's, licence fees, travel and tax; the UFC adds bonuses and fight-week pay.",
      "Small purses: on the way up a job beside training pays the rent and costs sessions. You choose how you live, can borrow money or take an advance on a purse, and a local show wants 40 tickets sold. A gym may offer a prospect a scholarship.",
      "Tax goes by where you live and what the year brought in after costs. A fighter from abroad has 30% of a purse in the US held back: an accountant can get that lowered, and files the return in January.",
      "Standing orders say yes to fight offers for you: every fight, only ranked opponents, or whatever your manager advises. The fight still comes to you to sign, with one thing to ask for first (more money, a guaranteed bonus, travel for the team, a main-card spot, a ranked opponent next, a later card), unless you switch that off. They're on the Contracts page.",
      "A champion sets the pace of the reign: safe (two defences a year), active (three), non-stop (four or more) or big fights only. When a main event falls out, the promotion may ask its champion to save the card; a no costs nothing.",
      "Ranked fighters and champions can ask for a card in their own country with them in the main event (on the Contracts page, under Matchmakers). The matchmaker answers in a few days, on the ranking, the form, the name and the market. A yes means five rounds, a better purse, and no other fight in the ten weeks before it.",
      ["Deals, renewals, rival offers and your manager's advice are on ", "Contracts", "/contracts"],
      "Pitch a fighter to a promotion from the Contracts page (a fighter's career needs a manager for it). Each promotion reads the fighter against its roster and what it needs and answers: an offer (a contract, or a one-fight deal: win it and the full deal follows), not yet with the bar to clear, or no. The UFC answers with its real routes: a Contender Series place, Road to UFC for Asia and Oceania, a contract only for those it would sign anyway.",
      "A pitch can also ask for a place on the list for late replacements, a card at home, a named opponent, or the next weight; a ranked fighter asks for the main event at home on the Contracts page instead. The same promotion takes calls about the same fighter again after 75 days (90 after a no); pitch a rival while under contract and your promotion hears of it.",
      "The PFL keeps a right to match: show it another offer and it can match it and keep the fighter.",
      "A champion from a bigger stage is promised a title fight on arrival, and the UFC approaches fighters before their contracts run out.",
      "Champions, top-five contenders and the names that sell can ask for clauses at the table: a rematch if the belt is lost, a bonus for every main event, a deal without the champion's clause (which otherwise keeps a champion on a fight at a time when the deal is done), and at the PFL a UFC out clause. With the money in the bank, a contract can be bought out to sign elsewhere, or to start a deal already signed for later.",
      ["Spare money can go into investments, or into a gym of your own with no cut from the purses (its members pay more the more famous you are; sell it whenever you like), on ", "Money", "/finances"],
    ],
  },
  {
    id: "rank",
    title: "Rankings and belts",
    lede: "How rankings move, and how belts are won, defended and lost.",
    lines: [
      "Rankings work like the UFC's rating model: who you beat counts most, a finish adds a little, activity helps, and a winner always moves above the fighter beaten. A win over a ranked fighter a division away ranks you there too.",
      "Champions only fight for their belts; a champion out long enough gets an interim title made, and one away too long is stripped. Every January the year's awards are handed out.",
      "Changing weight: the matchmaker answers with the first fight there, by name. Take it, ask once for somebody else, or stay. A frame tall and long enough for the division above goes up and keeps its level. A short one pays for it, whoever it is: speed, footwork and cardio go in carrying the weight, and the strength, the wrestling and the chin count for less against bigger opponents. One title fight up there costs the same as a move; going back down gives it all back.",
      "In the UFC the title fights go on the numbered cards. After a defence the champion names the next challenger from the cage, or, with a defence behind them or a big name, calls out the champion a weight up (or down): if the promotion makes it and the champion wins, two belts, and one has to be given up.",
      "The next challenger is named from the top three on a run: the run itself, the place in the rankings and the cards saved on short notice all count. A title eliminator's winner is next, and so is a contender put back a place by an immediate rematch. Once named, a fighter waits for the champion, with no short-notice calls; a champion out a long time means an interim belt instead. Gym mates fight only when both have agreed to.",
      "A legend can ask for a farewell fight from the profile's The end panel. The promotion says yes for a former champion (an interim belt counts), a challenger with two title fights in 15 fights there, a fan favourite with 25 fights on its cards, a star or a Hall of Famer; real careers before the world began count. The farewell goes high on a big card, in your own country when the promotion has a card there, pays half as much again, and you pick the opponent. Win or lose, you retire after it.",
      ["Every belt's history goes back to its first champion, the real reigns before the world began included, on ", "Titles", "/titles"],
      ["Lineages, records and the Hall of Fame are on ", "Legacy", "/legacy"],
    ],
  },
  {
    id: "manager",
    title: "Manager mode",
    lede: "Running an agency instead of one fighter.",
    lines: [
      "Run an agency instead of one fighter: scout fighters at every level, pitch to sign them, negotiate their deals and take your cut of their purses. Reputation, your cut and the stable you already have decide who says yes.",
      "A retired fighter can open an agency in the same world; a gym of their own comes along, and the clients train there with no gym cut.",
      "Specialists: a scout reads prospects truer, a matchmaking liaison lifts every pitch and hears what promotions need first, a contract lawyer writes better deals (and keeps the PFL's right to match out). The agency's standing with each promotion's matchmakers follows what its fighters do there.",
      "Start a bidding war for a free agent, or pitch two clients as a package. Promise a client the UFC, a title fight or a busy year: kept, they stay loyal; broken, other agencies get a hearing. Six other agencies sign the medallists and unbeaten prospects too.",
      "International Fight Week in Las Vegas every July: three meetings with the matchmakers, no waiting between calls.",
      ["What the promotions need this month, and the clients who fit, are on ", "Promotions", "/promotions"],
    ],
  },
  {
    id: "editor",
    title: "The editor",
    lede: "Change the real fighters and gyms outside the game, as in FIFA.",
    lines: [
      "The title screen's Editor makes your database: names, nationalities, bodies, gyms, potential and attributes of the real fighters, and the real gyms' names, places, coaches and levels. A change is kept at once.",
      "New career asks which data to start with: Official, or My database. A career keeps the data it began with.",
      "To change a career that's already going, open its menu (the ⋯ on the title screen) and pick Edit this world: its fighters and gyms, the world's own made-up ones too, without playing it.",
      "Your database and a career's changes travel as data-pack files: export one to keep or share it, and add one someone made.",
    ],
  },
  {
    id: "saves",
    title: "Saves and backups",
    lede: "Where careers live, and how to keep a copy.",
    lines: [
      "Careers save themselves in this browser (in the PC game, on the computer). The game keeps a backup each month of game time (the last three), which the title screen can restore from the career's menu; export the career now and then to keep a copy.",
      ["Export, import and the save button are in ", "Settings", "/settings"],
    ],
  },
];

/** The essentials, for a first read: what to press and where things are. */
const START: { icon: keyof typeof Icons; h: string; t: string; key?: string }[] = [
  { icon: "arrow", h: "Continue", t: "Moves the world on, up to a week. It stops for anything that needs you.", key: "Ctrl+Space" },
  { icon: "inbox", h: "Inbox", t: "Offers, contracts and decisions. One left too long is answered the careful way." },
  { icon: "training", h: "Training", t: "The focus you agree with the coach, the intensity and a technique to drill." },
  { icon: "glove", h: "Next fight", t: "The game plan, the camp, and the opponent's habits on tape." },
  { icon: "play", h: "Fight night", t: "Watch it live and corner round by round (keys 1 to 3), or simulate it." },
  { icon: "search", h: "Find anything", t: "Any page, fighter or promotion by name.", key: "Ctrl+K" },
  { icon: "arrow", h: "Keyboard and controller", t: "G then a letter opens a page (G I the inbox, G F the fight), [ and ] change tabs, and a controller plays the whole game: the d-pad moves, A presses, B goes back, Start continues.", key: "?" },
  { icon: "arrow", h: "Other sports", t: "Invitations to grappling, wrestling, sambo and the ring come to the inbox. They sharpen that part of the game (wrestling feeds the takedowns, jiu-jitsu the submissions) but tire and can hurt. Under a big contract, ask first: grappling is usually allowed, anything with strikes rarely." },
];

/** "Stance: a southpaw..." reads as a heading and its text: the words before a short colon in bold. */
function lead(text: string): ReactNode {
  const m = /^([^:.()]{3,32}):\s/.exec(text);
  return m ? <><b className="hp-lead">{m[1]}:</b> {text.slice(m[0].length)}</> : text;
}

/** The searched words marked. */
function mark(text: string, q: string): ReactNode {
  if (!q) return lead(text);
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return lead(text);
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

const lineText = (l: Part["lines"][number]) => (typeof l === "string" ? l : `${l[0]}${l[1]}.`);

export function Help({ outside = false }: { outside?: boolean }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(PARTS[0].id);
  const s = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      PARTS.map((p) => ({ ...p, lines: s.length < 2 ? p.lines : p.lines.filter((l) => lineText(l).toLowerCase().includes(s)) })).filter(
        (p) => s.length < 2 || p.lines.length || p.title.toLowerCase().includes(s),
      ),
    [s],
  );
  const hits = s.length < 2 ? null : shown.reduce((n, p) => n + p.lines.length, 0);

  // The contents follow the reading: the part on screen is lit.
  useEffect(() => {
    const els = PARTS.map((p) => document.getElementById(`help-${p.id}`)).filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (es) => {
        const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (v) setAt(v.target.id.replace("help-", ""));
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [shown]);

  const jump = (id: string) => document.getElementById(`help-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className={`hp${outside ? " hp-out" : ""}`}>
      {outside ? (
        <header className="band hp-top">
          <div className="wrap hp-top-in">
            <button className="hp-back" onClick={() => go("/")} aria-label="Back to the title screen"><Logo size={30} /></button>
            <div className="hp-top-h">
              <span className="hp-eyebrow">Before your first fight</span>
              <h1>How to play</h1>
            </div>
            <div className="hp-top-acts">
              <button className="btn sm ghost" onClick={() => go("/")}>Title screen</button>
              <button className="btn sm primary" onClick={() => go("/new")}>Start a career</button>
            </div>
          </div>
        </header>
      ) : (
        <Band word="Guide" eyebrow="New here?" title="How to play" sub="Everything in one page. Start with the six essentials; the rest is there when you need it." />
      )}
      <div className="wrap page-body hp-body">
        <aside className="hp-side">
          <label className="hp-search">
            {Icons.search()}
            <input type="search" placeholder="Search the guide" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the guide" />
          </label>
          {hits !== null && <p className="hp-hits">{hits ? `${hits} paragraph${hits === 1 ? "" : "s"} found` : "Nothing found"}</p>}
          <nav className="hp-toc" aria-label="Sections">
            {shown.map((p) => (
              <a key={p.id} href="#/help" className={at === p.id ? "on" : ""} aria-current={at === p.id ? "true" : undefined} onClick={(e) => { e.preventDefault(); jump(p.id); }}>
                <span>{String(PARTS.indexOf(PARTS.find((x) => x.id === p.id)!) + 1).padStart(2, "0")}</span>
                {p.title}
              </a>
            ))}
          </nav>
        </aside>
        <div className="hp-main">
          {s.length < 2 && (
            <section className="hp-start" aria-labelledby="hp-start-h">
              <h2 id="hp-start-h">Start here</h2>
              <p className="hp-lede">Eight things to know before the first week. Everything else in this guide can wait until it comes up.</p>
              <div className="hp-cards">
                {START.map((c) => (
                  <div key={c.h} className="hp-card">
                    <span className="hp-card-i">{Icons[c.icon]()}</span>
                    <div>
                      <b>{c.h}{c.key && <kbd>{c.key}</kbd>}</b>
                      <p>{c.t}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {shown.map((p) => (
            <section key={p.id} id={`help-${p.id}`} className="hp-part">
              <div className="hp-n">{String(PARTS.indexOf(PARTS.find((x) => x.id === p.id)!) + 1).padStart(2, "0")}</div>
              <h2>{p.title}</h2>
              <p className="hp-lede">{p.lede}</p>
              {p.lines.map((l, k) =>
                typeof l === "string" ? (
                  <p key={k}>{mark(l, s.length < 2 ? "" : s)}</p>
                ) : (
                  <p key={k} className="hp-go">
                    {l[0]}
                    {outside ? <b>{l[1]}</b> : <Link to={l[2]} className="textlink">{l[1]}</Link>}
                    .
                  </p>
                ),
              )}
            </section>
          ))}
          {!shown.length && <p className="hp-lede">Nothing in the guide matches “{q.trim()}”.</p>}
        </div>
      </div>
    </div>
  );
}
