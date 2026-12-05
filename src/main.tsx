import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { startApp } from "./state/app";
import { startScreen } from "./state/screen";
import { startScrollbars } from "./state/scrollbars";
import { showTheme, theme } from "./state/theme";
import "./ui/styles.css";

showTheme(theme());

startApp();
startScreen();
startScrollbars();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
