// After a retirement: a new fighter in the same world, made on the new career's screens.

import { useState } from "react";
import { CreateForm, finishCreated } from "./NewGame";
import { startNextFighter, type CreatedFighter } from "../../world/create";
import type { World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { go } from "../router";

export function NextFighter({ w, onBack }: { w: World; onBack: () => void }) {
  const old = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : undefined;
  const [cf, setCf] = useState<CreatedFighter>({
    first: "",
    surname: "",
    nick: "",
    sex: "M",
    country: old?.country ?? "US",
    div: "LW",
    age: 20,
    height: 70,
    reach: 72,
    stance: "orthodox",
    art: "wrestling",
    talent: "prospect",
    start: "debut",
  });
  const [part, setPart] = useState(0);
  const begin = () => {
    if (!cf.first.trim() || !cf.surname.trim()) {
      toast("Give your fighter a name.", "bad");
      setPart(0);
      return;
    }
    const f = startNextFighter(w, finishCreated(cf));
    toast(`${f.first} ${f.surname} starts a career.`, "good");
    changed();
    go("/home");
  };
  return (
    <div className="wrap page-body">
      <CreateForm cf={cf} setCf={setCf} part={part} setPart={setPart} onBack={onBack} onNext={begin} />
    </div>
  );
}
