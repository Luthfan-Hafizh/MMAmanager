// Answers to inbox decisions, shared by the interface and the headless checks.

import type { Message, World } from "../model/types";
import { moraleDay, withMoraleWhy } from "./trust";
import { withRng, touch } from "../world/core";
import { acceptFight, askFight, declineFight, rejectContract, signContract } from "./offers";
import type { SnAsk } from "./snasks";
import { answerMedia, answerMicrophone, type Tone } from "./fightweek";
import { answerInjury } from "./injury";
import { autoPlay, sessionById, skipSession } from "./media";
import { answerScale } from "./weighin";
import { answerLife } from "./life";
import type { DeclineReason } from "./promoter";
import { answerTryout } from "./tryout";
import { answerBank, cantChoose } from "./bank";
import { answerWeight } from "./moves";
import { answerGym } from "./gymfit";
import { answerChapter } from "./chapters";
import { answerRtu } from "../world/roadtoufc";
import { answerChamp } from "../world/championships";
import { answerIfw } from "./ifw";
import { answerMoveUp } from "./rescue";
import { answerFly } from "./trip";
import { answerHome } from "./homenight";
import { answerSecondBelt, answerTwoBelts } from "./superfight";
import { answerReign } from "./reign";
import { answerOrders } from "./orders";
import { answerRaises } from "./raises";
import { answerCwa } from "./accountant";
import { answerScholar, answerTix } from "./grind";
import { answerFarewell } from "./farewell";
import { answerGp } from "../world/grandprix";
import { answerCircle } from "./circle";
import { answerVerdict } from "./broadcast";
import { answerArc } from "./arc";
import { answerTwist } from "./twists";
import { answerBrand } from "./brand";
import { answerSpecial } from "../world/specialcards";
import { answerXs } from "./xsport";
import { answerWeather } from "./weather";
import { answerPressbook } from "./pressbook";
import { answerBooth } from "./booth";
import { addStory, changes, scheduleFollow, snap } from "./eventstory";
import { lastDay, noOf } from "./inbox";
import { tidyText } from "../core/util";
import { answerWords } from "./clientwords";
import { answerEnd } from "./clientend";

export function answer(w: World, msgId: string, action: string): string {
  const m = w.inbox.find((x) => x.id === msgId);
  if (!m) return "";
  // What the answer does to morale is put down to the question (career/trust.ts).
  moraleDay(w.day);
  return withMoraleWhy(m.subject, () => answerIt(w, m, action));
}

function answerIt(w: World, m: Message, action: string): string {
  // What the bank won't pay for can't be chosen: the question stays open (career/bank.ts).
  const chosen = m.actions?.find((a) => a.id === action);
  const no = chosen ? cantChoose(w, m, chosen) : null;
  if (no) return no;
  m.read = true;
  let text = "";
  if (action.startsWith("farewell:")) {
    text = answerFarewell(w, m, action);
  } else if (action.startsWith("charity:") || action.startsWith("exh:")) {
    // Before the fight offers: a retired fighter's exhibition comes as an offer too, and read as a
    // fight offer it was "no longer open" the day it came.
    text = answerSpecial(w, m, action);
  } else if (m.kind === "offer" && m.ref) {
    // "decline:<reason>" says why; a bare "decline" (an old message) gives no reason.
    text = action === "accept" ? acceptFight(w, m.ref) : action.startsWith("ask:") ? askFight(w, m.ref, action.slice(4) as SnAsk) : declineFight(w, m.ref, false, action.startsWith("decline:") ? (action.slice(8) as DeclineReason) : undefined);
  } else if (action.startsWith("bank:")) {
    text = answerBank(w, m, action);
  } else if (action.startsWith("tryout:")) {
    text = answerTryout(w, m, action);
  } else if (action.startsWith("tempt:")) {
    text = withRng(w, (rng) => answerBrand(w, rng, m, action));
  } else if (action.startsWith("reinvent:") || action.startsWith("brain:") || action.startsWith("trip:")) {
    text = answerArc(w, m, action);
  } else if (action.startsWith("verdict:")) {
    text = answerVerdict(w, m, action);
  } else if (action.startsWith("mate:") || action.startsWith("coach:") || action.startsWith("poach:")) {
    text = answerCircle(w, m, action);
  } else if (action.startsWith("gp:")) {
    text = answerGp(w, m, action);
  } else if (action.startsWith("rtu:")) {
    text = answerRtu(w, m, action);
  } else if (action.startsWith("reign:")) {
    text = answerReign(w, m, action);
  } else if (action.startsWith("order:")) {
    text = answerOrders(w, m, action);
  } else if (action.startsWith("raise:")) {
    text = answerRaises(w, m, action);
  } else if (action.startsWith("champ:")) {
    text = answerChamp(w, m, action);
  } else if (action.startsWith("xs:")) {
    text = answerXs(w, m, action);
  } else if (action.startsWith("ifw:")) {
    text = answerIfw(w, m, action);
  } else if (action.startsWith("wx:")) {
    text = answerWeather(w, m, action);
  } else if (action.startsWith("pb:")) {
    text = answerPressbook(w, m, action);
  } else if (action.startsWith("booth:")) {
    text = answerBooth(w, m, action);
  } else if (m.kind === "contract" && m.ref) {
    if (action === "sign") text = withRng(w, (rng) => signContract(w, rng, m.ref!));
    else if (action === "reject") text = rejectContract(w, m.ref);
    else return "";
  } else if (action.startsWith("media:") && m.ref && m.fighter) {
    const b = w.bouts[m.ref];
    if (b) text = answerMedia(w, b, w.fighters[m.fighter], action.slice(6) as Tone);
    // A quick tone instead of the questions: any session that was started is over.
    const s = m.data?.session ? sessionById(w, String(m.data.session)) : undefined;
    if (s && !s.done) {
      s.done = true;
      s.skipped = true;
      s.summary = text;
    }
  } else if (action === "press:go") {
    text = autoPlay(w, m);
  } else if (action === "press:skip") {
    text = skipSession(w, m);
  } else if (action.startsWith("miss:") || action.startsWith("oppmiss:") || action.startsWith("faceoff:")) {
    text = answerScale(w, m, action);
  } else if (action.startsWith("cwa:")) {
    text = answerCwa(w, m, action);
  } else if (action.startsWith("scholar:")) {
    text = answerScholar(w, m, action);
  } else if (action.startsWith("tix:")) {
    text = answerTix(w, m, action);
  } else if (action.startsWith("weight:")) {
    text = answerWeight(w, m, action);
  } else if (action.startsWith("chapter:")) {
    text = answerChapter(w, m, action);
  } else if (action.startsWith("gym:")) {
    text = answerGym(w, m, action);
  } else if (action.startsWith("life:") || action.startsWith("tw:")) {
    // An event's decision: what changed is kept on the message and in the career's story; a thread left hanging gets its follow-up.
    const f = m.fighter ? w.fighters[m.fighter] : undefined;
    const before = f ? snap(w, f) : null;
    text = answerWords(w, m, action.startsWith("life:") ? answerLife(w, m, action.slice(5)) : answerTwist(w, m, action));
    if (f && before) {
      const pick = m.actions?.find((a) => a.id === action)?.label ?? "";
      m.outcome = { pick, facts: changes(w, f, before) };
      addStory(w, f, m, pick, text);
      scheduleFollow(w, f, String(m.data?.ev ?? m.data?.tw ?? ""), action.replace(/^(life|tw):/, ""), m.data ?? {});
    }
  } else if ((action.startsWith("callout:") || action.startsWith("mic:") || action === "titleshot" || action === "bmfcall" || action === "superfight") && m.fighter) {
    text = answerMicrophone(w, w.fighters[m.fighter], action);
  } else if (action.startsWith("end:")) {
    text = answerEnd(w, m, action);
  } else if (action.startsWith("sbelt:")) {
    text = answerSecondBelt(w, m, action);
  } else if (action.startsWith("fly:")) {
    text = answerFly(w, m, action);
  } else if (action.startsWith("home:")) {
    text = answerHome(w, m, action);
  } else if (action.startsWith("moveup:")) {
    text = answerMoveUp(w, m, action);
  } else if (action.startsWith("belts:keep:")) {
    text = answerTwoBelts(w, m, action);
  } else if (m.kind === "injury" && m.fighter && m.actions?.length) {
    const f = w.fighters[m.fighter];
    text = withRng(w, (rng) => answerInjury(w, rng, f, action, m.ref));
  }
  // Asked about something that is over by now (the fighter has left, the offer has lapsed): said, not skipped.
  if (!text) text = `${chosen ? `${chosen.label}: the` : "The"} moment has passed, and nothing changes.`;
  text = tidyText(answerWords(w, m, text));
  m.done = text;
  m.needs = false;
  touch(w);
  return text;
}

/**
 * The invitations nobody answered in time get their own "no"; so do the ones for somebody else's
 * fighter now, and the question about a gym mate who isn't one any more. A microphone from last
 * winter used to stay open, and still won a title shot.
 */
export function closeInvitations(w: World): void {
  const mine = new Set([...w.career.fighters, w.career.retiredFighter]);
  for (const m of [...w.inbox]) {
    if (m.done || m.needs || m.past || !m.actions?.length || !m.fighter) continue;
    const f = w.fighters[m.fighter];
    const mate = m.actions[0].id.startsWith("mate:") ? w.fighters[String(m.data?.mate)] : undefined;
    const by = lastDay(m);
    if (!f || !mine.has(m.fighter)) m.done = w.career.mode === "manager" ? "No longer your client" : "No longer your fighter";
    else if (m.actions[0].id.startsWith("mate:") && (!mate || mate.status !== "active" || mate.gym !== f.gym || mate.div !== f.div)) m.done = `${mate ? `${w.career.mode === "manager" ? f.surname : "You"} and ${mate.surname} don't` : "The two don't"} share a gym and a weight any more: nothing to settle.`;
    else if (by !== undefined && w.day > by) {
      const read = m.read;
      const text = answer(w, m.id, noOf(m)!);
      m.done = `No answer in time. ${text}`;
      m.read = read;
    }
  }
}

/** For checks and the 'auto' option: answer every waiting decision sensibly. */
export function autoAnswer(w: World): void {
  for (const m of [...w.inbox]) {
    if (!m.needs || m.done) continue;
    if (m.kind === "offer") answer(w, m.id, "accept");
    // A contract is signed; an invitation (the Contender Series) accepted.
    else if (m.kind === "contract") answer(w, m.id, m.actions?.[0]?.id ?? "sign");
    // Everything else: the first choice the bank goes along with (the questions answered in the fighter's own voice, the extra hour, the stare-down).
    else if (m.actions?.length) answer(w, m.id, (m.actions.find((a) => !cantChoose(w, m, a)) ?? m.actions[m.actions.length - 1]).id);
    else {
      m.needs = false;
      m.done = "ok";
    }
  }
}
