// How to play: the game in one page, from the first week to a world title.

import { Link } from "../router";
import { Band } from "../art";

interface Part {
  id: string;
  title: string;
  lines: (string | [string, string, string])[];
}

/** A line, or [text before, link label, route] for a line that ends in a link. */
const PARTS: Part[] = [
  {
    id: "week",
    title: "The week",
    lines: [
      "Continue moves the world on, up to a week at a time (Ctrl+Space does it from any page). It stops for anything that needs you: an offer, a contract, an injury in camp, media day, the weigh-ins, fight night.",
      "The sidebar holds every page: your career on top, the sport below; fold it to a rail of icons from its foot. Ctrl+K (or Search in the top bar) jumps to any page, fighter or promotion by name. On a phone the five places you go most sit in the tab bar at the bottom, the rest under Menu.",
      ["Messages and decisions arrive in the ", "Inbox", "/inbox"],
      "A decision left unanswered is answered for you when it runs out, usually the careful way. The game saves by itself in a quiet moment and whenever you leave the tab.",
    ],
  },
  {
    id: "fighter",
    title: "Your fighter",
    lines: [
      "Attributes run from 1 to 20 and add up to the overall. A fighter grows toward a hidden ceiling until the prime, in the late twenties, and fades after it; scouting words on the fighter page hint at the room left.",
      ["Ten sessions a week, an intensity and a technique to drill are set on ", "Training", "/training"],
      "Better coaches make each session count for more, and elite coaching lifts how far training can take you (up to four points above your talent). So does the room: partners near your weight at your level or better, and a champion most of all. A private coach adds one-on-one time on top of the gym's coaches. Moving gyms costs money, a few weeks of settling in, and the year it takes to feel at home again; your manager says when a gym is holding you back. The walking weight drifts toward the target you set: a lighter one makes the cut easier, a heavier one adds strength.",
      "Three fighting styles shape how a fighter fights: how they strike, how they wrestle and how they grapple. A wrestler who rides and rarely tries a submission (Belal Muhammad, Merab Dvalishvili) is a different problem from a submission hunter (Charles Oliveira). Styles are trained like attributes, each with its own coach; switching keeps the old one in case you come back.",
      "The fighter page rates the three sides of the game (striking, wrestling, grappling) from 1 to 99, like the overall, each over the style it's done in.",
      "The week's fatigue shows under the plan: past 55 growth slows, past 70 it drops by a third and the injuries come, and past 80 the fighter is overtrained. A normal week settles around 50.",
      "Every fighter has a body clock. An early starter peaks around 27 and fades early; a late bloomer keeps learning into the thirties and peaks at 31 to 34, as Makhachev and Volkanovski did; a rare durable one goes on near 40. Knockout losses, hard cuts and overtraining bring the fade forward, and a nutritionist, a strength coach and good habits push it back: the Longevity panel on Training keeps count.",
      "Traits come from how a fighter fights and what the record shows: a granite chin, heavy hands, a fast starter or a diesel engine, a bleeder. A few are earned (comeback heart after winning from a knockdown, a big-fight fighter after three belt wins), and a granite chin can crack.",
      "Real fighters train at their real teams where their records name one, and a real gym's head coach is named only where one is on record; the rest train at the world's own gyms.",
    ],
  },
  {
    id: "ladder",
    title: "The road to a title",
    lines: [
      "Most careers start on an IMMAF amateur circuit, turn pro on a local show, and move up to the region's promotion, with rankings and a belt. From there: a Contender Series invitation, a direct UFC signing for a champion with a run of defences, or the PFL.",
      "Prospects from Asia and Oceania can be invited to Road to UFC: four brackets of eight every year, the opening round in May and the semifinals in August in Shanghai, the final on a UFC card, and a UFC contract for each winner. In a bracket, there are no other fights until you're out, and a fight level after three rounds goes to an extra round that decides it.",
      "The amateur circuits are ranked to ten at every weight. Each circuit's top four meet at its championship between March and September; each country sends its best-ranked amateur at the weight to the world championships, GAMMA's in October and IMMAF's in November (seniors and, at IMMAF's, juniors of 18 to 20). Rounds are fought on following days, with no elbows to the head and shin guards on; a fight level after three rounds goes to an extra round, as IMMAF's rules have it. Gold, silver and two bronzes.",
      ["The amateur rankings, the brackets and the medal tables are on ", "Amateur", "/amateur"],
      "Medals and a background at the top of another sport (an Olympic wrestler, a world sambo champion) open doors: the local shows call sooner, a world medallist goes straight to a pro debut at the regional promotion, and the first deal pays more.",
      "Retired fighters sometimes come back: a few a year, older for the time away.",
      "The world's first months follow the real calendar: the UFC's and the PFL's real events to February 2027 on their real dates and in their real venues, with their real fights booked between the roster's fighters (who wins is the game's). Your own fighter's real fight isn't booked for you: the matchmaker offers fights as usual.",
      "The matchmaker offers fights; turning them down has reasons and costs a little goodwill. When someone pulls out late the phone may ring with a short-notice call: less camp, more money, and the matchmaker remembers who said yes.",
      ["Call out a name or talk about a fight on ", "Media", "/media"],
    ],
  },
  {
    id: "camp",
    title: "Camp and fight week",
    lines: [
      ["A signed fight starts the camp. Set the fight plan (the style, the instructions, a plan B) on ", "Next fight", "/fight"],
      "Bring in partners who fight like the opponent (their striking, or their wrestling and grappling): what they copy is no surprise on the night. The coaches say which, from the game plan they expect.",
      "The range battle: a fight on the feet happens at long range (kicks, the jab, the teep), boxing range, inside (elbows, uppercuts, short hooks) or in the clinch (knees). Reach wins at long range and gets jammed inside, unless the style is built for close range: an elbow or knee fighter doesn't need reach in there, and in the clinch the taller fighter drives the knees up. The Next fight page shows each side's edge at every range and who's likelier to get the fight there; the plan's Range dial and the corner's \"Get inside!\" take it where you want it, and the way in can cost a teep to the chest.",
      "The ground battle: the Next fight page plays the fight 60 times with the plan as it stands and shows who gets it down, how long each spends on top and how often it ends in a submission. Change the plan and the numbers follow. The game plan marks with a red dot what the fighter's styles would choose on the mat, and says when the plan goes against them.",
      "The game plan matters more than the style. Every fighter has one to three habits (drops the hand after the jab, fades late, panics on his back...): a plan built to walk through them gives your fighter more, and a plan that plays into his strengths gives him more. The Next fight page grades the fit, and the commentary calls it when a habit pays off on the night.",
      "The film room: watch the opponent's fights (a few tapes a week) to find his habits, and study any finished fight from the Events pages. The camp drills the plan week by week; a big change late (another style, the wrestling turned round, a new target) costs much of that sharpness. After the fight the plan gets a grade.",
      "Difficulty (in Settings): Easy picks the plan and runs the corner for you. Normal is the classic game. Hard hides the coach's suggestion, the odds, his expected plan and the corner's tips; his habits are only what you find on tape, and you fill in a scouting sheet the camp prepares for. Very hard shows unstudied opponents' attributes as ranges, starts poorer, and their camps watch your tape: fight the same way every time and they'll be ready for it.",
      "Fight week brings media day and, for big fights, a press conference: what you say changes the hype, the rivalry and a little of the preparation. Miss weight at the scale and you lose part of the purse; a champion who misses is stripped.",
    ],
  },
  {
    id: "night",
    title: "Fight night",
    lines: [
      "Watch it live or simulate it. Live, the corner calls what it sees (answer with keys 1 to 3, or let the corner or instinct decide), you change what your fighter does round by round, and between rounds you use the minute and adjust the plan. On the mat the scorebug says what's going on: riding, passing, ground and pound, or a submission attempt from on top or off the back.",
      "The scorebug shows each side's chance to win from here: the betting line at first, then more and more the cards, the round under way and the state of both fighters (a model fitted on thousands of simulated fights). The Stats tab and the minute between rounds chart it over the fight, knockdowns marked.",
      "Stance: a southpaw against an orthodox fighter (or a switch hitter who takes it when it suits) makes an open-stance fight, where the rear straight and the body kick to the open side land more for both and the jab less. In real fights neither stance wins more, and in the game neither does: real fighters carry their real stance.",
      "Three judges score every round, each with a leaning: to damage (the harder, cleaner shots), to volume (the strikes landed) or to grappling (takedowns and control); the report shows each one's. A home crowd sways some judges in close rounds: in real fights outside the United States the home fighter won 61% of the time and 66% of decisions, and in the game an even fight at home is worth about 55%.",
      "Fouls happen: a warning first, then a point off every card; an accidental foul that ends a fight early is a no contest, a deliberate one a disqualification.",
      "Leave the fight screen and the fight waits, paused, where you left it, even after a reload. The result is saved the moment the fight ends.",
    ],
  },
  {
    id: "money",
    title: "Contracts and money",
    lines: [
      "A contract is a number of fights at a show and a win purse. Out of every purse come the gym's cut, the manager's, licence fees, travel and tax; the UFC adds bonuses and fight-week pay.",
      ["Deals, renewals, rival offers and your manager's advice are on ", "Contracts", "/contracts"],
      "Pitch a fighter to a promotion from the Contracts page (a fighter's career needs a manager for it). Each promotion reads the fighter against its roster and what it needs and answers: an offer (a contract, or a one-fight deal: win it and the full deal follows), not yet with the bar to clear, or no. The UFC answers with its real routes: a Contender Series place, Road to UFC for Asia and Oceania, a contract only for those it would sign anyway.",
      "A pitch can also ask for a place on the list for late replacements, a card at home, a named opponent, or the next weight. The same promotion takes calls about the same fighter again after 75 days (90 after a no); pitch a rival while under contract and your promotion hears of it.",
      "The PFL keeps a right to match: show it another offer and it can match it and keep the fighter.",
      "A champion from a bigger stage is promised a title fight on arrival, and the UFC approaches fighters before their contracts run out.",
      "Champions, top-five contenders and the names that sell can ask for clauses at the table: a rematch if the belt is lost, points of the pay-per-view, a deal without the champion's clause (which otherwise keeps a champion on a fight at a time when the deal is done), and at the PFL a UFC out clause. With the money in the bank, a contract can be bought out to sign elsewhere, or to start a deal already signed for later.",
      ["Spare money can go into investments, or into a gym of your own with no cut from the purses (its members pay more the more famous you are; sell it whenever you like), on ", "Money", "/finances"],
    ],
  },
  {
    id: "rank",
    title: "Rankings and belts",
    lines: [
      "Rankings work like the UFC's rating model: who you beat counts most, a finish adds a little, activity helps, and a winner always moves above the fighter beaten. A win over a ranked fighter a division away ranks you there too.",
      "Champions only fight for their belts; a champion out long enough gets an interim title made, and one away too long is stripped. Every January the year's awards are handed out.",
      "In the UFC the title fights go on the numbered cards. After a defence the champion names the next challenger from the cage, or, with a defence behind them or a big name, calls out the champion a weight up (or down): if the promotion makes it and the champion wins, two belts, and one has to be given up.",
      "A legend can ask for a farewell fight from the profile's The end panel. The promotion says yes for a former champion (an interim belt counts), a challenger with two title fights in 15 fights there, a fan favourite with 25 fights on its cards, a star or a Hall of Famer; real careers before the world began count. The farewell goes high on a big card, in your own country when the promotion has a card there, pays half as much again, and you pick the opponent. Win or lose, you retire after it.",
      ["Every belt's history goes back to its first champion, the real reigns before the world began included, on ", "Titles", "/titles"],
      ["Lineages, records and the Hall of Fame are on ", "Legacy", "/legacy"],
    ],
  },
  {
    id: "manager",
    title: "Manager mode",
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
    id: "saves",
    title: "Saves and backups",
    lines: [
      "Careers are saved in this browser. The game keeps a backup each month of game time (the last three), which the title screen can restore; export the career now and then to keep a copy outside the browser.",
      ["Export, import and the save button are in ", "Settings", "/settings"],
    ],
  },
];

export function Help() {
  return (
    <>
      <Band word="Guide" eyebrow="New here?" title="How to play" sub="The game in one page: the week, your fighter, the road to a title, fight night, money and belts." />
      <div className="wrap page-body">
        <nav className="help-toc" aria-label="Sections">
          {PARTS.map((p) => (
            <a key={p.id} href={`#/help`} onClick={(e) => { e.preventDefault(); document.getElementById(`help-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{p.title}</a>
          ))}
        </nav>
        <div className="help-grid">
          {PARTS.map((p, i) => (
            <section key={p.id} id={`help-${p.id}`} className="panel help-part">
              <div className="panel-b">
                <div className="help-n">{String(i + 1).padStart(2, "0")}</div>
                <h2>{p.title}</h2>
                {p.lines.map((l, k) =>
                  typeof l === "string" ? (
                    <p key={k}>{l}</p>
                  ) : (
                    <p key={k}>
                      {l[0]}
                      <Link to={l[2]} className="textlink">{l[1]}</Link>.
                    </p>
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
