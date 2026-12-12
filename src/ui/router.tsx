// A tiny hash router: #/fighter/ufc-joshua-van and so on.

import { useSyncExternalStore, type CSSProperties, type ReactNode, type MouseEvent } from "react";

function current(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h || "/home";
}

function sub(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(sub, current, () => "/home");
  const [path, q] = raw.split("?");
  return { path, parts: path.split("/").filter(Boolean), query: new URLSearchParams(q ?? "") };
}

/** Open a page. `keepScroll` for a change within the page (a tab), where jumping to the top would lose the place. */
export function go(path: string, opts: { keepScroll?: boolean } = {}): void {
  if (current() === path) return;
  window.location.hash = path;
  if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: "auto" });
}

export function Link({ to, children, className, title, style, onClick, ...aria }: { to: string; children: ReactNode; className?: string; title?: string; style?: CSSProperties; onClick?: () => void; "aria-label"?: string; "aria-current"?: "page" }) {
  const press = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onClick?.();
    go(to);
  };
  return (
    <a href={`#${to}`} onClick={press} className={className} title={title} style={style} {...aria}>
      {children}
    </a>
  );
}
