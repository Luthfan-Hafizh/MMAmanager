// A page's header: the answer as its title, who says it and what they say, the figures beside them, and
// over it the row of tabs with the page's buttons at its end. With tabs, each one brings its own answer.
// `NextUp` is the header's right side: the one thing worth doing now, why, and its button.

import type { ComponentProps, ReactNode } from "react";
import { Band } from "./art";

export interface StageText {
  eyebrow?: ReactNode;
  first?: ReactNode;
  title: ReactNode;
  /** Who says it: the head coach, the scouts, "By the numbers". */
  who?: ReactNode;
  say?: ReactNode;
  /** `Fig`s (art.tsx). */
  figs?: ReactNode;
  right?: ReactNode;
  /** The page's buttons. */
  acts?: ReactNode;
}

/** What's worth doing next: who or what it's about, the step, why, and its button. */
export function NextUp({ k, title, children, acts }: { k: ReactNode; title?: ReactNode; children?: ReactNode; acts?: ReactNode }) {
  return (
    <aside className="st-next">
      <p className="st-next-k">{k}</p>
      {title && <h2>{title}</h2>}
      {children}
      {acts && <div className="st-next-a">{acts}</div>}
    </aside>
  );
}

export function Stage({ who, say, figs, acts, tabs, children, className, ...band }: StageText & Omit<ComponentProps<typeof Band>, "sub">) {
  const buttons = acts ? <div className="st-acts">{acts}</div> : undefined;
  const again = tabs && acts ? <div className="st-acts at-head">{acts}</div> : undefined;
  return (
    <Band className={`stg${className ? ` ${className}` : ""}`} tabs={tabs ? <>{tabs}{buttons}</> : undefined} {...band}>
      {say && <p className="st-say">{who && <span>{who}</span>}{say}</p>}
      {figs && <div className="figs">{figs}</div>}
      {children}
      {tabs ? again : buttons}
    </Band>
  );
}
