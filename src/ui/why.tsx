// "Why did it go that way?" (career/why.ts): the causes of one of your fights, a line each with its numbers.

import { readerWords } from "../career/clientwords";
import type { Bout, World } from "../model/types";

export function WhyCard({ w, b, bare }: { w: World; b: Bout; /** The heading stands over it already. */ bare?: boolean }) {
  const lines = w.career.whys?.[b.id];
  if (!lines?.length) return null;
  // An agency reads about its client.
  const me = w.fighters[b.a]?.ctrl ? w.fighters[b.a] : w.fighters[b.b];
  return (
    <div className="why-card">
      {!bare && <div className="label">Why it went that way</div>}
      <ul className="why-lines">
        {lines.map((l, i) => (
          <li key={i} className={l.tone === "good" ? "why-good" : "why-bad"}>
            <span className="why-mark" aria-hidden="true">{l.tone === "good" ? "+" : "−"}</span>
            <span><span className="sr-only">{readerWords(w, me, l.tone === "good" ? "For you: " : "Against you: ")}</span>{readerWords(w, me, l.text)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
