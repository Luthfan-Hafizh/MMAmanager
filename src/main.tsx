import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { startApp } from "./state/app";
import { startScreen } from "./state/screen";
import { startScrollbars } from "./state/scrollbars";
import { startSound } from "./state/sound";
import { startSoundWatch } from "./state/soundwatch";
import { startFaultWatch } from "./state/faultwatch";
import { colours, showColours, showTheme, theme } from "./state/theme";
import "./ui/styles.css";

showTheme(theme());
showColours(colours());

startFaultWatch();
startApp();
startScreen();
startScrollbars();
startSound();
startSoundWatch();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
