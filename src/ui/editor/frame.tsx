// The Editor's frame: what is being edited, large; its four places in one row; and at the foot what has
// been changed, with the way to put it back and the way on.

import type { ReactNode } from "react";
import type { World } from "../../model/types";
import { fullName } from "../../world/core";
import { plural } from "../../core/util";
import { Icons, Logo } from "../icons";
import { go } from "../router";
import { MakeFoot, MakeStage } from "../start/frame";

export type EditTab = "fighters" | "gyms" | "pack" | "scenarios";
/** What is being edited: your database (only the real fighters and gyms, the same in every career) or a career. */
export type Scope = "database" | "career";

/** Whose world it is, as the stage and the foot name it. */
export function worldName(w: World, scope: Scope): string {
  if (scope === "database") return "My database";
  const me = w.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
  return w.career.mode === "manager" ? w.career.agency?.name ?? "This career" : me ? fullName(me) : "This career";
}

function EditBar({ tab, scope, n }: { tab: EditTab; scope: Scope; n: number }) {
  const tabs: { id: EditTab; label: string }[] = [{ id: "fighters", label: "Fighters" }, { id: "gyms", label: "Gyms" }, { id: "pack", label: "Changes" }];
  if (scope === "career") tabs.push({ id: "scenarios", label: "Scenarios" });
  return (
    <div className="mk-bar ed-bar">
      <span className="mk-logo"><Logo size={26} /></span>
      <nav className="ed-tabs" aria-label="Editor">
        {tabs.map((t) => (
          <button key={t.id} type="button" className={t.id === tab ? "on" : ""} aria-current={t.id === tab ? "page" : undefined} onClick={() => go(`/editor/${t.id}`)}>
            {t.label}{t.id === "pack" && n > 0 && <i>{n}</i>}
          </button>
        ))}
      </nav>
      <button type="button" className="mk-out" onClick={() => go("/")}>{Icons.check()}<span>Done</span></button>
    </div>
  );
}

export function EditFrame({ w, tab, scope, first, title, blank, eyebrow, say, figs, foot, children }: { w: World; tab: EditTab; scope: Scope; first?: string; title: string; blank?: boolean; eyebrow?: ReactNode; say?: ReactNode; figs?: ReactNode; foot?: { who: string; n: number; back?: () => void }; children: ReactNode }) {
  const db = scope === "database";
  const all = w.edits?.length ?? 0;
  const men = w.edits?.filter((e) => e.k === "fighter").length ?? 0;
  const soFar = [men ? plural(men, "fighter") : "", all - men ? plural(all - men, "gym") : ""].filter(Boolean).join(" and ");
  return (
    <div className="mk ed">
      <MakeStage
        bar={<EditBar tab={tab} scope={scope} n={all} />}
        eyebrow={eyebrow ?? <><span>{worldName(w, scope)}</span><span>{db ? "The real fighters and gyms, for new careers" : "This career's world, without playing it"}</span></>}
        first={first}
        title={title}
        blank={blank}
        say={say}
        figs={figs}
      />
      <div className="wrap page-body mk-body">{children}</div>
      <MakeFoot
        who={foot?.who ?? worldName(w, scope)}
        say={foot?.n ? `${plural(foot.n, "change")} here, kept` : all ? `${soFar} changed so far` : "Every change is kept as you make it, and can be put back"}
        back={foot?.back && foot.n ? { label: "Put it back", go: foot.back } : undefined}
        next={db ? { label: <>Start a career<em> with it</em></>, go: () => go("/new") } : { label: "Play this career", go: () => go("/home") }}
      />
    </div>
  );
}
