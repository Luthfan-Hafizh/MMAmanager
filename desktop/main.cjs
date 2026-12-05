// MMA Manager as a PC game: a window around the game, full screen like a game from Steam. The game
// inside is the website's (GAME below), kept on the computer by its service worker: every deploy
// reaches the next launch by itself, and it plays offline. This window rarely needs changing.

const { app, BrowserWindow, Menu, ipcMain, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

const OFFICIAL = "https://mma-manager-eta.vercel.app/";
// The window only ever opens the real game. Another address is honoured only for a test server on
// this computer (MMAM_URL=http://localhost:...), never a site somewhere else.
function gameUrl() {
  const want = process.env.MMAM_URL;
  if (!want) return OFFICIAL;
  try {
    const u = new URL(want);
    if ((u.protocol === "http:" || u.protocol === "https:") && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)) return u.href;
  } catch {
    /* not an address */
  }
  return OFFICIAL;
}
const GAME = gameUrl();
const ORIGIN = new URL(GAME).origin;
const OFFLINE = path.join(__dirname, "offline.html");

/** A page of the game itself, or the window's own offline page: the only ones the window talks to. */
function ours(url) {
  try {
    const u = new URL(url);
    if (u.origin === ORIGIN) return true;
    return u.protocol === "file:" && path.normalize(fileURLToPath(u)).toLowerCase() === path.normalize(OFFLINE).toLowerCase();
  } catch {
    return false;
  }
}

/** Out to the computer's browser: web links only, never a file, a program or a system setting. */
function openOutside(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "https:" || u.protocol === "http:") void shell.openExternal(u.href);
  } catch {
    /* not an address */
  }
}

// Every page in a sandbox, whatever a window asks for.
app.enableSandbox();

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
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      // A save dropped on the window goes to the game, never opens as a page of its own.
      navigateOnDragDrop: false,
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
    openOutside(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (ours(url)) return;
    e.preventDefault();
    openOutside(url);
  });
  win.webContents.on("will-redirect", (e, url) => {
    if (!ours(url)) e.preventDefault();
  });
  // No pages inside the page.
  win.webContents.on("will-attach-webview", (e) => e.preventDefault());

  // No connection the first time (nothing kept yet): a page that says so and tries again.
  win.webContents.on("did-fail-load", (_e, code, _desc, url, main) => {
    if (!main || code === -3 || !url.startsWith(ORIGIN)) return;
    void win.loadFile(OFFLINE, { query: { to: GAME } });
  });

  void win.loadURL(GAME);
}

// The window's few commands answer the game's own pages only.
const fromGame = (e) => !!e.senderFrame && ours(e.senderFrame.url);
const answer = (e, v) => (e.returnValue = fromGame(e) ? v : null);
ipcMain.on("full:get", (e) => answer(e, !!win?.isFullScreen()));
ipcMain.on("full:set", (e, on) => fromGame(e) && win?.setFullScreen(!!on));
ipcMain.on("pref:get", (e) => answer(e, prefs));
ipcMain.on("pref:set", (e, p) => {
  if (!fromGame(e)) return;
  prefs = { ...prefs, startFull: !!p?.startFull };
  writePrefs(prefs);
});
ipcMain.on("version", (e) => answer(e, app.getVersion()));
ipcMain.on("quit", (e) => fromGame(e) && app.quit());

Menu.setApplicationMenu(null);
app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.whenReady().then(() => {
  // The game asks for nothing but full screen: no camera, microphone, location or notifications.
  const allow = new Set(["fullscreen", "clipboard-sanitized-write"]);
  session.defaultSession.setPermissionRequestHandler((wc, perm, done, d) => done(allow.has(perm) && ours(d?.requestingUrl ?? wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((_wc, perm, origin) => allow.has(perm) && (origin === ORIGIN || origin === "file://"));
  create();
});
// Any other window or page that ever turns up is held to the same rules.
app.on("web-contents-created", (_e, wc) => {
  wc.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  wc.on("will-attach-webview", (e) => e.preventDefault());
});
app.on("window-all-closed", () => app.quit());
