// New career: how it starts (ui/start/ways.tsx), then the way picked: the talk at a gym door, the
// screens that make a fighter by hand, a real fighter taken over, or an agency and its first clients.
// Each screen asks one thing, fits the window, and keeps its way on in view.

import { useEffect, useState } from "react";
import { DIFFICULTY_NAMES } from "../../career/difficulty";
import { blankFighter, finishCreated, randomCreated } from "../../career/made";
import { CHALLENGES, type ChallengeId } from "../../career/modes";
import { databasePack, databaseSize, readDatabase } from "../../state/database";
import { listSaves, saveWorld } from "../../state/persist";
import { loadRoster, newGame, setBusy, setWorld, toast } from "../../state/store";
import type { World } from "../../model/types";
import { fullName } from "../../world/core";
import { createWorld, openAgency, type CreatedFighter, type NewGameOptions } from "../../world/create";
import { loadPack } from "../../world/editor";
import type { RosterFile } from "../../world/real";
import { go } from "../router";
import { CreateForm } from "../start/create";
import { Door } from "../start/door";
import type { Crumb } from "../start/frame";
import { Office } from "../start/office";
import { RealPicker } from "../start/real";
import { Ways, type Way } from "../start/ways";

/** A quick start on its way: one press is one career, even where the page is drawn twice (the development server). */
let quickStarting = false;

/** The title screen's shortcuts: #/new?mode=manager, ?challenge=hardcore, ?quick=1. */
const newQuery = (): URLSearchParams => new URLSearchParams(window.location.hash.split("?")[1] ?? "");
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

type Step = "ways" | "door" | "make" | "real" | "agency";

export function NewGame() {
  const [step, setStep] = useState<Step>("ways");
  const [way, setWay] = useState<Way>(() => (newQuery().get("mode") === "manager" ? "agency" : newQuery().get("challenge") ? "hand" : "door"));
  const [difficulty, setDifficulty] = useState<NewGameOptions["difficulty"]>("normal");
  const [challenge, setChallenge] = useState<ChallengeId>(() => CHALLENGES.find((c) => c.v === newQuery().get("challenge"))?.v ?? "none");
  const [cf, setCf] = useState<CreatedFighter>(blankFighter);
  const [part, setPart] = useState(0);
  const [takeover, setTakeover] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterFile | null>(null);
  const [agency, setAgency] = useState("Apex Fight Management");
  const [person, setPerson] = useState("");
  const [draft, setDraft] = useState<World | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  // The guided first camp: on for a first career in this browser, off once there's one to open.
  const [guide, setGuide] = useState(true);
  // Chosen up front so the real fighters' list shows the potential this world will have.
  const [seed] = useState(newSeed);
  // Your database (the title screen's Editor): in by default once it changes anything.
  const [dbSize] = useState(() => databaseSize(readDatabase()));
  const hasDb = dbSize.fighters + dbSize.gyms > 0;
  const [useDb, setUseDb] = useState<"official" | "mine">(hasDb ? "mine" : "official");
  const pack = () => (useDb === "mine" ? databasePack() : undefined);

  useEffect(() => {
    loadRoster().then(setRoster).catch((e) => toast(String(e), "bad"));
    const first = listSaves().then((s) => !s.length).catch(() => true);
    void first.then(setGuide);
    // Quick start from the title screen: a random prospect, straight into the career.
    if (newQuery().get("quick") && !quickStarting) {
      quickStarting = true;
      void first
        .then((g) => newGame({ name: "Career", seed: newSeed(), mode: "fighter", difficulty: "normal", created: finishCreated(randomCreated()), guide: g }, databasePack()))
        .then((w) => {
          go("/home");
          toast(`Meet ${fullName(w.fighters[w.career.fighters[0]])}: a pro debut is next.`, "good");
        })
        .catch((e) => toast(String(e), "bad"))
        .finally(() => { quickStarting = false; });
    }
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [step]);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      if (step === "agency" && draft) {
        openAgency(draft, { name: agency, person, clients: picks, guide });
        setWorld(draft);
        void saveWorld(draft);
      } else if (step === "real" && takeover) {
        await newGame({ name: "Career", seed, mode: "fighter", difficulty, takeover, guide }, pack());
      } else {
        await newGame({ name: "Career", seed, mode: "fighter", difficulty, created: finishCreated(cf), challenge, guide }, pack());
      }
      go("/home");
    } catch (e) {
      toast(String(e), "bad");
      setStarting(false);
    }
  };

  /** The agency's world is built before its first clients are picked: they're people in it. */
  const buildDraft = async () => {
    setBusy("Building the world…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      const w = createWorld(await loadRoster(), { name: "Career", seed: newSeed(), mode: "manager", difficulty, agency, managerName: person || "You" });
      const p = pack();
      if (p) loadPack(w, p);
      setDraft(w);
      setPicks([]);
      setStep("agency");
    } catch (e) {
      toast(String(e), "bad");
    } finally {
      setBusy(null);
    }
  };

  const out = { label: "Title screen", go: () => go("/") };
  const toWays = () => setStep("ways");
  const career: Crumb = { key: "career", label: "Career", state: step === "ways" ? "on" : "done", go: step === "ways" ? undefined : toWays };
  const next: Record<Way, string[]> = { door: ["The door", "Your fighter"], hand: ["Who", "Body", "Background", "Style", "Start"], real: ["Whose career"], agency: ["Your agency"] };
  const crumbs: Crumb[] = [career, ...next[way].map((label, i): Crumb => ({ key: label, label, state: step !== "ways" && i === 0 ? "on" : "" }))];

  if (step === "door") return <Door seed={seed} crumbs={crumbs} out={out} onDone={(x) => { setCf(x); setPart(4); setStep("make"); }} onHand={(x) => { setCf(x); setPart(0); setStep("make"); }} />;
  if (step === "make")
    return (
      <CreateForm
        cf={cf}
        setCf={setCf}
        part={part}
        setPart={setPart}
        difficulty={difficulty}
        before={[career]}
        out={out}
        logo
        rules={[
          { k: "Difficulty", v: DIFFICULTY_NAMES[difficulty], go: toWays },
          ...(challenge === "none" ? [] : [{ k: "Challenge", v: CHALLENGES.find((c) => c.v === challenge)!.label, go: toWays }]),
          { k: "First weeks", v: guide ? "Guided: a fight is offered on day one" : "On your own", go: toWays },
        ]}
        onBack={toWays}
        onNext={() => void start()}
      />
    );
  if (step === "real" && roster) return <RealPicker roster={roster} seed={seed} value={takeover} onPick={setTakeover} crumbs={crumbs} out={out} onBack={toWays} onStart={() => void start()} busy={starting} />;
  if (step === "agency" && draft) return <Office w={draft} name={agency} setName={setAgency} person={person} setPerson={setPerson} picks={picks} setPicks={setPicks} crumbs={crumbs} out={out} onBack={toWays} onStart={() => void start()} />;
  return (
    <Ways
      way={way}
      setWay={setWay}
      difficulty={difficulty}
      setDifficulty={setDifficulty}
      challenge={challenge}
      setChallenge={setChallenge}
      guide={guide}
      setGuide={setGuide}
      db={hasDb ? { use: useDb, set: setUseDb, fighters: dbSize.fighters, gyms: dbSize.gyms } : undefined}
      crumbs={crumbs}
      out={out}
      busy={way === "real" && !roster}
      onNext={() => {
        if (way === "agency") void buildDraft();
        else if (way === "real") setStep("real");
        else if (way === "door") setStep("door");
        else { setPart(0); setStep("make"); }
      }}
    />
  );
}
