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
const { DragSession, parsePreferences, actionURL } = require("./controls.cjs");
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
const preferencesFile = path.join(stateDir, "preferences.json");
let motionEnabled = true,
  preferencesError = false,
  popupMenu;
try {
  motionEnabled =
    parsePreferences(fs.readFileSync(preferencesFile, "utf8"))?.motionEnabled ??
    true;
} catch {}
const drag = new DragSession();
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
function currentState() {
  return { connection, positionError, preferencesError, motionEnabled };
}
function sendStatus() {
  if (win && !win.isDestroyed() && !win.webContents.isLoadingMainFrame())
    win.webContents.send("pet:state", currentState());
}
function moveDrag() {
  const wasActive = !!drag.active;
  const target = drag.update(screen.getCursorScreenPoint(), Date.now());
  if (target) win.setPosition(target.x, target.y);
  else if (wasActive && !drag.active) recover();
}
function endDrag() {
  if (!drag.active) return false;
  moveDrag();
  const moved = drag.end();
  recover();
  return moved;
}
function executeAction(action) {
  if (action === "hide") win.hide();
  else if (action === "quit") app.quit();
  else if (action === "toggle-motion") {
    motionEnabled = !motionEnabled;
    try {
      fs.writeFileSync(
        preferencesFile + ".tmp",
        JSON.stringify({ version: 1, motionEnabled }),
      );
      fs.renameSync(preferencesFile + ".tmp", preferencesFile);
      preferencesError = false;
    } catch {
      preferencesError = true;
    }
    updateMenu();
    sendStatus();
    return currentState();
  } else if (action === "menu") {
    endDrag();
    popupMenu?.closePopup(win);
    popupMenu = Menu.buildFromTemplate(interactionMenu());
    popupMenu.popup({ window: win });
  } else if (action === "drag-start")
    drag.begin(win.getBounds(), screen.getCursorScreenPoint(), Date.now());
  else if (action === "drag-move") moveDrag();
  else if (action === "drag-end") return endDrag();
  else if (actionURL(action)) return shell.openExternal(actionURL(action));
}
function interactionMenu() {
  return [
    ...[
      ["greet", "招手打招呼"],
      ["rest", "闭目休息"],
      ["wake", "唤醒"],
    ].map(([command, label]) => ({
      label,
      click: () => win.webContents.send("pet:command", command),
    })),
    {
      label: motionEnabled ? "暂停动画" : "恢复动画",
      click: () => executeAction("toggle-motion"),
    },
    { type: "separator" },
    ...[
      ["open-system", "指挥中心"],
      ["open-growth", "成长与属性"],
      ["open-tasks", "今日任务"],
      ["open-achievements", "成就"],
      ["open-shop", "商店"],
      ["open-settings", "设置"],
    ].map(([action, label]) => ({ label, click: () => executeAction(action) })),
    { type: "separator" },
    { label: "隐藏桌宠", click: () => executeAction("hide") },
    { label: "退出桌宠", click: () => executeAction("quit") },
  ];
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
    sendStatus();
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
    { label: "互动与主系统", submenu: interactionMenu() },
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
        return currentState();
      });
      ipcMain.handle("pet:action", (event, action) => {
        if (!validSender(event) || !allowedAction(action))
          throw new Error("Forbidden action");
        return executeAction(action);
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
        if (drag.active) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => recover(), 250);
      });
      win.on("close", savePosition);
      win.on("blur", endDrag);
      win.on("hide", endDrag);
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
          interactionMenu,
          executeAction,
          getPopup: () => popupMenu,
          stateDir,
          getState: currentState,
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
