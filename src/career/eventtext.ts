// The words around an unexpected event: why it is happening now, and a line or two of scene
// that reads differently for an amateur, a regional pro and a name on the big stage, for a
// fighter nobody knows and a star, at home or abroad. The event's own text (career/life.ts,
// career/twists.ts) still says what is happening and what each choice costs; this says why
// it reached this fighter, this week. Nothing here puts words in a real person's mouth: the
// lines are about the fighter, the scene and the people the game made up.

import { countryOf } from "../data/countries";
import { PROMOTIONS, the } from "../data/promotions";
import type { Fighter, FighterCareer, World } from "../model/types";
import { rankOf, firstName } from "../world/core";

export interface StoryCtx {
  w: World;
  f: Fighter;
  fc: FighterCareer;
  /** Amateur (and the tryouts), the local and regional shows, or the big stage. */
  tier: "am" | "small" | "big";
  promo: string;
  /** Days to the booked fight, if any. */
  days: number | null;
  rank: number | null;
  star: boolean;
  known: boolean;
  country: string;
  home: string;
  /** Fights won (positive) or lost (negative) in a row. */
  streak: number;
  /** Training away from the home country. */
  abroad: boolean;
}

export function storyCtx(w: World, f: Fighter, fc: FighterCareer): StoryCtx {
  const t = f.promo ? PROMOTIONS[f.promo].tier : "amateur";
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const gym = w.gyms[f.gym];
  return {
    w,
    f,
    fc,
    tier: t === "amateur" || t === "tryout" ? "am" : t === "local" || t === "regional" ? "small" : "big",
    promo: f.promo ? PROMOTIONS[f.promo].short : "the amateur circuit",
    days: b && b.status === "booked" && !b.pending ? b.day - w.day : null,
    rank: rankOf(w, f),
    star: f.pop >= 50,
    known: f.pop >= 25,
    country: countryOf(f.country)?.name ?? f.country,
    home: f.hometown || "home",
    streak: f.streak ?? 0,
    abroad: !!gym && gym.country !== f.country,
  };
}

const lv = (s: StoryCtx, am: string, small: string, big: string) => (s.tier === "am" ? am : s.tier === "small" ? small : big);
const fame = (s: StoryCtx, nobody: string, known: string, star: string) => (s.star ? star : s.known ? known : nobody);
/** Where the next fight is: "23 days out from the next fight", or "with no fight booked". */
const camp = (s: StoryCtx) => (s.days !== null ? `${s.days} days out from the next fight` : "with no fight booked");
/** The same as a clause that can follow "you're". */
const youre = (s: StoryCtx) => (s.days !== null ? `you're ${s.days} days out from the next fight` : "there's no fight booked yet");
const run = (s: StoryCtx) =>
  s.streak >= 3 ? `on a ${s.streak}-fight win streak` : s.streak <= -2 ? `on a ${-s.streak}-fight losing streak` : s.streak > 0 ? "coming off a win" : s.streak < 0 ? "coming off a loss" : "between fights";

interface Words {
  why: (s: StoryCtx) => string;
  more?: (s: StoryCtx) => string;
}

export const EVENT_WORDS: Record<string, Words> = {
  // ---------- career/life.ts ----------
  supplement: {
    why: (s) => `A long block of training, ${camp(s)}, and the body is slow to bounce back between sessions. That's when the powders come out.`,
    more: (s) => lv(s, "Nobody at this level tests, but the habit you start now is the one you bring to the pros.", "The commission at this level tests now and then; the big leagues test everyone.", "On this stage the testers can knock at six in the morning, any morning."),
  },
  fans: {
    why: (s) => `${fame(s, "A small but loyal following", "The following has grown", "The following is huge")}, and you're ${run(s)}: the fan club wants ${s.streak < 0 ? "to show it's still there" : "its moment"}.`,
    more: (s) => fame(s, `A dozen people and a cake, in a function room in ${s.home}.`, "A hall booked, a queue expected, phones out.", "Security, a barrier and a line round the block."),
  },
  hospital: {
    why: (s) => `Your name means something in ${s.home} now, and the hospital's community team noticed the last fight.`,
    more: (s) => fame(s, "The local paper would send someone.", "The local news would send a camera.", "The national news would pick it up."),
  },
  sparclash: {
    why: (s) => `Hard rounds in the gym, ${camp(s)}, and everyone's tired and short-tempered.`,
    more: (s) => lv(s, "In a small amateur room everyone sees everything, and talks.", "In a gym this size it splits the room into sides.", "In a big gym it reaches the coaches, the other pros and, sooner or later, the press."),
  },
  matediv: {
    why: (s) => `You're both climbing the same division, ${run(s)}, and somebody asked the question out loud.`,
    more: (s) => lv(s, "On the amateur circuit it could happen at any open tournament.", "The regional promotion would love to sell it.", "The promotion has the rankings to make it, and the fans would buy it."),
  },
  cageside: {
    why: (s) => `${s.rank !== null && s.rank > 0 && s.rank <= 10 ? `Ranked #${s.rank}, you're the kind of name the cameras look for.` : "The promotion wants faces in the front row."} And ${youre(s)}.`,
    more: (s) => fame(s, "A seat near the cage, and a chance to be seen.", "A seat where the cameras cut to between fights.", "The seat next to the champion's corner, chosen on purpose."),
  },
  champface: {
    why: () => "You were cageside, and the new champion knows who's next in line.",
    more: (s) => fame(s, "Most of the arena doesn't know your face yet; the broadcast is about to show it.", "The crowd knows exactly who you are.", "The arena turns to look before the champion even says the name."),
  },
  viral: {
    why: (s) => `The last fight is still fresh: you're ${run(s)}, and a clip of it caught fire.`,
    more: (s) => lv(s, "Amateur footage, filmed on a phone from the stands, and somehow everywhere.", "The promotion's clip, with ten times its usual views.", "Every MMA page has posted it; the promotion has it on the main account."),
  },
  podcast: {
    why: (s) =>
      s.streak < 0
        ? `You're ${run(s)}, and ${fame(s, "a comeback is a story a small show can tell", "people want to hear how you bounce back", "everyone wants to hear how you bounce back")}.`
        : `You're ${run(s)} and ${fame(s, "people are starting to ask who you are", "people want to hear you talk", "everyone wants the interview")}.`,
    more: (s) => fame(s, "A small show, but the host knows the sport.", "A show the fighters listen to.", "One of the biggest shows in combat sports, three hours long."),
  },
  shadysponsor: {
    why: (s) => `Money's tight between fights${s.tier !== "big" ? " at this level" : ""}, and a sponsor that pays up front finds you.`,
    more: (s) => lv(s, "It's more money than an amateur sees in a year.", "It's more than the last show money.", "It isn't much at this level, but it's the name on the shorts that people will see."),
  },
  sparscare: {
    why: (s) => `Hard sparring, ${camp(s)}: the knee took a bad angle in a scramble.`,
    more: (s) => (s.days !== null && s.days < 45 ? "Close enough to the fight that every day off counts." : "Far enough from a fight that there's time to look after it."),
  },
  cutwarning: {
    why: (s) => `The scale this morning, ${camp(s)}, and the weight isn't coming down as planned.`,
    more: (s) => lv(s, "In the amateurs a miss means no bout at all.", "A miss at this level costs a share of the purse and the promotion's patience.", "On the big stage a miss is a fine, a headline and a question mark over the division."),
  },
  family: {
    why: (s) => `${s.abroad ? `You're training a long way from ${s.country}, and` : "Camp leaves little time for home, and"} the phone rings at an odd hour.`,
    more: (s) => (s.days !== null && s.days < 42 ? "It lands in the middle of a camp, which makes every choice harder." : "There's no fight close, at least, so time is the one thing there is."),
  },
  aicallout: {
    why: (s) => `You're ${run(s)}${s.rank !== null && s.rank > 0 ? `, ranked #${s.rank}` : ""}: ${s.streak < 0 ? "that's when the callers line up" : "that makes you a name worth calling out"}.`,
    more: (s) => lv(s, "It's a post on a local page, but people are sharing it.", "The regional press has picked it up.", "The MMA sites have it, and the promotion's matchmaker has seen it."),
  },
  robbery: {
    why: () => "The scorecards are in, and the replays are everywhere.",
    more: (s) => lv(s, "Amateur judging is a lottery, and everyone in the hall knows it.", "The regional commission's judges are about to get a lot of mail.", "The broadcast's own analysts had it the other way."),
  },
  hometown: {
    why: (s) => `${s.home} has been following every fight, and you're ${run(s)}.`,
    more: (s) => fame(s, "The council wants a small ceremony at the town hall.", "An open-top bus has been mentioned.", "The mayor wants a parade and a street named after you."),
  },
  film: {
    why: (s) => `${fame(s, "A casting director spotted the fight footage", "Your face is known enough now", "You're famous enough")} for a film studio to call.`,
    more: (s) => fame(s, "A small part, two days on set.", "A speaking part in an action film.", "A real role, the kind with your name on the poster."),
  },
  staph: {
    why: (s) => `Mats are only as clean as the last mop, and ${youre(s)}.`,
    more: () => "Every fighter has had it, and every fighter knows someone who let it get bad.",
  },
  cuthospital: {
    why: () => "The last cut went too far: water, salt and heat, and the body said no.",
    more: (s) => lv(s, "In the amateurs nobody checks the cut; this was always the risk.", "The promotion's doctor wants a word before the next booking.", "The promotion has rules about this now, and it will be watching."),
  },
  flu: { why: () => "Fight week, a plane, a hotel, a hundred hands to shake: the bug found you." },
  concussion: {
    why: (s) => `Hard sparring, ${camp(s)}: a clean shot in the last round, and the room went fuzzy.`,
    more: () => "The doctors say the brain needs time the body doesn't feel it needs.",
  },
  oldtear: {
    why: () => "The commission's scans before the fight read further back than the last camp.",
    more: (s) => lv(s, "", "The regional commission's doctor has seen this before.", "The promotion's own doctors want a second opinion before anything is signed."),
  },
  fixafter: {
    why: () => "The shoulder has held up through the fights, just. Now there's a gap in the schedule.",
    more: (s) => lv(s, "An amateur can take months off without losing a contract.", "Months out at this level means someone else takes your spot on the next cards.", "Months out on the big stage means the rankings move on without you."),
  },
  coachoffer: {
    why: (s) => `You're ${run(s)}, and ${s.streak < 0 ? "that's when a fighter listens to a new voice" : "good coaches go looking for fighters on the way up"}.`,
    more: (s) => lv(s, "One-on-one coaching would be a first at this level.", "It's the kind of help the regional pros rarely get.", "The top names have this, and pay for it."),
  },
  legendcamp: {
    why: (s) => `You're ${run(s)} in a division the legend knows well.`,
    more: (s) => fame(s, "A legend who doesn't need to help a fighter nobody knows, and wants to anyway.", "Help from someone whose fights you grew up watching.", "Two names in one gym: the cameras will follow."),
  },
  gymchamp: {
    why: (s) => `${s.rank !== null && s.rank > 0 ? `You're ranked #${s.rank}` : "You're climbing"}, and the belt sits with someone from your own gym.`,
    more: () => "Gyms have split over less.",
  },
  managercut: {
    why: (s) => `${s.streak < 0 ? "Win or lose" : `You're ${run(s)}`}, the purses are bigger, and your manager has noticed.`,
    more: (s) => lv(s, "At this level a manager mostly makes calls.", "A good manager is the difference between a regional deal and a big one.", "On this stage the manager's deals are worth more than any single fight."),
  },
  partnerleaves: {
    why: () => "Gyms lose fighters to bigger gyms, and a rival gym came calling.",
    more: (s) => lv(s, "In a small room, one partner gone is a gap every week.", "The best partners always go to the bigger gyms.", "At the top, a partner who knows your game is now a partner for someone else."),
  },
  poach: {
    why: (s) => `You're ${run(s)}${s.rank !== null && s.rank > 0 ? `, ranked #${s.rank}` : ""}, and the other promotions keep lists.`,
    more: (s) => lv(s, "", "A bigger stage is a big jump from the regional shows.", "A rival league with money to spend wants a name from this roster."),
  },
  sponsorwar: {
    why: (s) => `${fame(s, "A rising name", "A known name", "One of the faces of the sport")}, ${s.streak < 0 ? "win or lose" : run(s)}: sponsors pay for that.`,
    more: (s) => fame(s, "Two offers at once is new: a year ago there were none.", "Brands compare you with the other names now.", "Your agent has a spreadsheet for this kind of thing."),
  },
  documentary: {
    why: (s) => `${youre(s).charAt(0).toUpperCase()}${youre(s).slice(1)}, and ${fame(s, "a young director wants a story nobody has told yet", "a production company wants a fighter on the way up", "a streaming service wants the camp of a star")}.`,
    more: (s) => lv(s, "Cameras in an amateur's camp: the story is the climb.", "The story is the regional fighter trying to break through.", "The story is the camp before a fight on the biggest stage."),
  },
  holdout: {
    why: (s) => `${s.streak < 0 ? "You're one of the best at your weight" : `You're ${run(s)}`}, and your deal pays like you're not. The contract has fights left, but leverage doesn't last.`,
    more: (s) => lv(s, "", "Regional promotions remember who held out, and who didn't.", "Big promotions have let stars sit out rather than pay. They have also paid."),
  },
  visa: {
    why: (s) => `The fight is abroad, ${camp(s)}, and the embassy has questions about the paperwork.`,
    more: (s) => `Travelling on a passport from ${s.country}, the queue is longer than anyone planned for.`,
  },
  badclip: {
    why: () => "Someone was filming, the way someone always is now.",
    more: (s) => fame(s, "It's not huge, yet.", "It's on every MMA page by the afternoon.", "It's trending by lunchtime, and the promotion has called twice."),
  },
  celebrity: {
    why: (s) => `${fame(s, "A clip of your training went round", "Your fights get shared by people outside the sport", "Everyone wants a picture with you")}, and a famous name wants in.`,
    more: (s) => (s.days !== null && s.days < 42 ? "It would be in the middle of a camp, with cameras." : "There's no fight close, so the timing is easy."),
  },
  crossover: {
    why: (s) => `You're ${fame(s, "known enough", "a draw", "a star")}, and boxing promoters chase the MMA names who sell.`,
    more: (s) => lv(s, "", "A boxing purse could be worth more than a year of regional fights.", "The purse would be the biggest of the career, and the promotion would have something to say about it."),
  },
  gamecover: {
    why: () => "You're one of the faces of the sport now, and the game's publisher wants that face on the box.",
    more: (s) => `It goes on sale everywhere, and in ${s.country} it would be in every shop window.`,
  },
  awards: {
    why: (s) => `${run(s).charAt(0).toUpperCase()}${run(s).slice(1)}: the year had moments people remember.`,
    more: (s) => lv(s, "The amateur federation's night, in a hotel ballroom.", "The regional awards, with the promotion's owners in the room.", "The sport's big night: a red carpet, the champions, the cameras."),
  },
  baby: {
    why: () => "The due date was always going to land somewhere in the schedule.",
    more: (s) => (s.days !== null && s.days < 60 ? `With a fight ${s.days} days out, the timing could hardly be worse.` : "There's no fight close, and the timing could have been much worse."),
  },
  wedding: {
    why: (s) => `There's ${s.days !== null ? `a fight in ${s.days} days` : "no fight booked"}, and a date to set.`,
    more: (s) => fame(s, "Family and friends, a hall, a band.", "The local press would like a picture.", "Magazines have already asked about the guest list."),
  },
  emergency: {
    why: () => "The phone at night, and a voice from home you don't usually hear at this hour.",
    more: (s) => (s.abroad ? `Home is a long flight away, in ${s.country}.` : `Home is ${s.home}, a drive away.`),
  },
  homecard: {
    why: (s) => `The promotion is planning a card in ${s.country}, and you're one of the few names from there.`,
    more: (s) => fame(s, "A spot on the card, in front of your own people.", "A spot high on the card, with your face on the poster.", "The main event, if you want it, in your own country."),
  },
  headline: {
    why: () => "A fighter at the top of the card pulled out, and you're on the card already, healthy and on weight.",
    more: (s) => lv(s, "", "Five rounds on a regional card, with the poster changed overnight.", "Five rounds, the main event, and the biggest stage of the career, on short notice."),
  },
  appeal: {
    why: () => "A split decision, the wrong way, and a commission that takes appeals.",
    more: (s) => lv(s, "Amateur appeals are almost never heard.", "Regional commissions overturn a result once in a long while.", "On this stage an appeal gets a hearing, and a lot of attention."),
  },
  leak: {
    why: (s) => `${youre(s).charAt(0).toUpperCase()}${youre(s).slice(1)}, and a training video got out: the other camp has seen the plan.`,
    more: (s) => lv(s, "At this level not many people would even watch it.", "The other camp has certainly watched it.", "Every analyst on the broadcast will have watched it too."),
  },
  // ---------- career/twists.ts ----------
  fire: {
    why: () => "The night before the fight, in the fighters' hotel. Three in the morning.",
    more: () => "The corridor fills with fighters in hotel towels and their coaches, everyone looking for the person who can make the alarm stop.",
  },
  airport: {
    why: () => "Fight week travel: the connecting flight was cancelled, and the corner is stuck.",
    more: () => "The fight is tomorrow; the corner is the voice you hear between rounds.",
  },
  arrest: {
    why: () => "Fight week, and the news broke on the opponent before breakfast.",
    more: (s) => lv(s, "", "The regional promotion has a short list of replacements and a long night ahead.", "The promotion has a short list of replacements and a press conference to rewrite."),
  },
  scale: {
    why: () => "The official scale, the day before the fight, and it doesn't agree with yours.",
    more: () => "Half a pound either way decides whether this is a weigh-in or a crisis.",
  },
  catchweight: {
    why: () => "Two days out, and the opponent's cut has gone badly.",
    more: (s) => lv(s, "", "On a regional card, a few hundred dollars and a few pounds decide the fight.", "On this stage the share of the purse on offer is real money."),
  },
  mainevent: {
    why: () => "The main event fell apart this week. You're on the card, healthy and on weight.",
    more: (s) => fame(s, "Your name on the poster, in the biggest letters it has ever been.", "The poster is being redone overnight with your face on it.", "The viewing numbers depend on you now."),
  },
  headbutt: {
    why: () => "The face-off at the press event, cameras on, and the opponent leaned in too far.",
    more: (s) => fame(s, "Your first face-off with cameras in it.", "The clip will be everywhere within the hour.", "It will lead every MMA show tonight."),
  },
  storm: {
    why: () => "A storm warning for the city on fight night, and the promotion is talking about moving the card.",
    more: () => "Fighters, families and the promotion's staff are all reading the same weather report.",
  },
  exmate: {
    why: () => "The opponent trained in your room once. They know your habits, and you know theirs.",
    more: () => "In the gym you were partners. On fight night, nobody holds back.",
  },
  firstcoach: {
    why: (s) => `The news came from ${s.home}: the coach who first put the gloves on you.`,
    more: (s) => `Back in ${s.home}, the old gym is putting up a photo by the door.`,
  },
  sibling: {
    why: (s) => `${fame(s, "Watching you fight", "Seeing you on the cards", "Seeing you on television")} made someone at home want to try.`,
    more: (s) => lv(s, "You're still learning yourself.", "You know exactly how hard this road is.", "You know exactly how hard this road is, and how few make it here."),
  },
  league: {
    why: (s) => `You're ${fame(s, "a fighter with a record", "a name", "a star")}, and a new league with money to spend is building a roster.`,
    more: (s) => lv(s, "", "It pays more than the regional shows ever will.", "It pays more than the big promotion, and the big promotion doesn't forgive."),
  },
  legend: {
    why: (s) => `You're ${run(s)} in the division a retired legend wants back into.`,
    more: (s) => fame(s, "A legend's name would make yours overnight.", "A legend's name would put yours in front of everyone.", "Two names, one fight, and a lot of money."),
  },
  merger: {
    why: () => "Two promotions in the region have made a deal, and each has a champion at this weight.",
    more: () => "Two champions, two fan bases, one card to settle it.",
  },
  rivalcamp: {
    why: (s) => `A rival gym wants a name to spar with, and ${youre(s)}.`,
    more: () => "Rounds with them would be hard ones, and they would learn your game as you learn theirs.",
  },
  ultimatum: {
    why: () => "The head coach has watched the new hire take over sessions for weeks.",
    more: () => "Gyms split over less than this, and everyone in the room can feel it.",
  },
  foulnc: {
    why: () => "A foul ended the fight before it was settled.",
    more: () => "The replays will be watched a hundred times before anyone agrees on what happened.",
  },
  callout: {
    why: (s) => `After a win like that, ${fame(s, "people start to notice", "the callouts come", "the biggest names call")}.`,
    more: (s) => lv(s, "", "The regional press is already writing it up.", "The broadcast cut to the reaction live."),
  },
  war: {
    why: () => "Fifteen minutes that nobody watching will forget.",
    more: (s) => lv(s, "", "The regional crowd was on its feet for the last minute.", "Fight of the Night, probably, and maybe of the year."),
  },
  friendbelt: {
    why: () => "Friends in the same division, and only one belt.",
    more: () => "Friends train together, and the belt can only go to one of you.",
  },
  fixer: {
    why: (s) => `A fight on ${lv(s, "an amateur card", "a regional card", "the undercard")} that the betting sites list, and ${youre(s)}: that is where fixers look.`,
    more: () => "Whoever sent it knows the phone number. That alone is worth thinking about.",
  },
  barfight: {
    why: (s) => `${fame(s, "A few people know the face", "People know the face", "Everyone knows the face")} in ${s.home}, and some of them have had a drink.`,
    more: () => "Every phone on the street is pointed at you, waiting for the clip.",
  },
  gymshut: {
    why: (s) => `Old buildings and busy mats: it was always going to happen some time, and ${youre(s)}.`,
    more: () => "The team group chat has been going since six in the morning.",
  },
  seminar: {
    why: (s) => `${fame(s, "A name that is starting to travel", "A name gyms abroad know", "A name gyms everywhere know")}, and no fight soon.`,
    more: () => "Seminars pay the bills for most fighters, and the kids who come remember them for years.",
  },
  hacked: {
    why: (s) => `${fame(s, "A small account", "A big account", "A huge account")} and an easy password: someone was always going to try.`,
    more: () => "The screenshots are already on every fight page, whatever happens next.",
  },
  pedclaim: {
    why: (s) => `You're ${run(s)}, and fans of ${s.f.promo ? the(s.f.promo) : s.promo} love a before-and-after photo.`,
    more: () => "Videos like this get views because nobody can prove a negative in a comment section.",
  },
  burnout: {
    why: (s) => `${s.streak <= -2 ? `${-s.streak} losses in a row` : "Months of hard training"}, and the body and the head both keep score.`,
    more: () => "Plenty of fighters have talked about this since. Most wish they had talked about it earlier.",
  },
  travel: {
    why: (s) => `The fight is booked, and ${youre(s)}: travel plans are made now or not at all.`,
    more: () => "The promotion books the flights for fight week. Anything earlier is on the team.",
  },
  homeflood: {
    why: (s) => `${s.home} is where it all started, and the people there still call.`,
    more: () => "The news is showing pictures of streets you used to run down.",
  },
  luggage: {
    why: () => "Fight week means flights, and flights mean bags that go somewhere else.",
    more: () => "Every fighter has a mouthguard story. This might be yours.",
  },
  licence: {
    why: () => "Every corner needs a licence from the commission, and paperwork goes missing.",
    more: () => "The rules meeting is in two days, and the commission doesn't bend for anybody.",
  },
  sauna: {
    why: () => "The last pounds of a cut are water, and the plan was built around one sauna.",
    more: () => "Every fighter cutting weight in the hotel heard the news at the same time.",
  },  oppill: {
    why: () => "Fight week, and the other camp's hotel floor has been passing the same bug around.",
    more: (s) => lv(s, "", "On a regional card there's no list of replacements waiting by the phone.", "The promotion has a list of replacements, and a card it would rather not rewrite."),
  },
  oppvisa: {
    why: () => "Fight week abroad for the other side, and the paperwork didn't keep up with the matchmaker.",
    more: (s) => lv(s, "", "Small shows book late, and consulates don't hurry for anyone.", "Even the big promotions wait on a consulate's stamp."),
  },
  rivalagency: {
    why: (s) => `${firstName(s.f)} is ${run(s)}, and a winning client is worth calling.`,
    more: (s) => fame(s, "Agencies watch the regional cards for exactly this.", "A name on the rise gets phone calls.", "Every agency in the sport knows this name."),
  },
  advance: {
    why: (s) => `${s.days !== null ? `${s.days} days out from the next fight` : "Between fights"}, and the money from the last one has gone.`,
    more: (s) => lv(s, "Amateur fighters live on almost nothing.", "Regional purses don't stretch far between fights.", "Even on the big stage, the money comes in lumps."),
  },
  paperwork: {
    why: () => "The commission checks every licence before fight week, and one of the agency's forms never left the office.",
    more: () => "Commissions don't bend for paperwork, whoever the fighter is.",
  },
  cornermate: {
    why: (s) => `A teammate's fight is coming up, and you're ${s.days !== null ? `${s.days} days out from your own` : "between fights"}.`,
    more: (s) => fame(s, "Teammates remember who showed up for them.", "A familiar face in the corner is something a teammate doesn't forget.", "The cameras will find you in the corner as much as the fighter."),
  },
};

/** The line that says why this is happening now. */
export function whyNow(w: World, f: Fighter, fc: FighterCareer, id: string): string {
  const d = EVENT_WORDS[id];
  return d ? d.why(storyCtx(w, f, fc)) : "";
}

/** A line or two more of scene, read for this fighter's level, fame and home. */
export function moreScene(w: World, f: Fighter, fc: FighterCareer, id: string): string {
  const d = EVENT_WORDS[id]?.more;
  return d ? d(storyCtx(w, f, fc)) : "";
}
