const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  screen,
  nativeImage,
  ipcMain,
  shell,
  powerMonitor,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  placePet,
  parsePosition,
  serviceState,
  allowedAction,
} = require("./policy.cjs");
const ROOT = path.resolve(__dirname, "../..");
const smoke = process.argv.includes("--smoke");
const stateArg = process.argv.find((arg) => arg.startsWith("--state-dir="));
const stateDir = stateArg
  ? path.resolve(stateArg.slice(12))
  : path.join(ROOT, ".data", "pet");
fs.mkdirSync(stateDir, { recursive: true });
app.setPath("userData", path.join(stateDir, "chromium"));
app.setAppUserModelId("EarthOnline.Pet.P001");
const positionFile = path.join(stateDir, "position.json");
const localURL = pathToFileURL(path.join(__dirname, "index.html")).href;
let win,
  tray,
  timer,
  saveTimer,
  connection = "offline",
  positionError = false,
  polling = false;
function readPosition() {
  try {
    return parsePosition(fs.readFileSync(positionFile, "utf8"));
  } catch {
    return null;
  }
}
function savePosition() {
  if (!win || win.isDestroyed()) return;
  const { x, y } = win.getBounds();
  try {
    fs.writeFileSync(
      positionFile + ".tmp",
      JSON.stringify({ version: 1, x, y }),
    );
    fs.renameSync(positionFile + ".tmp", positionFile);
    positionError = false;
  } catch {
    positionError = true;
  }
}
function recover(position = win.getBounds()) {
  win.setBounds(
    placePet(position, screen.getAllDisplays(), screen.getPrimaryDisplay().id),
  );
  savePosition();
}
function show() {
  recover();
  win.show();
}
async function poll() {
  if (polling) return;
  polling = true;
  try {
    const response = await fetch("http://127.0.0.1:3000/api/health", {
      signal: AbortSignal.timeout(2500),
      redirect: "error",
      credentials: "omit",
    });
    connection = response.ok ? serviceState(await response.json()) : "offline";
  } catch {
    connection = "offline";
  } finally {
    polling = false;
  }
}
function menuTemplate() {
  return [
    { label: "显示桌宠", click: show },
    { label: "隐藏桌宠", click: () => win.hide() },
    {
      label: "移回主屏",
      click: () => {
        recover(null);
        win.show();
      },
    },
    {
      label: "移到屏幕",
      submenu: screen.getAllDisplays().map((d, i) => ({
        label: `屏幕 ${i + 1} · ${Math.round(d.scaleFactor * 100)}%`,
        click: () => {
          recover({ x: d.workArea.x + 16, y: d.workArea.y + 16 });
          win.show();
        },
      })),
    },
    {
      label: "打开主系统",
      click: () => shell.openExternal("http://127.0.0.1:3000/#dashboard"),
    },
    { type: "separator" },
    { label: "退出桌宠", click: () => app.quit() },
  ];
}
function updateMenu() {
  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
}
function validSender(event) {
  return (
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame &&
    event.senderFrame.url === localURL
  );
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) show();
  });
  app
    .whenReady()
    .then(async () => {
      win = new BrowserWindow({
        ...placePet(
          readPosition(),
          screen.getAllDisplays(),
          screen.getPrimaryDisplay().id,
        ),
        title: "地球 Online · 桌宠技术预览",
        frame: false,
        transparent: true,
        backgroundColor: "#00000000",
        hasShadow: false,
        resizable: false,
        maximizable: false,
        fullscreenable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        show: false,
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
          devTools: false,
          spellcheck: false,
        },
      });
      win.webContents.on("will-navigate", (event) => event.preventDefault());
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.session.setPermissionRequestHandler(
        (_wc, _permission, done) => done(false),
      );
      win.webContents.session.setPermissionCheckHandler(() => false);
      ipcMain.handle("pet:status", (event) => {
        if (!validSender(event)) throw new Error("Forbidden sender");
        return { connection, positionError };
      });
      ipcMain.handle("pet:action", (event, action) => {
        if (!validSender(event) || !allowedAction(action))
          throw new Error("Forbidden action");
        if (action === "hide") win.hide();
        if (action === "quit") app.quit();
        if (action === "open-system")
          return shell.openExternal("http://127.0.0.1:3000/#dashboard");
      });
      // A generated local tray icon avoids remote assets and image dependencies.
      const pixels = Buffer.alloc(32 * 32 * 4);
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          const offset = (y * 32 + x) * 4;
          if ((x - 15.5) ** 2 + (y - 15.5) ** 2 < 180) {
            pixels[offset] = 190;
            pixels[offset + 1] = 175;
            pixels[offset + 2] = 65;
            pixels[offset + 3] = 255;
          }
        }
      tray = new Tray(
        nativeImage.createFromBitmap(pixels, { width: 32, height: 32 }),
      );
      tray.setToolTip("地球 Online · 桌宠技术预览");
      tray.on("double-click", show);
      updateMenu();
      for (const name of [
        "display-added",
        "display-removed",
        "display-metrics-changed",
      ]) {
        screen.on(name, () => {
          recover();
          updateMenu();
        });
      }
      powerMonitor.on("resume", () => {
        recover();
        void poll();
      });
      win.on("moved", () => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => recover(), 250);
      });
      win.on("close", savePosition);
      win.webContents.on("render-process-gone", () => app.quit());
      await win.loadFile(path.join(__dirname, "index.html"));
      win.show();
      await poll();
      console.log(
        JSON.stringify({
          event: "pet-ready",
          visible: win.isVisible(),
          connection,
          bounds: win.getBounds(),
          displayCount: screen.getAllDisplays().length,
        }),
      );
      timer = setInterval(poll, 15000);
      if (smoke)
        await require("./smoke.cjs")({
          app,
          win,
          tray,
          screen,
          powerMonitor,
          show,
          recover,
          savePosition,
          readPosition,
          poll,
          menuTemplate,
          stateDir,
          getState: () => ({ connection, positionError }),
        });
    })
    .catch((error) => {
      console.error("Pet startup failed:", error.message);
      app.exit(1);
    });
}
app.on("before-quit", () => {
  clearInterval(timer);
  clearTimeout(saveTimer);
  savePosition();
  tray?.destroy();
});
app.on("window-all-closed", () => app.quit());
