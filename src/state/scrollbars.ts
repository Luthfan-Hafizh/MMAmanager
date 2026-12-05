// Scroll bars as in a game, not a document: out of sight until you scroll, or until the
// pointer goes to the edge where the bar is; then a thin one, fading away again after.

const SHOW = "scrolling";
const timers = new WeakMap<Element, number>();

/** The page's own bar: Chrome draws it from <body>'s style, Firefox from <html>'s. */
function flashPage(ms = 900): void {
  flash(document.documentElement, ms);
  if (document.body) flash(document.body, ms);
}

function flash(el: Element, ms = 900): void {
  el.classList.add(SHOW);
  window.clearTimeout(timers.get(el));
  timers.set(el, window.setTimeout(() => el.classList.remove(SHOW), ms));
}

export function startScrollbars(): void {
  if (typeof document === "undefined") return;
  document.addEventListener(
    "scroll",
    (e) => {
      if (e.target === document) flashPage();
      else if (e.target instanceof Element) flash(e.target);
    },
    { capture: true, passive: true },
  );
  // Near the right edge: the page's bar shows, to grab it.
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "mouse" && e.clientX >= document.documentElement.clientWidth - 18) flashPage(1400);
    },
    { passive: true },
  );
}
