// The guide's words: every part of the game, an answer at a time. A part is a page of its own
// (ui/pages/Help.tsx), an answer has a name to find it by, and the ones that belong to a page of the
// game lead there. Read inside a career and from the title screen before there is one.
//
// "{the pfl}" is the promotion by the name it has on the world's day: the PFL, MVP from 2027.

import { the, The } from "../../data/promotions";

export interface HelpLine {
  /** Its name in the address and for the ones that point here. */
  id: string;
  h: string;
  t: string;
  /** Where it is in the game: the link's words and the page. */
  to?: [string, string];
  /** Other words somebody could look for. */
  k?: string;
  /** The link only makes sense in one kind of career. */
  only?: "fighter" | "manager";
}

export interface HelpPart {
  id: string;
  group: string;
  title: string;
  /** What the part is about, in a line. */
  lede: string;
  lines: HelpLine[];
}

export const named = (s: string): string => s.replace(/\{([tT])he pfl\}/g, (_, t: string) => (t === "T" ? The("pfl") : the("pfl")));

export const HELP: HelpPart[] = [
  {
    id: "week",
    group: "First things",
    title: "The week",
    lede: "Continue moves time on, and the game stops whenever it needs you.",
    lines: [
      { id: "continue", h: "Continue", t: "Moves the world on, up to a week at a time. Ctrl+Space does it from any page. It stops for anything that needs you: an offer, a contract, an injury in camp, media day, the weigh-ins, fight night.", k: "time day advance next space" },
      { id: "skip", h: "Skipping ahead", t: "Skip, beside Continue: to fight week, two weeks, a month or three months in one go. It stops early for a fight night, a decision or a fight camp starting, and then one page tells you what went on while you were away.", k: "fast forward simulate months away" },
      { id: "first-camp", h: "The guided first camp", t: "A first career can start with one: seven steps from the first offer to the purse, with the head coach's line beside each control. An agency has four of its own, and so has a promotion's first card under a new owner. It's a switch on New career's first screen, and Skip the guide ends it at any point.", k: "tutorial learn beginner steps" },
      { id: "pages", h: "Finding your way", t: "Every page is in the menu on the left, with a number where something waits: today, the messages and the calendar first, then the fight, the fighter, the people, the business and the sport. The place you're in stands open; point at another and its pages come up beside it. The pin in the bar keeps a page in the menu. Ctrl+K, or Search, jumps to any page, option, fighter or promotion by name. The browser's Back returns a page as you left it: the search, the filters, the order of a table, your place on it. On a phone the places you go most sit at the bottom beside Continue, and the rest is under Menu.", k: "menu navigation search jump back phone" },
      { id: "messages", h: "Messages and decisions", t: "Everything written to you arrives in Messages. What needs an answer stands on Today as well, and either place will do. Every answer says what it does before you pick it: what it costs, how likely it is to work, and what the team thinks of it.", to: ["Open Messages", "/inbox"], k: "inbox mail decision choice odds" },
      { id: "same", h: "The same from now on", t: "Media day, the face-off, the microphone, tickets and tournament invitations come back every camp. Tick the box under the answers and yours is given for you from then on; the message says so and can ask you again. Settings lists them all under Who answers what.", to: ["Who answers what", "/settings"], k: "always automatic delegate responsibilities team media stop asking" },
      { id: "calendar", h: "The days ahead", t: "The strip in the bar shows the next nine days, with a mark on each that has something in it, and the calendar the whole month: fights, camps, the press, the scale, titles, and the last day of every answer.", to: ["The calendar", "/calendar"], k: "calendar dates schedule month plan" },
      { id: "since", h: "What changed", t: "After a Continue, Today says what moved while the days went by: what grew, who won, who wrote, what was answered for you.", k: "since digest summary news" },
      { id: "unanswered", h: "Left unanswered", t: "A decision nobody answers is answered for you when it runs out, usually the careful way. An invitation (the microphone in the cage, the press conference, a month abroad) holds nothing up: Today shows it with its last day, and after that it counts as a no.", k: "ignore expire deadline" },
      { id: "keys", h: "Keyboard and controller", t: "G and then a letter opens a page (G I for Messages, G F for the fight), [ and ] change tabs, the number keys pick an answer in a conversation, and ? lists it all. A controller plays the whole game: the d-pad moves, A presses, B goes back, Start continues.", k: "shortcuts gamepad xbox playstation" },
      { id: "saving", h: "Saving", t: "The game saves by itself in a quiet moment and whenever you leave the tab. Copies, backups and files are under Saves and backups at the end of this guide.", k: "save quit" },
      { id: "difficulty", h: "Difficulty", t: "Easy picks the plan and runs the corner for you. Normal is the classic game. Hard hides the coach's suggestion, the odds, the opponent's expected plan and the corner's tips, and nobody writes a report unless you pay a scout: otherwise you know what you find on tape. Very hard shows opponents you haven't studied as ranges, starts poorer, and their camps watch your tape: fight the same way every time and they'll be ready for it. Settings compares all four line by line, and changing it counts from the next camp.", to: ["Compare them in Settings", "/settings"], k: "easy normal hard very" },
      { id: "look", h: "Colours, sound and the whole screen", t: "Six colour schemes, a palette for colour-blind eyes, the sound part by part, and the game on the whole screen (Alt+Enter). They're under Settings, on the title screen as well.", to: ["Look and sound", "/settings?tab=look"], k: "theme dark light night charcoal full screen volume" },
      { id: "surprises", h: "The unexpected", t: "A fire alarm at the hotel, a coach stuck at an airport, a storm that moves the card, a hacked account, a stranger with money and a favour to ask. Each is a decision, and each answer costs or earns something real. Settings says how often they come.", k: "events twist life random chaos calm" },
    ],
  },
  {
    id: "talk",
    group: "First things",
    title: "People",
    lede: "Everybody around you can be talked to, and they remember what you said.",
    lines: [
      { id: "who", h: "Who there is", t: "Your head coach, your manager, the matchmaker, your main sparring partner, somebody at home, a reporter, a rival, your own staff, and in an agency every client. They come to you with things, one at a time, and you can go to them with yours.", to: ["Sit down with somebody", "/talk"], k: "conversation talk coach manager family reporter rival" },
      { id: "answers", h: "Answering", t: "You answer in words, and what you say goes somewhere: it can end the talk, change its subject, or come back at you months later. Point at an answer and it shows what it would do before you give it: the trust, the money, the camp. (Settings can hide that.)", k: "dialogue choices reply effect preview hint" },
      { id: "gamble", h: "An answer that can go two ways", t: "A joke at the wrong moment, a bet, a demand: some answers carry a chance, with the good end and the bad one beside it. How somebody stands with you moves the odds. The dice are rolled when you say it, and not again.", k: "risk chance odds dice" },
      { id: "subjects", h: "Bringing something up", t: "Everybody has a handful of things you can raise yourself: the plan, the weight, the old days, a bet, money for home, a word off the record. One or a few in a day, more with somebody close, and then give it a few days.", to: ["Go to somebody", "/talk"], k: "topics ask start conversation" },
      { id: "wants", h: "What they'd like of you", t: "Now and then somebody wants something: tape watched before fight week, a rest, a call on a Sunday. It's said once and stands on their card. Nothing waits on it, but they see it when you do it, and when you don't.", k: "wish request want" },
      { id: "standing", h: "What it's worth", t: "How somebody stands with you works in small, steady ways, and it says so under their name: a coach or a partner on your side makes the weeks in the gym count for up to 3% more (and 3% less if they aren't), a manager who likes you argues better, somebody at home picks you up when your morale is low, a reporter tells your wins better, a client waits out a bad year.", k: "relationship mood trust loyalty" },
      { id: "vows", h: "Your word", t: "Say you'll do something and it's written down with a last day: spar with the kid, make the weight, take the fight. Keep it and they trust you more. Break it, and it's the first thing they bring up.", k: "promise vow" },
      { id: "stories", h: "Long stories", t: "Some things take months. The kid who sweeps the mats, a knee you haven't told anybody about, money for somebody at home, the weeks after a knockout, a reporter who follows you for a season. No more than two at once, and the last chapter depends on the first ones.", k: "story arc chapter" },
      { id: "waiting", h: "Nobody holds the calendar", t: "A talk never stops Continue. People wait a week or three, then they stop waiting, and some of them mind.", k: "ignore miss" },
      { id: "pace", h: "Line by line, or at once", t: "Conversations come a line at a time, as people speak; a click or Space brings the rest. Settings can show them whole.", to: ["Change it in Settings", "/settings?tab=look"], k: "speed fast text" },
    ],
  },
  {
    id: "fighter",
    group: "The fighter",
    title: "Getting better",
    lede: "How a fighter grows, and ages: attributes, the week, the gym and the body clock.",
    lines: [
      { id: "attributes", h: "Attributes", t: "They run from 1 to 20 and add up to the overall. A fighter grows toward a hidden ceiling through the twenties, holds the prime to about 32 (a little longer for the heavier men and the women) and fades after it; the scouting words on the fighter page hint at the room left.", to: ["Your fighter's page", "/fighter"], only: "fighter", k: "overall potential ceiling prime peak" },
      { id: "sides", h: "The three sides", t: "The fighter page rates striking, wrestling and grappling from 1 to 99, like the overall, each over the style it's done in.", k: "rating pillar striking wrestling grappling" },
      { id: "week", h: "The training week", t: "The head coach builds each week's ten sessions from the focus you agree, round the camp, the taper, the fatigue and any injury, and says why. The intensity and a technique to drill are yours. Write the week yourself if you'd rather.", to: ["This week's training", "/training"], k: "sessions focus intensity plan" },
      { id: "fatigue", h: "Fatigue", t: "It stands under the week's plan. Past 55 growth slows, past 70 it drops by a third and the injuries come, and past 80 the fighter is overtrained. A normal week settles around 50.", k: "tired overtraining rest injury" },
      { id: "coaches", h: "Coaches and partners", t: "Better coaches make each session count for more, and elite coaching lifts how far training can take you, up to four points above your talent. So does the room: partners near your weight at your level or better, and a champion most of all. A private coach adds one-on-one time on top of the gym's own.", k: "sparring partners gym room private coach" },
      { id: "gyms", h: "Changing gyms", t: "It costs money, a few weeks of settling in, and the year it takes to feel at home again. The gym finder says how each room would suit you and why one might say no, and your manager says when a gym is holding you back.", to: ["Find a gym", "/training?tab=gym"], k: "move gym switch" },
      { id: "real-gyms", h: "Real teams", t: "Real fighters train at their real teams where their records name one, and a real gym's head coach is named only where one is on record. The rest train at the world's own gyms.", k: "real gym head coach" },
      { id: "weight", h: "Walking weight", t: "It drifts toward the target you set. A lighter one makes the cut easier, a heavier one adds strength.", to: ["Set the target", "/training?tab=body"], k: "walk weight body mass" },
      { id: "heavies", h: "Heavyweights", t: "The class has a limit and no weight: a heavyweight can be anything from 206 lb to 265, and most have nothing to cut. Ten pounds lighter is quicker feet and a deeper tank; ten heavier is strength, power and a better chin. Neither is better, only different. The few who walk over 265 have to make it like everybody else.", to: ["Set the target", "/training?tab=body"], k: "heavyweight 265 225 light heavy size speed" },
      { id: "clock", h: "The body clock", t: "Every fighter has one. An early starter peaks in the late twenties and starts to fade at about 30; a late bloomer keeps learning into the thirties and holds the prime to about 34, as Makhachev and Volkanovski did; a rare durable one goes on near 40. Knockout losses, hard cuts and overtraining bring the fade forward, and a nutritionist, a strength coach and good habits push it back. Longevity, in Training under Body and weight, keeps count.", to: ["Longevity", "/training?tab=body"], k: "age aging decline fade longevity" },
      { id: "sports", h: "Other sports", t: "Invitations to grappling, wrestling, sambo and the boxing ring come in Messages. They sharpen that part of the game (wrestling feeds the takedowns, jiu-jitsu the submissions) but tire, and can hurt. Under a big contract, ask first: grappling is usually allowed, anything with strikes rarely.", k: "bjj superfight boxing sambo wrestling crossover adcc" },
      { id: "tests", h: "Drug tests", t: "The UFC and {the pfl} test at random all year, and about eight UFC fighters a year fail, as many as in the real programme's last years. It means a suspension of six months to two years, a recent win overturned, and a belt gone. Yours only fails if you take something nobody has checked.", k: "doping usada positive suspension banned" },
    ],
  },
  {
    id: "styles",
    group: "The fighter",
    title: "Styles and skills",
    lede: "How a fighter fights, what they know, and how well they think in there.",
    lines: [
      { id: "styles", h: "Three fighting styles", t: "How a fighter strikes, how they wrestle and how they grapple: 77 styles, no two alike. A wrestler who rides and rarely tries a submission (Belal Muhammad, Merab Dvalishvili) is a different problem from a submission hunter (Charles Oliveira). Styles are trained like attributes, each with its own coach, and switching keeps the old one in case you come back.", to: ["The styles", "/training?tab=styles"], k: "style boxer kickboxer wrestler jiu-jitsu" },
      { id: "getup", h: "Getting back up", t: "Two styles want nothing from the floor but to leave it: the escape wrestler and the technical stand-up. With the game plan's order for the bottom on Get up at once, no submissions are tried from underneath at all: the hips and the hands work on standing, the neck and the back are looked after, and it costs breath.", k: "escape stand up bottom guard submission bjj wall walk" },
      { id: "techniques", h: "Techniques", t: "Forty moves with three levels each: in the game plan, thrown more and cleaner, second nature. Drill one, let the week's sessions bring the others, or learn it in a fight. What's known has to be kept sharp too, so the more a fighter knows, the longer the next one takes.", to: ["The moves", "/fighter/techniques"], only: "fighter", k: "moves drill level" },
      { id: "iq", h: "Fight IQ in the cage", t: "A fighter works the opponent out as the fight goes. The reads build every round (faster with fight IQ, a thinking style or the Thinking fighter trait, slower against a smart or unpredictable opponent) and bring sharper counters, cleaner shots and the range that's working. Two smart fighters make a slower, closer fight; a low fight IQ panics when hurt or tired and doesn't always take in the corner. A thinking fighter knows the scorecards in the last round, and remembers the first fight in a rematch. The fight report shows each round's reads.", k: "iq reads smart adapt" },
      { id: "thinking", h: "The thinking styles", t: "Adaptive boxer, Long-and-short kickboxer, Distance tactician, Feinting kicker, Sanda tactician, Timing wrestler, Grip-fighting tactician and Strategic grappler are built on fight IQ: tagged in the style picker, trained in the film room as much as in sparring, and taught faster by a smart head coach. Fight IQ keeps growing into the thirties while the speed goes. A smart fighter in another style shows a Fight IQ twist.", k: "iq tactician strategic" },
      { id: "traits", h: "Traits", t: "They come from how a fighter fights and what the record shows: a granite chin, heavy hands, a fast starter or a diesel engine, a bleeder. A few are earned (comeback heart after winning from a knockdown, a big-fight fighter after three belt wins), and a granite chin can crack.", k: "trait chin power signature" },
    ],
  },
  {
    id: "team",
    group: "The fighter",
    title: "Your team",
    lede: "The people you hire beyond the gym: what their numbers do, what they cost, and trust.",
    lines: [
      { id: "jobs", h: "Eight jobs", t: "A head coach of your own, striking, wrestling and grappling coaches, a strength coach, a nutritionist, a scout and a publicist. The page says which one would help most now, with the reason, the gain and the price. The market shows who would work with you, what each would add and what they cost, with the head coach's pick marked.", to: ["Your team", "/team"], k: "hire staff coach nutritionist scout publicist" },
      { id: "numbers", h: "Their numbers", t: "Each person has three, and each does a job, from how fast a session teaches to how well the gas tank peaks on the night. Point at one to read what it does.", k: "staff rating" },
      { id: "head", h: "A head coach of your own", t: "Takes a share of every purse instead of a wage, builds the week and the game plan, and leads the corner. Their read of a fight comes with how sure they are, and it can be wrong: the Team page keeps count.", k: "head coach read plan corner" },
      { id: "trust", h: "Trust and morale", t: "Trust runs between the fighter and each person; morale is the fighter's own. Both have their reasons beside them. Time, wins and listening build them. Missed wages cost, and so does overruling someone who was right. After a big win people ask for more, other camps come for the good ones, and somebody with no trust left walks.", k: "morale happy leave resign" },
    ],
  },
  {
    id: "camp",
    group: "The fight",
    title: "Fight camp",
    lede: "From a signed fight to fight week: the people, the weeks, the trip and the cut.",
    lines: [
      { id: "start", h: "A camp starts", t: "With a signed fight. It has four pages: the camp, the opponent, the game plan and fight week, with both corners and the odds on top of all four. When an order of yours signed the fight, Continue stops for the camp, so it's never missed.", to: ["Your next fight", "/fight"], k: "camp next fight" },
      { id: "choices", h: "What a camp costs", t: "It's paid for at the start and never locked: sparring partners, the place, partners who copy the opponent and the cut can change any week. Each choice says its price and what it does on the night. A change costs the difference for the weeks left, and counts for those weeks only.", to: ["The camp", "/fight?tab=camp"], k: "price sparring partners place away altitude change" },
      { id: "copies", h: "Partners who fight like them", t: "Bring in people who do what the opponent does, their striking or their wrestling and grappling: what they copy is no surprise on the night. The coaches say which, from the game plan they expect.", k: "sparring opponent style copy" },
      { id: "weeks", h: "The weeks ahead", t: "The camp is drawn week by week with what arrives in each, the fatigue and the sharpness across them, and how ready you'd be on the night, part by part. The team says what's wrong while there's still time to fix it.", k: "timeline readiness sharpness taper" },
      { id: "cut", h: "The weight cut", t: "Three ways down. The standard water cut is what most do. The big late cut brings more size back overnight and drains more, with a bigger chance of missing. Dieting down early leaves nearly nothing to cut and gives a little size away. None of them is best: it depends on how much there is to lose and who's across from you. The camp says the odds of missing before you choose.", k: "weight water miss scale rehydrate size" },
      { id: "hydration", h: "ONE's hydration test", t: "ONE tests hydration before the scale: cut too much water and you fail it. Its classes are set near walking weight instead, so its lightweight is 170 lb.", k: "one championship hydration" },
      { id: "abroad", h: "A fight abroad", t: "Fly in for fight week, as most do and the promotion pays, or go ten days or three weeks early at your own cost. A body clock moves about an hour a day flying east and an hour and a half flying west, and thin air takes about three weeks. The head coach asks when it would tell on the night; the camp has the choice for every trip.", k: "travel jet lag altitude fly early" },
      { id: "hurt", h: "Hurt in camp", t: "Healed just in time, after a concussion or weeks lost: carry on with what's left of the camp, or ask for a later card. The doctor's message says which card and how likely a yes is, and a no changes nothing. An injury that outlasts the camp is another matter: fight through it, ask for a later date (a no puts you out of the fight), or pull out. Said yes to fighting hurt? Think again from the Camp page whenever you like; the doctors ask once more in fight week.", k: "injury concussion postpone pull out withdraw" },
      { id: "rehab", h: "Rehab", t: "Hurt under a UFC contract, the UFC Performance Institute can take the rehab and bring you back about 15% sooner. The choice is on the injury card.", k: "injury performance institute recover" },
      { id: "between", h: "Nothing booked", t: "Then the fight page says who the matchmaker would look at next for you, which cards still have room, and why an offer hasn't come: the rest a promotion gives, an injury, a suspension, or cards that are full. Asking for a fight can bring one sooner.", to: ["Between fights", "/fight"], k: "no fight offer waiting" },
    ],
  },
  {
    id: "plan",
    group: "The fight",
    title: "The opponent and the plan",
    lede: "What you can find out about them, and what you tell your fighter to do about it.",
    lines: [
      { id: "report", h: "The scout's report", t: "What kind of fighter the opponent is, how they fight, the weak spot, whether they fade, and their habits, each marked sure, likely or a hunch. It comes in three parts over the camp, the camp prepares for what it says, and it can be wrong, a sure line too. Your gym's analyst writes it, or a scout of your own, paid by the camp, who sees more.", to: ["The opponent", "/fight?tab=opponent"], k: "scouting opponent analyst weakness" },
      { id: "tape", h: "The film room", t: "Watch the opponent's fights, a few tapes a week, to find the habits and to check the report. Any finished fight can be studied from its card.", k: "tape film watch study" },
      { id: "plan", h: "The game plan", t: "It matters more than the style. Every fighter has one to three habits (drops the hand after the jab, fades late, panics on the back): a plan built to walk through them gives your fighter more, and a plan that plays into the opponent's strengths gives the opponent more. Every instruction says what it does, the page grades the fit, and the commentary calls it when a habit pays off on the night.", to: ["The game plan", "/fight?tab=plan"], k: "instructions tactics habits strategy" },
      { id: "played", h: "Two hundred fights", t: "Beside the plan the fight is played 200 times with the camp and the plan as they stand: how often it's won and how, who gets it down, how long each spends on top. Change the plan and the numbers follow. On Hard and Very hard they stay hidden.", k: "simulation odds chance preview" },
      { id: "range", h: "The range battle", t: "A fight on the feet happens at long range (kicks, the jab, the teep), boxing range, inside (elbows, uppercuts, short hooks) or in the clinch (knees). Reach wins at long range and gets jammed inside, unless the style is built for close range: an elbow or knee fighter doesn't need reach in there, and in the clinch the taller fighter drives the knees up. The page shows each side's edge at every range and who's likelier to get the fight there. The plan's Range dial and the corner's \"Get inside!\" take it where you want it, and the way in can cost a teep to the chest.", k: "reach distance inside clinch long" },
      { id: "ground", h: "The ground battle", t: "The game plan marks with a red dot what the fighter's styles would choose on the mat, and says when the plan goes against them.", k: "mat wrestling grappling top bottom" },
      { id: "never", h: "Takedowns on Never", t: "It means never: no shots, no trips, no sweeping a caught kick, in a fight watched, simulated or skipped to the end.", k: "no takedown" },
      { id: "risk", h: "Risk", t: "A real gamble. Turned up, your shots land harder and so do the opponent's; turned down, you land a little softer and get hit less. A fighter who gets stung can be drawn into a brawl and leave the plan, which is what the brawlers want. The corner sees it and calls it, and any careful shout (slow it down, cover up, use the jab, circle off the fence, counter) brings the plan back.", k: "brawl aggressive safe" },
      { id: "late-change", h: "Changing it late", t: "The camp drills the plan week by week. A big change close to the fight (another style, the wrestling turned round, a new target) costs much of that sharpness. After the fight the plan gets a grade.", k: "change plan prepare" },
    ],
  },
  {
    id: "night",
    group: "The fight",
    title: "Fight week and fight night",
    lede: "The scale, the walk, the corner, the judges, and what comes after the bell.",
    lines: [
      { id: "fight-week", h: "Fight week", t: "One line of days, and whoever needs you has the page: media day, the last training, the scale, the face-off, the walk. Miss weight and you lose part of the purse; a champion who misses is stripped. When the opponent misses, you choose: take the fight and some of their money, ask for more, or refuse it.", to: ["Fight week", "/fight?tab=week"], k: "weigh-in scale miss faceoff" },
      { id: "watch", h: "Watch it or simulate it", t: "Live, the corner calls what it sees and you answer (keys 1 to 3), or let the corner or instinct decide. You change what your fighter does as the round goes (the calls that suit the moment are lit), and between rounds you use the minute and adjust the plan.", k: "live simulate corner calls" },
      { id: "minute", h: "The minute between rounds", t: "The coach says what they saw, and you say what the minute is for: getting the breath back, closing a cut, clearing the head, or tactics. Each says what it gives before you pick.", k: "corner between rounds cutman recover" },
      { id: "chance", h: "The chance to win", t: "The scoreboard shows each side's chance from here: the betting line at first, then more and more the cards, the round under way and the state of both fighters (a model fitted on thousands of simulated fights). A chart follows it over the fight, knockdowns marked. On the mat the scoreboard says what's going on: riding, passing, ground and pound, or a submission attempt from on top or off the back.", k: "win probability odds chart scorebug" },
      { id: "stance", h: "Stance", t: "A southpaw against an orthodox fighter (or a switch hitter who takes it when it suits) makes an open-stance fight, where the rear straight and the body kick to the open side land more for both and the jab less. In real fights neither stance wins more, and in the game neither does. Real fighters carry their real stance.", k: "southpaw orthodox switch" },
      { id: "judges", h: "Three judges", t: "Each has a leaning: to damage (the harder, cleaner shots), to volume (the strikes landed) or to grappling (takedowns and control). The report shows each one's. A home crowd sways some judges in close rounds: in real fights outside the United States the home fighter won 61% of the time and 66% of decisions, and in the game an even fight at home is worth about 55%.", k: "decision scorecards rounds home crowd" },
      { id: "cards", h: "The cards read out", t: "A decision is read one judge at a time, as in the cage. The rest of the game keeps quiet about it until the last card.", k: "decision split" },
      { id: "why", h: "Why did it go that way?", t: "After each of your fights, three to five lines say what moved the result most, with their numbers: the plan, the gas tank, the cut, the scout's report, the corner's changes, the damage, and luck.", k: "reasons report lose lost loss win won" },
      { id: "finishes", h: "How fights end", t: "Finishes follow the weight class, as in the real records: in the UFC about a third of women's flyweight fights end early and two thirds at light heavyweight. A slugger still finishes more than a technician, and a mismatch ends early more often than an even fight. Main events and title fights go five rounds, and both sides pace them: a careful first round, less on every shot from the fourth on, and a corner that hardly ever stops one with a belt on it.", k: "knockout submission decision finish rate five rounds title" },
      { id: "fouls", h: "Fouls", t: "A warning first, then a point off every card. An accidental foul that ends a fight early is a no contest, a deliberate one a disqualification.", k: "eye poke groin disqualified no contest" },
      { id: "leave", h: "Leaving in the middle", t: "The fight waits, paused, where you left it, even after a reload. The result is saved the moment the fight ends.", k: "pause resume reload" },
      { id: "after", h: "After the bell", t: "The microphone, the press and the doctor, then one page with the result, the new ranking, the purse, what it taught and the round-by-round report.", k: "result report bonus medical" },
    ],
  },
  {
    id: "press",
    group: "The fight",
    title: "Press and rivals",
    lede: "What you say sells the fight, warms a rivalry, and gets answered.",
    lines: [
      { id: "room", h: "In front of the press", t: "Media day comes in fight week, a press conference for the big fights, and the questions after a fight on the night itself. The room has a mood. An answer can bring a second question, or the other corner to the microphone; you choose how to stand at the face-off; and the next morning there are headlines made of what was said. It moves the hype, the rivalry and a little of the preparation.", k: "media day press conference interview" },
      { id: "sells", h: "How a fight sells", t: "Both names, the belt, the rankings and the bad blood, part by part with what each is worth. More interest means a bigger night: more eyes, more followers, and better money to ask for next time.", to: ["Press and rivals", "/media"], k: "hype interest pay per view" },
      { id: "callout", h: "Calling somebody out", t: "The names worth calling come with the reason and the chance of a yes. You read the words before you say them, in three tones. Go too far above your place and the fans laugh. One call-out every ten days, or nobody listens.", to: ["Pick a name", "/media"], k: "call out challenge respect trash" },
      { id: "argument", h: "When they answer", t: "What comes back can be answered: push it, make a joke of it, ask for the contract, or put the phone away. It stays open three days and goes four rounds at most. Every round brings heat, and once the fans have had enough of it, the day comes closer.", k: "argue feud reply twitter" },
      { id: "heat", h: "What heat is worth", t: "A cold rivalry pays nothing. From 30 up, the offer comes with a grudge bonus, and it grows with the heat: about a fifth on top at 50, two fifths at 100. Each rivalry keeps its whole story: the words, the fights and how it stands between you.", k: "rivalry grudge bonus trilogy" },
      { id: "real", h: "Real people", t: "A real fighter's answer is told, not quoted: the game doesn't put words in anybody's mouth.", k: "quote" },
      { id: "bmf", h: "The BMF title", t: "Popular, exciting, established names can be put forward for it, on the UFC's numbered cards. The race for it shows on Press and rivals.", k: "baddest" },
      { id: "followers", h: "Popularity", t: "Wins, finishes, big stages and a good answer bring followers. Popularity brings sponsors, better offers and the main card, and it fades when nobody sees you.", k: "followers fans fame" },
    ],
  },
  {
    id: "ladder",
    group: "The career",
    title: "The road up",
    lede: "How a career climbs, from an amateur circuit to the UFC.",
    lines: [
      { id: "steps", h: "The ladder", t: "Most careers start on an IMMAF amateur circuit, turn pro on a local show, and move up to the region's promotion, with rankings and a belt. From there: a Contender Series invitation, a direct UFC signing for a champion with a run of defences, or {the pfl}. Promotions shows every rung and the one you're on.", to: ["The promotions", "/promotions"], k: "career path progress ufc" },
      { id: "offers", h: "Fight offers", t: "The matchmaker offers fights. Turning one down has reasons to pick from and costs a little goodwill. Before you say yes you can ask for one thing (more money, a guaranteed bonus, travel for the team, a main-card spot, a ranked opponent next, a later card), and a no to that never takes the fight away.", k: "accept decline matchmaker" },
      { id: "short-notice", h: "Short notice", t: "When someone pulls out late the phone may ring: less camp, more money, and the matchmaker remembers who said yes. A loss on short notice is forgiven more easily than most.", k: "replacement late call" },
      { id: "goals", h: "Goals", t: "A career goes by chapters: a goal for the next stretch, picked from three that fit where you are. Met in time it pays (a sponsor's bonus, the fans, morale), and missed it stings. Every January there's the year in review.", k: "chapter goal target year review" },
      { id: "circuit", h: "The amateur circuits", t: "Ranked to ten at every weight. Each circuit's top four meet at its championship between March and September; each country sends its best-ranked amateur at the weight to the world championships, GAMMA's in October and IMMAF's in November (seniors and, at IMMAF's, juniors of 18 to 20). Rounds are fought on following days, with no elbows to the head and shin guards on; a fight level after three rounds goes to an extra round, as IMMAF's rules have it. Gold, silver and two bronzes.", to: ["The amateur scene", "/amateur"], k: "immaf gamma amateur medal championship bracket" },
      { id: "medals", h: "Medals open doors", t: "A medal, or a background at the top of another sport (an Olympic wrestler, a world sambo champion): the local shows call sooner, a world medallist goes straight to a pro debut at the regional promotion, and the first deal pays more.", k: "medal olympic pedigree background" },
      { id: "rtu", h: "Road to UFC", t: "Prospects from Asia and Oceania can be invited: four brackets of eight every year, the opening round in May and the semifinals in August in Shanghai, the final on a UFC card, and a UFC contract for each winner. In a bracket there are no other fights until you're out, and a fight level after three rounds goes to an extra round that decides it.", k: "asia oceania tournament bracket" },
      { id: "one", h: "ONE's five series", t: "ONE Championship runs five kinds of card. The numbered nights, four a year, have most of the belts. ONE Fight Night is once a month in Bangkok, ONE SAMURAI once a month in Japan, and The Inner Circle is the members' late show. Friday Fights, every week at Lumpinee, is the proving ground: a newcomer signs for it, and three wins in a row, or two with a finish, bring the main roster's US$100,000 contract.", to: ["The five series", "/promotions/one"], k: "one championship samurai friday fights inner circle lumpinee fight night" },
      { id: "gp", h: "Grand Prix", t: "Eight fighters at one weight over most of a year, {the pfl} in even years and ONE in odd ones. The best-ranked who aren't the champion are invited. The winner takes the prize, the trophy and the next shot at the belt.", k: "tournament million bracket" },
    ],
  },
  {
    id: "rank",
    group: "The career",
    title: "Rankings and belts",
    lede: "How rankings move, and how belts are won, defended and lost.",
    lines: [
      { id: "model", h: "How rankings move", t: "They work like the UFC's rating model: who you beat counts most, a finish adds a little, activity helps, and a winner always moves above the fighter beaten. A loss a weight up or on short notice costs half as much.", to: ["The rankings", "/rankings"], k: "ranking points climb" },
      { id: "two-weights", h: "A win a weight away", t: "A win over a ranked fighter a division away ranks you there too, and counts at home: beat the #5 a weight up and you are worth at least the #7 spot at your own weight (the #9 for a win a weight down).", k: "two divisions ranked" },
      { id: "next-shot", h: "Who gets the next shot", t: "The next challenger is named from the top three on a run: the run itself, the place in the rankings and the cards saved on short notice all count. A title eliminator's winner is next, and so is a contender put back a place by an immediate rematch. Once named, a fighter waits for the champion, with no short-notice calls; a champion out a long time means an interim belt instead. Gym mates fight only when both have agreed to.", k: "title shot contender eliminator" },
      { id: "champions", h: "Being champion", t: "Champions only fight for their belts. A champion out long enough gets an interim title made, and one away too long is stripped. In the UFC the title fights go on the numbered cards. A champion from a bigger stage is promised a title fight on arrival.", k: "champion interim stripped defence" },
      { id: "pace", h: "The pace of a reign", t: "A champion sets it: safe (two defences a year), active (three), non-stop (four or more) or big fights only. When a main event falls out, the promotion may ask its champion to save the card; a no costs nothing.", to: ["Set it on Contracts", "/contracts"], k: "active defences reign" },
      { id: "second-belt", h: "A second belt", t: "After a defence the champion names the next challenger from the cage, or, with a defence behind them or a big name, calls out the champion a weight up (or down). If the promotion makes it and the champion wins: two belts, and one has to be given up.", k: "double champion champ" },
      { id: "moving", h: "Changing weight", t: "The matchmaker answers with the first fight there, by name. Take it, ask once for somebody else, or stay. A frame tall and long enough for the division above goes up and keeps its level. A short one pays for it, whoever it is: speed, footwork and cardio go in carrying the weight, and the strength, the wrestling and the chin count for less against bigger opponents. One title fight up there costs the same as a move; going back down gives it all back.", to: ["What a move would bring", "/training?tab=body"], k: "move up down weight class division" },
      { id: "home", h: "A main event at home", t: "Ranked fighters and champions can ask for a card in their own country with them in the main event. The matchmaker answers in a few days, on the ranking, the form, the name and the market. A yes means five rounds, a better purse, and no other fight in the ten weeks before it.", to: ["Ask on Contracts", "/contracts"], k: "headline country home card" },
      { id: "farewell", h: "A farewell fight", t: "A legend can ask for one on the profile, in the Story tab, under The end. The promotion says yes for a former champion (an interim belt counts), a challenger with two title fights in 15 fights there, a fan favourite with 25 fights on its cards, a star or a Hall of Famer; real careers before the world began count. The farewell goes high on a big card, in your own country when the promotion has a card there, pays half as much again, and you pick the opponent. Win or lose, you retire after it.", k: "retire last fight legend" },
      { id: "awards", h: "Awards and records", t: "Every January the year's awards are handed out. Legacy says where you stand on the all-time list and in the record book, who is next to break a record, and how far the Hall of Fame is.", to: ["Legacy", "/legacy"], k: "hall of fame goat record fighter of the year" },
      { id: "lineages", h: "Every belt's history", t: "Back to its first champion, the real reigns before the world began included.", to: ["The titles", "/titles"], k: "lineage champions history" },
    ],
  },
  {
    id: "world",
    group: "The career",
    title: "The world around you",
    lede: "Real dates and real people, what the game makes up, and how the sport changes.",
    lines: [
      { id: "calendar", h: "The first months are real", t: "The UFC's, the PFL's and KSW's real events to February 2027 are on their real dates and in their real venues, with their real fights booked between the roster's fighters (who wins is the game's). Your own fighter's real fight isn't booked for you: the matchmaker offers fights as usual.", to: ["The calendar", "/events"], k: "real events cards dates" },
      { id: "who-is-real", h: "Who is real", t: "The UFC's and the PFL's rosters (MVP's from 2027), and KSW's champions, contenders and regulars with a Wikipedia article. The rest of the regional scene, the local shows and the amateurs are the game's own.", k: "real fighters roster ksw" },
      { id: "mvp", h: "The PFL becomes MVP", t: "On 1 January 2027, as in real life (Most Valuable Promotions). The fighters, the contracts, the rankings and the belts carry over; its cards are numbered from then on (MVP MMA 2, 3 and so on), and a belt won before that day stays a PFL belt in the records.", k: "pfl mvp most valuable promotions jake paul" },
      { id: "comebacks", h: "Comebacks", t: "Retired fighters sometimes come back: a few a year, older for the time away.", k: "retired return" },
      { id: "sport-moves", h: "The sport moves too", t: "Eras come and go with the style the champions win with, the rules change now and then (what the judges look for, how the weigh-ins are done), and promotions rise and fall with their purses. The Legacy page keeps the timeline.", to: ["The timeline", "/legacy"], k: "era rules history prestige" },
      { id: "follow", h: "Following somebody", t: "Press Follow on any fighter's page, or in the card that opens when you rest on a name. Their next fights and results show on Today, and the news can show them alone.", to: ["The news", "/news"], k: "follow star favourite" },
    ],
  },
  {
    id: "deals",
    group: "Business",
    title: "Contracts",
    lede: "Deals, the negotiating table, pitches and standing orders.",
    lines: [
      { id: "contract", h: "A contract", t: "A number of fights at a show purse and a win purse, up a step with every win, until a date. The page opens with the offer on the table or the deal you have, and one table says how every promotion sees you.", to: ["Your contract", "/contracts"], k: "deal purse show win" },
      { id: "table", h: "The negotiating table", t: "An offer is talked over with the matchmaker, face to face. Name a number, or write down what you'd sign. Give a reason: a true one moves the number, once, and nobody listens to more than three. Say you've somebody else on the line: it can work, and it can be checked. Let your manager talk. Stand up: they stop you with something better, or they don't. How patient they are is on the page, and what was said stays on the offer.", k: "negotiate counter bluff offer matchmaker" },
      { id: "advice", h: "What your manager thinks", t: "Is it a fair number, what they'd still pay, and what to ask for, with the reasons. A better manager is nearer the truth.", k: "adviser advice manager" },
      { id: "manager", h: "Managers", t: "Take 10, 15 or 20% of every purse and of what sponsors pay, the better ones more. A good one opens the talks higher, reads an offer truer, and can call promotions for you. Without one you speak for yourself.", to: ["Hire one on Contracts", "/contracts"], only: "fighter", k: "agent hire commission percent" },
      { id: "clauses", h: "Clauses", t: "Champions, top-five contenders and the names that sell can ask for them: a rematch if the belt is lost, a bonus for every main event, a deal without the champion's clause (which otherwise keeps a champion on a fight at a time when the deal is done), and at {the pfl} a UFC out clause.", k: "rematch champion clause out bonus" },
      { id: "match", h: "The right to match", t: "{The pfl} keeps one: show it another offer and it can match it and keep the fighter.", k: "match offer pfl" },
      { id: "leaving", h: "Leaving early", t: "With the money in the bank a contract can be bought out, to sign elsewhere or to start a deal already signed for later. And the UFC approaches fighters before their contracts run out.", k: "buyout buy out approach free agent" },
      { id: "pitch", h: "Pitching yourself", t: "A fighter's career needs a manager for it. Each promotion reads the fighter against its roster and what it needs, and answers: an offer (a contract, or a one-fight deal: win it and the full deal follows), not yet with the bar to clear, or no. The UFC answers with its real routes: a Contender Series place, Road to UFC for Asia and Oceania, a contract only for those it would sign anyway.", k: "pitch promotion sign" },
      { id: "pitch-asks", h: "What else to ask for", t: "A place on the list for late replacements, a card at home, a named opponent, or the next weight; a ranked fighter asks for the main event at home instead. The same promotion takes calls about the same fighter again after 75 days (90 after a no). Pitch a rival while under contract and your promotion hears of it.", k: "request ask replacement list" },
      { id: "orders", h: "Standing orders", t: "They say yes to fight offers for you: every fight, only ranked opponents, or whatever your manager advises. The fight still comes to you to sign, with one thing to ask for first, unless you switch that off.", k: "automatic accept every fight" },
      { id: "matchmakers", h: "The matchmaker's opinion", t: "Built by saying yes, fighting well and helping out, spent by saying no and missing weight. It decides how soon the phone rings, and Contracts says what moved it.", k: "rapport relationship goodwill" },
      { id: "job", h: "How safe your place is", t: "Losing streaks, age and price against popularity and rank. When a promotion starts to think about letting you go, the page says so, with the reasons.", k: "cut released job security" },
    ],
  },
  {
    id: "money",
    group: "Business",
    title: "Money",
    lede: "What a purse leaves, how to live on it, and what the bank allows.",
    lines: [
      { id: "purse", h: "What a purse leaves", t: "Out of every purse come the gym's cut, the manager's, licence fees, travel and tax; the UFC adds bonuses and fight-week pay. Money shows the next one line by line before you fight, lost and won.", to: ["Your money", "/finances"], k: "cut tax net take home" },
      { id: "small", h: "Small purses", t: "On the way up a job beside training pays the rent and costs sessions. You choose how you live, can borrow money or take an advance on a purse, and a local show near home wants 40 tickets sold. A gym may offer a prospect a scholarship.", k: "job work loan advance tickets scholarship" },
      { id: "bank", h: "Below zero", t: "The bank lets the account go there only so far: more at a bigger promotion, with bigger purses and with a fight booked. Past that the rent still goes out, but nothing you choose to buy does, and the bank writes with the ways back: waiting for a purse, a repayment plan, a job, cutting back. After three month-ends it makes its own plan, and if that fails it's bankruptcy: the debts are gone, and for three years nobody lends.", k: "overdraft debt bankrupt loan broke" },
      { id: "tax", h: "Tax", t: "Goes by where you live and what the year brought in after costs. A fighter from abroad has 30% of a purse in the US held back: an accountant can get that lowered, and files the return in January.", k: "tax accountant withholding" },
      { id: "sponsors", h: "Sponsors", t: "They come with popularity, a belt and a finish people talk about, pay by the month, and stop when a fighter is out of sight. Some offers are better refused, and the message says why.", k: "sponsorship brand merchandise" },
      { id: "invest", h: "Spare money", t: "It can go into investments: about 6% a year over the long run, with months that fall.", k: "invest savings" },
      { id: "own-gym", h: "A gym of your own", t: "No gym cut from your purses, and members who pay more the more famous you are. Three sizes, and it can be sold whenever you like.", to: ["Open one on Money", "/finances"], k: "own gym buy sell" },
    ],
  },
  {
    id: "agency",
    group: "Business",
    title: "Running an agency",
    lede: "Several fighters instead of one: find them, sign them, speak for them.",
    lines: [
      { id: "what", h: "What it is", t: "Scout fighters at every level, sit down with them, negotiate their deals and take your cut of their purses. Messages and pages speak about the client by name. A client's own life, fines, loans and gifts are the client's money, not the office's.", to: ["Your clients", "/agency"], only: "manager", k: "manager mode agency stable" },
      { id: "worth", h: "Worth a call", t: "Scouting opens with the fighters who are good or about to be and likely enough to listen, with the reason for each. The whole sport and the fifty best amateurs are a tab away.", to: ["Scouting", "/scouting"], only: "manager", k: "scout prospect find" },
      { id: "sit", h: "Signing somebody", t: "It's a sit-down. They ask about what matters to them: what you take, who you know, how you treat the others, what happens when they lose. What you answer is held against what's true, so a good record talks for you. Then the papers, a promise, a lower cut, or another day. If you know what you want, go straight to the papers.", k: "sign pitch convince" },
      { id: "cut", h: "Your cut", t: "Every client keeps the one agreed when they signed. What the office asks of new ones is another number, and moving it changes nobody's contract. A client's own can be talked about again twice a year: down is a thank-you, up has to be earned.", k: "commission percent share" },
      { id: "promises", h: "Promises", t: "Promise a client the UFC, a title fight or a busy year: kept, they stay loyal; broken, other agencies get a hearing. Six other agencies sign the medallists and unbeaten prospects too.", k: "promise loyal rival agency" },
      { id: "office", h: "The office", t: "More agents, more clients. A scout reads prospects truer, a matchmaking liaison lifts every pitch and hears what promotions need first, a contract lawyer writes better deals (and keeps {the pfl}'s right to match out). The page says whether it pays, and an agent can be let go again.", to: ["The office", "/agency?tab=office"], only: "manager", k: "agents staff scout liaison lawyer" },
      { id: "market", h: "The matchmakers and you", t: "The agency's standing with each promotion follows what its fighters do there. What the promotions need this month is on the same page, with the clients who fit.", to: ["The market", "/agency?tab=market"], only: "manager", k: "needs standing market" },
      { id: "auction", h: "Bidding wars and packages", t: "Start a bidding war for a free agent, or pitch two clients as a package.", k: "auction free agent package" },
      { id: "ifw", h: "International Fight Week", t: "Las Vegas, every July: three meetings with the matchmakers, no waiting between calls.", k: "las vegas july" },
      { id: "client-end", h: "When a client stops", t: "From the thirties on, one may come to the office and say it's enough. Back the decision, ask for one last fight, or ask for another year, which a contented client may give once. The agency can bring it up first on the client's page, in the Story tab, under The end.", k: "retire client end" },
    ],
  },
  {
    id: "ways",
    group: "Business",
    title: "Other ways to play",
    lede: "How a career starts, what comes after it, and a promotion with your name on the door.",
    lines: [
      { id: "door", h: "The gym door", t: "A new career can start with a talk instead of a form: you walk into a gym, a coach asks, and what you answer makes the fighter. Any answer can be taken back, everything can still be changed by hand before the first day, and the coach remembers what you said that night.", k: "new career create fighter start" },
      { id: "pro", h: "Taking over a pro", t: "Any fighter on the real rosters: by ready lists (champions, the top five, 24 and under, unbeaten, 37 and over) or by name.", k: "real fighter takeover champion" },
      { id: "challenges", h: "Challenges", t: "Hardcore: three professional losses and it's over. Belt collector: win the belts of three regional promotions. No scene: a garage gym and nothing else.", k: "hardcore collector garage" },
      { id: "own", h: "Owning a promotion", t: "A regional one can be bought with career money. You book the main events (the matchmaker suggests some, with what each does to the room and the profit) and set the ticket price. Sold-out rooms grow the name, half-empty ones cost it, and every card's books are kept. It takes three to five years to pay for itself, less when it's run well, and it can be sold.", to: ["Own a promotion", "/promoter"], k: "promoter buy tickets shows profit" },
      { id: "afterwards", h: "After the last fight", t: "Four doors in the same world: open an agency under your own name (a gym of your own comes along, and the clients train there with no gym cut), coach one young fighter in a gym with your name on it, start a new fighter with your savings behind them, or watch it go on. A promotion may offer a seat in its commentary booth, too.", k: "retire agency coach booth commentator protege" },
    ],
  },
  {
    id: "editor",
    group: "The game",
    title: "The editor",
    lede: "Change the real fighters and gyms outside the game, as in FIFA.",
    lines: [
      { id: "database", h: "Your database", t: "The title screen's Editor makes it: names, nationalities, bodies, gyms, potential, attributes, fighting styles and how well they know them, and the real gyms' names, places, coaches and levels. Lists go by promotion and weight class, or search by name.", k: "edit fighters gyms data" },
      { id: "back", h: "Putting it back", t: "A change is kept as you make it, with what stood there before beside it. One can be put back, or all of them at once.", k: "undo reset original" },
      { id: "which", h: "Which data a career uses", t: "New career asks: the official database, or yours. A career keeps the data it began with.", k: "official my database" },
      { id: "world", h: "A career's own world", t: "Settings, or the career's row on the title screen, opens the editor on a career that's already going: its fighters and gyms, the world's own made-up ones too, without playing it.", to: ["Open it from Settings", "/settings?tab=saves"], k: "edit this world save" },
      { id: "scenarios", h: "What if", t: "Six scenarios for a career's world: every belt vacant, a golden generation, a legend's last run, a title shot tomorrow, a league with money, champion against champion. Each says who it would touch before you play it.", k: "scenario vacant golden comeback superfight" },
      { id: "packs", h: "Data packs", t: "Your database and a career's changes travel as files: export one to keep or share it, and add one someone made.", k: "export import share file" },
    ],
  },
  {
    id: "saves",
    group: "The game",
    title: "Saves and backups",
    lede: "Where careers live, and how to keep a copy.",
    lines: [
      { id: "where", h: "Where they are", t: "Careers save themselves in this browser (in the PC game, on the computer). Clearing the browser's data clears them too, so export one now and then.", k: "browser storage lost" },
      { id: "copies", h: "Copies and backups", t: "Keep up to ten copies of a career under names of your own, to come back to. The game keeps a backup each month of game time as well, the last three. Both open from Settings and from the career's row on the title screen.", to: ["Saves", "/settings?tab=saves"], k: "copy backup restore load" },
      { id: "files", h: "As a file", t: "Export a career to keep it somewhere safe or go on with it on another computer; the title screen opens it again, or drop the file anywhere on it.", k: "export import move" },
      { id: "sheets", h: "As spreadsheets", t: "Every fighter with their attributes, the rankings, every result and the career statistics can be saved as CSV files for Excel, Google Sheets or Numbers.", to: ["Saves", "/settings?tab=saves"], k: "csv excel stats" },
      { id: "broken", h: "If something goes wrong", t: "If a part of a day ever fails, the game skips it, notes it and goes on, and a page that can't be drawn says so while the rest keeps working. Settings lists what went wrong, with a button to copy the details and pass them on.", to: ["The list", "/settings?tab=game"], k: "error bug crash fault" },
    ],
  },
];

/** What to know before the first week, in the order it comes up. */
export const ESSENTIALS: { h: string; t: string; key?: string; at: [part: string, line: string] }[] = [
  { h: "Press Continue", t: "It moves the world on, up to a week, and stops when somebody needs you.", key: "Ctrl+Space", at: ["week", "continue"] },
  { h: "Answer what's on Today", t: "Offers, contracts, decisions. Each answer says what it does first.", at: ["week", "messages"] },
  { h: "Agree the week", t: "Tell the coach what to work on. The coach builds ten sessions from it.", at: ["fighter", "week"] },
  { h: "Set the camp and the plan", t: "Who you spar with, how you cut, how you fight. Two hundred fights show what it's worth.", at: ["camp", "start"] },
  { h: "Fight", t: "Watch it live and corner it (keys 1 to 3), or simulate it. Then read why it went that way.", at: ["night", "watch"] },
  { h: "Talk to people", t: "The coach, the press, somebody at home. They remember what you tell them.", at: ["talk", "who"] },
  { h: "Mind the money", t: "A purse is smaller than it looks. Money shows what the next one leaves.", at: ["money", "purse"] },
  { h: "Find anything", t: "Any page, option, fighter or promotion by name.", key: "Ctrl+K", at: ["week", "pages"] },
];

/** A line by its part and name. */
export function helpLine(part: string, line: string): HelpLine | undefined {
  return HELP.find((p) => p.id === part)?.lines.find((l) => l.id === line);
}

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’]/g, "'");

export interface HelpHit {
  part: HelpPart;
  line: HelpLine;
  score: number;
}

/**
 * The answers that hold every word asked for: the ones named after it first, then the ones that say it.
 * When none holds them all, the ones that hold the most.
 */
export function searchHelp(q: string): HelpHit[] {
  const words = plain(q).split(/[^\p{L}\p{N}'+]+/u).filter((x) => x.length > 1 && !STOP.has(x));
  if (!words.length) return [];
  const hits: (HelpHit & { n: number })[] = [];
  for (const part of HELP)
    for (const line of part.lines) {
      const [h, k, t, p] = [plain(line.h), plain(line.k ?? ""), plain(named(line.t)), plain(part.title)];
      let score = 0;
      let n = 0;
      for (const w of words) {
        const at = new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[+]/g, "\\+")}`, "u");
        const s = at.test(h) ? 8 : at.test(k) ? 5 : at.test(t) ? 2 : at.test(p) ? 1 : 0;
        if (s) n++;
        score += s;
      }
      if (score) hits.push({ part, line, score, n });
    }
  const most = Math.max(0, ...hits.map((x) => x.n));
  return hits.filter((x) => x.n === most).sort((a, b) => b.score - a.score);
}

/** Words that ask, and say nothing about what. */
const STOP = new Set(["how", "do", "does", "did", "the", "to", "in", "is", "it", "my", "can", "what", "why", "when", "where", "who", "an", "and", "or", "of", "for", "on", "you", "your", "are", "be", "get", "should", "work", "works", "mean", "about", "me", "with"]);
