// The app: the title screen and New Career on their own, and the game shell (ui/GameShell.tsx),
// with the engine and the world, loaded once a career is open. The title screen comes up on
// a fraction of the download.

import { lazy, Suspense, type ReactNode } from "react";
import { useStore } from "../state/store";
import { useRoute } from "./router";
import { ConfirmHost, Loading } from "./components";
import { Title } from "./pages/Title";

const NewGame = lazy(() => import("./pages/NewGame").then((m) => ({ default: m.NewGame })));
const Shell = lazy(() => import("./GameShell").then((m) => ({ default: m.Shell })));

export function App() {
  const world = useStore((s) => s.world);
  const busy = useStore((s) => s.busy);
  const t = useStore((s) => s.toast);
  const route = useRoute();
  let body: ReactNode;
  if (!world) body = route.parts[0] === "new" ? <Suspense fallback={<Loading />}><NewGame /></Suspense> : <Title />;
  else body = <Suspense fallback={<Loading />}><Shell /></Suspense>;
  return (
    <>
      {body}
      <ConfirmHost />
      {busy && (
        <div className="busy" role="status">
          <div>
            <span className="spinner" /> {busy}
          </div>
        </div>
      )}
      {t && <div className={`toast ${t.kind}`} role="status">{t.text}</div>}
    </>
  );
}
