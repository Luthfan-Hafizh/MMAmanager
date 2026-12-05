// MMA Manager as a PC game: a window around the game, full screen like a game from Steam. The game
// inside is the website's (GAME below), kept on the computer by its service worker: every deploy
// reaches the next launch by itself, and it plays offline. This window rarely needs changing.

const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const GAME = process.env.MMAM_URL || "https://mma-manager-eta.vercel.app/";
const ORIGIN = new URL(GAME).origin;

// A test can keep its own saves and settings apart.
if (process.env.MMAM_PROFILE) app.setPath("userData", process.env.MMAM_PROFILE);
if (!app.requestSingleInstanceLock()) app.quit();

// The window's own settings: full screen or a window, its size there.
const prefsFile = () => path.join(app.getPath("userData"), "desktop.json");
function readPrefs() {
  try {
    return { startFull: true, ...JSON.parse(fs.readFileSync(prefsFile(), "utf8")) };
  } catch {
    return { startFull: true };
  }
}
function writePrefs(p) {
  try {
    fs.writeFileSync(prefsFile(), JSON.stringify(p, null, 2));
  } catch {
    /* read-only profile: the choice lasts this session */
  }
}
let prefs = { startFull: true };
let win = null;

function create() {
  prefs = readPrefs();
  const b = prefs.bounds;
  win = new BrowserWindow({
    title: "MMA Manager",
    width: b?.width ?? 1440,
    height: b?.height ?? 900,
    x: b?.x,
    y: b?.y,
    minWidth: 900,
    minHeight: 600,
    fullscreen: prefs.startFull,
    show: false,
    backgroundColor: "#0e0e0e",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  if (b?.maximized && !prefs.startFull) win.maximize();
  win.once("ready-to-show", () => win.show());

  // Alt+Enter and F11 switch full screen, as in PC games; Escape stays the game's.
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11" || (input.key === "Enter" && input.alt)) {
      e.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === "F5" || (input.key.toLowerCase() === "r" && input.control)) {
      e.preventDefault();
      win.webContents.reload();
    } else if (input.key === "F12" || (input.key.toLowerCase() === "i" && input.control && input.shift)) {
      e.preventDefault();
      win.webContents.toggleDevTools();
    }
  });
  const tell = () => win.webContents.send("full", win.isFullScreen());
  win.on("enter-full-screen", tell);
  win.on("leave-full-screen", tell);
  // The page's own full-screen requests become the window's.
  win.webContents.on("enter-html-full-screen", () => win.setFullScreen(true));

  // The window's place for next time, when it is a window.
  win.on("close", () => {
    if (!win.isFullScreen()) prefs.bounds = { ...(win.isMaximized() ? prefs.bounds : win.getBounds()), maximized: win.isMaximized() };
    writePrefs(prefs);
  });

  // Links out of the game open in the computer's browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("file:")) return;
    if (new URL(url).origin !== ORIGIN) {
      e.preventDefault();
      void shell.openExternal(url);
    }
  });

  // No connection the first time (nothing kept yet): a page that says so and tries again.
  win.webContents.on("did-fail-load", (_e, code, _desc, url, main) => {
    if (!main || code === -3 || !url.startsWith(ORIGIN)) return;
    void win.loadFile(path.join(__dirname, "offline.html"), { query: { to: GAME } });
  });

  void win.loadURL(GAME);
}

ipcMain.on("full:get", (e) => (e.returnValue = !!win?.isFullScreen()));
ipcMain.on("full:set", (_e, on) => win?.setFullScreen(!!on));
ipcMain.on("pref:get", (e) => (e.returnValue = prefs));
ipcMain.on("pref:set", (_e, p) => {
  prefs = { ...prefs, startFull: !!p?.startFull };
  writePrefs(prefs);
});
ipcMain.on("version", (e) => (e.returnValue = app.getVersion()));
ipcMain.on("quit", () => app.quit());

Menu.setApplicationMenu(null);
app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.whenReady().then(create);
app.on("window-all-closed", () => app.quit());
