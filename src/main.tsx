import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { startApp } from "./state/app";
import { startScreen } from "./state/screen";
import "./ui/styles.css";

const theme = (() => {
  try {
    return localStorage.getItem("mmam:theme");
  } catch {
    return null;
  }
})();
if (theme === "dark") document.documentElement.dataset.theme = theme;

startApp();
startScreen();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
