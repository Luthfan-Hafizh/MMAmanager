// After a retirement: a new fighter in the same world, made on the new career's screens.

import { useState } from "react";
import { blankFighter, finishCreated } from "../../career/made";
import { startNextFighter, type CreatedFighter } from "../../world/create";
import type { World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { go } from "../router";
import { CreateForm } from "../start/create";

export function NextFighter({ w, onBack }: { w: World; onBack: () => void }) {
  const old = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : undefined;
  const [cf, setCf] = useState<CreatedFighter>(() => blankFighter(old?.country));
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
  return <CreateForm cf={cf} setCf={setCf} part={part} setPart={setPart} onBack={onBack} onNext={begin} />;
}
