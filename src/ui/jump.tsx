// A quicker long page: a row of links under the tabs, one per panel, that stays on screen while
// the page scrolls; and panels that fold, each remembered in this browser. On a phone every panel
// but the first two starts folded. Used by the fighter page's overview, Training and Team: a
// Panel inside a JumpPage folds and gets a link (components.tsx), and any other section joins the
// row with jumpProps.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface Scope {
  page: string;
  /** The order panels first appeared in: the first two stay open on a phone. */
  order: Map<string, number>;
}

const FoldCtx = createContext<Scope | null>(null);

const STORE = "mma.folds";

function readFolds(): Record<string, 1 | 0> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, 1 | 0>;
  } catch {
    return {};
  }
}

function writeFold(key: string, folded: boolean): void {
  try {
    const all = readFolds();
    all[key] = folded ? 1 : 0;
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // Private mode or full storage: the fold just isn't remembered.
  }
}

const phone = () => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 640px)").matches;

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The id and label a section needs to be in the row of links (a panel inside a JumpPage gets them itself). */
export function jumpProps(page: string, label: string): { id: string; "data-jump": string } {
  return { id: `j-${slug(page)}-${slug(label)}`, "data-jump": label };
}

/**
 * A panel's fold: folded or not, the toggle, and what the section needs (its ref, id and label).
 * Outside a JumpPage, or with no label, nothing folds.
 */
export function useFold(label: string | undefined, keep?: boolean) {
  const scope = useContext(FoldCtx);
  const key = scope && label ? `${scope.page}:${label}` : null;
  const ref = useRef<HTMLElement | null>(null);
  const [folded, setFolded] = useState(() => {
    if (!key || !scope) return false;
    if (!scope.order.has(key)) scope.order.set(key, scope.order.size);
    const stored = readFolds()[key];
    if (stored !== undefined) return stored === 1;
    return !keep && phone() && (scope.order.get(key) ?? 0) >= 2;
  });
  // A link in the row opens a folded panel before going to it.
  useEffect(() => {
    const el = ref.current;
    if (!el || !key) return;
    const open = () => setFolded(false);
    el.addEventListener("jump-open", open);
    return () => el.removeEventListener("jump-open", open);
  }, [key]);
  const toggle = () => {
    if (!key) return;
    const next = !folded;
    setFolded(next);
    writeFold(key, next);
  };
  const props = scope && label ? { ref, ...jumpProps(scope.page, label) } : {};
  return { foldable: !!key, folded: !!key && folded, toggle, props };
}

/**
 * A page whose panels fold: `page` names it, for what each panel's fold is kept under. With `links`,
 * a row of links to the panels stays under the tabs, for a page too long to look over.
 */
export function JumpPage({ page, links, children }: { page: string; links?: boolean; children: ReactNode }) {
  const host = useRef<HTMLDivElement | null>(null);
  const bar = useRef<HTMLElement | null>(null);
  const scope = useRef<Scope>({ page, order: new Map() });
  if (scope.current.page !== page) scope.current = { page, order: new Map() };
  const [items, setItems] = useState<{ id: string; label: string }[]>([]);
  const [at, setAt] = useState<string>("");
  // The links follow what's on the page: read again whenever a section comes or goes.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let raf = 0;
    const scan = () => {
      raf = 0;
      const list = [...el.querySelectorAll<HTMLElement>("[data-jump]")].map((x) => ({ id: x.id, label: x.dataset.jump ?? "" }));
      setItems((prev) => (prev.length === list.length && prev.every((p, i) => p.id === list[i].id && p.label === list[i].label) ? prev : list));
    };
    scan();
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(scan); });
    mo?.observe(el, { childList: true, subtree: true });
    return () => {
      mo?.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [page]);
  // The section in view is marked in the row.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !items.length) return;
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = items.find((x) => seen.get(x.id));
        if (first) setAt(first.id);
      },
      { rootMargin: "-30% 0px -55% 0px" },
    );
    for (const x of items) {
      const t = document.getElementById(x.id);
      if (t) io.observe(t);
    }
    return () => io.disconnect();
  }, [items]);
  // Its height goes to the page, so what else sticks (a table's head) sits under it.
  useEffect(() => {
    const el = bar.current;
    const root = document.documentElement.style;
    if (!el) return;
    const set = () => root.setProperty("--jump-h", `${el.offsetHeight}px`);
    set();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(set);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.removeProperty("--jump-h");
    };
  }, [links && items.length >= 3]);
  // The marked link stays in view in the row, without moving the page.
  useEffect(() => {
    const row = bar.current?.querySelector<HTMLElement>(".onpage-row");
    const on = row?.querySelector<HTMLElement>("button.on");
    if (!row || !on || row.scrollWidth <= row.clientWidth) return;
    const left = on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    if (left < row.scrollLeft || left + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollTo({ left: Math.max(0, left - (row.clientWidth - on.offsetWidth) / 2), behavior: "smooth" });
  }, [at]);
  const jump = (id: string) => {
    const t = document.getElementById(id);
    if (!t) return;
    t.dispatchEvent(new CustomEvent("jump-open"));
    setAt(id);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => t.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }));
  };
  return (
    <FoldCtx.Provider value={scope.current}>
      {links && items.length >= 3 && (
        <nav ref={bar} className="onpage" aria-label="On this page">
          <div className="onpage-row">
            {items.map((x) => (
              <button key={x.id} className={at === x.id ? "on" : ""} aria-current={at === x.id ? "location" : undefined} onClick={() => jump(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
        </nav>
      )}
      <div ref={host} className="onpage-host">{children}</div>
    </FoldCtx.Provider>
  );
}

/** For a section that isn't a Panel (it doesn't fold): its place in the row of links, inside a JumpPage. */
export function useJumpProps(label: string): { id?: string; "data-jump"?: string } {
  const scope = useContext(FoldCtx);
  return scope ? jumpProps(scope.page, label) : {};
}
