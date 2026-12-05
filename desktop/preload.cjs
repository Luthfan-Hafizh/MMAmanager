// The bridge the game sees as window.mmamDesktop (src/state/desktop.ts on the game's side).
const { contextBridge, ipcRenderer } = require("electron");

let full = ipcRenderer.sendSync("full:get");
const listeners = new Set();
ipcRenderer.on("full", (_e, on) => {
  full = on;
  listeners.forEach((f) => f(on));
});

contextBridge.exposeInMainWorld("mmamDesktop", {
  version: ipcRenderer.sendSync("version"),
  full: () => full,
  setFull: (on) => ipcRenderer.send("full:set", !!on),
  onFull: (f) => {
    listeners.add(f);
    return () => listeners.delete(f);
  },
  startFull: () => !!ipcRenderer.sendSync("pref:get").startFull,
  setStartFull: (on) => ipcRenderer.send("pref:set", { startFull: !!on }),
  quit: () => ipcRenderer.send("quit"),
});
