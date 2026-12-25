// The Editor's scenarios: this career's world turned into a story to play out, with who it would touch.

import { changed, toast, useWorld } from "../../state/store";
import { runScenario, SCENARIOS } from "../../world/scenarios";
import { confirmBox } from "../components";
import { EditFrame } from "./frame";

export function Scenarios() {
  const w = useWorld();
  const play = async (id: string, name: string, text: string) => {
    if (!(await confirmBox({ title: `${name}?`, body: `${text} It changes this world for good and can't be put back: export a save first to keep the old one.`, ok: "Play it", danger: true }))) return;
    toast(runScenario(w, id) || "Done.", "good");
    changed();
  };
  return (
    <EditFrame w={w} tab="scenarios" scope="career" title="What if?" say="Six ways to turn this world into another story. Each one changes it for good: export a save first to keep the old one.">
      <div className="ed-what">
        {SCENARIOS.map((s) => {
          const now = s.now(w);
          return (
            <article key={s.id}>
              <h3>{s.name}</h3>
              <p>{s.what}</p>
              <p className="ed-now">{now.text}</p>
              <button type="button" className="btn" disabled={!now.ok} onClick={() => void play(s.id, s.name, now.text)}>Play it</button>
            </article>
          );
        })}
      </div>
    </EditFrame>
  );
}
