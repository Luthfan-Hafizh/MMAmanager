// The app: the title screen and New Career on their own, and the game shell (ui/GameShell.tsx),
// with the engine and the world, loaded once a career is open. The title screen comes up on
// a fraction of the download.

import { lazy, Suspense, useEffect, useMemo, type ReactNode } from "react";
import { useStore } from "../state/store";
import { useRoute } from "./router";
import { tipFor } from "./tips";
import { ConfirmHost, Loading } from "./components";
import { Boundary } from "./fault";
import { Title } from "./pages/Title";
import { Controls } from "./controls";

const NewGame = lazy(() => import("./pages/NewGame").then((m) => ({ default: m.NewGame })));
const Help = lazy(() => import("./pages/Help").then((m) => ({ default: m.Help })));
const shell = () => import("./GameShell");
const Shell = lazy(() => shell().then((m) => ({ default: m.Shell })));
const EditorScreen = lazy(() => import("./pages/EditorScreen").then((m) => ({ default: m.EditorScreen })));
const EditorLaunch = lazy(() => import("./pages/EditorScreen").then((m) => ({ default: m.EditorLaunch })));

export function App() {
  const world = useStore((s) => s.world);
  const editing = useStore((s) => s.editing);
  const busy = useStore((s) => s.busy);
  const t = useStore((s) => s.toast);
  const route = useRoute();
  let body: ReactNode;
  // A career is being opened or made: the pages it needs load at the same time.
  useEffect(() => {
    if (busy && !world) void shell().catch(() => {});
  }, [busy, world]);
  // A tip under the spinner, a new one each time something long starts.
  const tip = useMemo(() => (busy && /world|career|loading|building/i.test(busy) ? tipFor(Date.now() / 1000) : null), [busy]);
  if (world && editing) body = <Suspense fallback={<Loading />}><EditorScreen /></Suspense>;
  else if (!world && route.parts[0] === "editor") body = <Suspense fallback={<Loading />}><EditorLaunch /></Suspense>;
  else if (!world && route.parts[0] === "new") body = <Suspense fallback={<Loading />}><NewGame /></Suspense>;
  else if (!world && route.parts[0] === "help") body = <Suspense fallback={<Loading />}><Help outside /></Suspense>;
  else if (!world) body = <Title />;
  else body = <Suspense fallback={<Loading />}><Shell /></Suspense>;
  return (
    <>
      <Boundary whole where={world ? "the game" : "the title screen"}>{body}</Boundary>
      <ConfirmHost />
      <Controls />
      {busy && (
        <div className="busy" role="status">
          <div>
            <span className="spinner" /> {busy}
          </div>
          {tip && <p className="busy-tip"><b>Tip</b> {tip}</p>}
        </div>
      )}
      {t && <div className={`toast ${t.kind}`} role="status">{t.text}</div>}
    </>
  );
}
