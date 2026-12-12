// "Why did it go that way?" (career/why.ts): the causes of one of your fights, a line each with its numbers.

import type { Bout, World } from "../model/types";

export function WhyCard({ w, b }: { w: World; b: Bout }) {
  const lines = w.career.whys?.[b.id];
  if (!lines?.length) return null;
  return (
    <div className="why-card">
      <div className="label">Why it went that way</div>
      <ul className="why-lines">
        {lines.map((l, i) => (
          <li key={i} className={l.tone === "good" ? "why-good" : "why-bad"}>
            <span className="why-mark" aria-hidden="true">{l.tone === "good" ? "+" : "−"}</span>
            <span><span className="sr-only">{l.tone === "good" ? "For you: " : "Against you: "}</span>{l.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
