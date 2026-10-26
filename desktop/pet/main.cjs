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
  session,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { DragSession, parsePreferences, actionURL } = require("./controls.cjs");
const { WindowsSpeech } = require("./speech.cjs");
const { OnlineSpeech, validAudioAck } = require("./online-speech.cjs");
const { SpeechBridge } = require("./speech-bridge.cjs");
const { LiveReplyVoice } = require("./live-reply-voice.cjs");
const { TaskBridge } = require("./task-bridge.cjs");
const { Companion, defaultPreferences } = require("./companion.cjs");
const { SCALES, sizeForScale, movePet, stepScale } = require("./size.cjs");
const { PetChatWindow, validateInlineAction } = require("./chat-window.cjs");
const { FloatingReply } = require("./reply-window.cjs");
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
const preferences = defaultPreferences();
let preferencesError = false,
  popupMenu,
  speech,
  bridge,
  companion,
  reminderTimer,
  startupEnabled = false,
  startupError = "",
  quitting = false;
let chatWindow, replyWindow, speechBridge, liveReplyVoice;
const startupOptions = {
  path: process.execPath,
  args: [`"${path.join(__dirname, "main.cjs")}"`, "--startup"],
};
try {
  Object.assign(
    preferences,
    parsePreferences(fs.readFileSync(preferencesFile, "utf8")) ?? {},
  );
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
function petBounds(position) {
  return placePet(
    position,
    screen.getAllDisplays(),
    screen.getPrimaryDisplay().id,
    sizeForScale(preferences.sizePercent),
  );
}
function recover(position = win.getBounds()) {
  win.setBounds(petBounds(position));
  savePosition();
  replyWindow?.paint();
}
function show() {
  recover();
  win.show();
  sendStatus();
}
function currentState() {
  return {
    connection,
    positionError,
    preferencesError,
    motionEnabled: preferences.motionEnabled,
    sizePercent: preferences.sizePercent,
    voiceEnabled: preferences.voiceEnabled,
    onlineVoice: !smoke && preferences.onlineVoice,
    speechConnection: {
      connected: speechBridge?.connected ?? false,
      error: speechBridge?.error ?? "",
      connecting: !!speechBridge?.window,
    },
    remindersEnabled: preferences.remindersEnabled,
    dnd: preferences.dnd,
    speech: speech?.status() ?? {
      available: false,
      busy: false,
      voice: "",
      error: "",
    },
    taskConnection: {
      connected: bridge?.connected ?? false,
      error: bridge?.error ?? "未连接今日任务",
      connecting: !!bridge?.window,
      nextAt: companion?.schedule.nextAt ?? null,
      timezone: bridge?.timezone ?? "Asia/Shanghai",
    },
    startupEnabled,
    startupError,
  };
}
function savePreferences(value) {
  try {
    fs.writeFileSync(
      preferencesFile + ".tmp",
      JSON.stringify({ version: 1, ...value }),
    );
    fs.renameSync(preferencesFile + ".tmp", preferencesFile);
    preferencesError = false;
  } catch {
    preferencesError = true;
  }
  sendStatus();
  return !preferencesError;
}
function speechEvent(value) {
  if (!quitting && !liveReplyVoice?.speechEvent(value))
    replyWindow?.speech(value);
  if (!quitting && win && !win.isDestroyed() && !win.webContents.isDestroyed())
    win.webContents.send("pet:speech", value);
  sendStatus();
}
function characterCommand(command) {
  if (command === "rest") companion?.activity({ resting: true });
  else companion?.activity({ resting: false });
  if (command === "rest") speech?.stop(true);
  win.webContents.send("pet:command", command);
  if (["greet", "nod", "tilt", "stretch", "happy"].includes(command))
    companion?.click();
}
function sendStatus() {
  if (
    !quitting &&
    win &&
    !win.isDestroyed() &&
    !win.webContents.isDestroyed() &&
    !win.webContents.isLoadingMainFrame()
  ) {
    win.webContents.send("pet:state", currentState());
    replyWindow?.warning(
      positionError
        ? "位置未保存，请检查目录权限"
        : preferencesError
          ? "桌宠偏好未保存，请检查目录权限"
          : "",
    );
  }
}
function moveDrag() {
  const wasActive = !!drag.active;
  const target = drag.update(screen.getCursorScreenPoint(), Date.now());
  if (target) movePet(win, target, petBounds(target));
  else if (wasActive && !drag.active) recover();
}
function endDrag() {
  if (!drag.active) return false;
  moveDrag();
  const moved = drag.end();
  recover();
  return moved;
}
function makeSpeech() {
  return !smoke && preferences.onlineVoice
    ? new OnlineSpeech({ bridge: speechBridge, onEvent: speechEvent })
    : new WindowsSpeech({
        onEvent: speechEvent,
        renderDirectory: smoke ? stateDir : undefined,
      });
}
function executeAction(action) {
  if (action === "connect-speech") return speechBridge?.connect();
  else if (action === "disconnect-speech") {
    speech.stop(true);
    return speechBridge?.disconnect();
  } else if (action === "toggle-online-voice") {
    speech.stop(true);
    preferences.onlineVoice = !preferences.onlineVoice;
    speech = makeSpeech();
    companion.speech = speech;
    savePreferences(preferences);
    updateMenu();
    return speech.init().then(() => sendStatus());
  } else if (action === "hide") win.hide();
  else if (action === "quit") app.quit();
  else if (action === "toggle-topmost") {
    preferences.alwaysOnTop = !preferences.alwaysOnTop;
    win.setAlwaysOnTop(preferences.alwaysOnTop);
    if (replyWindow?.window && !replyWindow.window.isDestroyed())
      replyWindow.window.setAlwaysOnTop(preferences.alwaysOnTop);
    savePreferences(preferences);
    updateMenu();
  } else if (action === "size-up" || action === "size-down") {
    return executeAction(
      `size-${stepScale(preferences.sizePercent, action === "size-up" ? 1 : -1)}`,
    );
  } else if (action === "open-chat") chatWindow.open();
  else if (action === "stop-chat") {
    chatWindow.stop();
    speech.stop(true);
  } else if (SCALES.some((scale) => action === `size-${scale}`)) {
    endDrag();
    preferences.sizePercent = Number(action.slice(5));
    win.webContents.setZoomFactor(preferences.sizePercent / 100);
    recover();
    savePreferences(preferences);
    updateMenu();
  } else if (action === "toggle-motion") {
    companion.setFlag("motionEnabled", !preferences.motionEnabled);
    updateMenu();
    sendStatus();
    return currentState();
  } else if (action === "menu") {
    endDrag();
    popupMenu?.closePopup(win);
    popupMenu = Menu.buildFromTemplate(interactionMenu());
    popupMenu.popup({ window: win });
  } else if (action === "drag-start") {
    companion.epoch++;
    speech.stop(true);
    drag.begin(win.getBounds(), screen.getCursorScreenPoint(), Date.now());
  } else if (action === "drag-move") moveDrag();
  else if (action === "drag-end") return endDrag();
  else if (action === "speak-click") {
    if (!smoke && preferences.onlineVoice && !speechBridge.connected)
      speechBridge.connect();
    companion.epoch++;
    return companion.click();
  } else if (action === "stop-speech" || action === "cancel-speech")
    speech.stop(action === "cancel-speech");
  else if (
    action === "toggle-voice" ||
    action === "toggle-reminders" ||
    action === "toggle-dnd"
  ) {
    const key = {
      "toggle-voice": "voiceEnabled",
      "toggle-reminders": "remindersEnabled",
      "toggle-dnd": "dnd",
    }[action];
    companion.setFlag(key, !preferences[key]);
    updateMenu();
    sendStatus();
  } else if (action === "connect-tasks") bridge.connect();
  else if (action === "disconnect-tasks") {
    companion.reset();
    speech.stop(true);
    return bridge.disconnect().then(() => sendStatus());
  } else if (action === "speak-tasks") {
    show();
    if (!bridge.connected) bridge.connect();
    else return companion.readNow();
  } else if (action === "activity-rest" || action === "activity-awake")
    companion.activity({ resting: action === "activity-rest" });
  else if (action === "activity-visible" || action === "activity-hidden")
    companion.activity({
      visible: action === "activity-visible" && win.isVisible(),
    });
  else if (action === "toggle-startup") {
    try {
      app.setLoginItemSettings({
        ...startupOptions,
        name: "EarthOnlinePet",
        openAtLogin: !startupEnabled,
        enabled: !startupEnabled,
      });
      startupEnabled = app.getLoginItemSettings(startupOptions).openAtLogin;
      startupError = "";
    } catch {
      startupError = "开机启动设置未保存";
    }
    updateMenu();
    sendStatus();
  } else if (actionURL(action)) return shell.openExternal(actionURL(action));
}
function interactionMenu() {
  return [
    {
      label: "任务发布、奖励与调整",
      click: () => executeAction("open-companion"),
    },
    {
      label: "桌宠置顶",
      type: "checkbox",
      checked: preferences.alwaysOnTop,
      click: () => executeAction("toggle-topmost"),
    },
    { label: "聊天历史与设置", click: () => executeAction("open-chat") },
    { label: "停止AI回答", click: () => executeAction("stop-chat") },
    {
      label: "桌宠大小",
      submenu: SCALES.map((scale) => ({
        label: `${scale}%`,
        type: "radio",
        checked: preferences.sizePercent === scale,
        click: () => executeAction(`size-${scale}`),
      })),
    },
    ...[
      ["greet", "招手打招呼"],
      ["rest", "闭目休息"],
      ["wake", "唤醒"],
      ["nod", "点点头"],
      ["tilt", "歪头看看"],
      ["stretch", "伸个懒腰"],
    ].map(([command, label]) => ({
      label,
      click: () => characterCommand(command),
    })),
    {
      label: preferences.motionEnabled ? "暂停动画" : "恢复动画",
      click: () => executeAction("toggle-motion"),
    },
    {
      label: preferences.voiceEnabled ? "关闭语音" : "开启语音",
      click: () => executeAction("toggle-voice"),
    },
    { label: "停止朗读", click: () => executeAction("stop-speech") },
    {
      label: "千雪在线女声",
      type: "checkbox",
      checked: !smoke && preferences.onlineVoice,
      click: () => executeAction("toggle-online-voice"),
    },
    {
      label: speechBridge?.connected
        ? "千雪语音已连接"
        : "连接千雪在线语音（原账号）",
      click: () => executeAction("connect-speech"),
    },
    { label: "语音按量计费，费用暂未并入原AI用量统计", enabled: false },
    { label: "断开在线语音", click: () => executeAction("disconnect-speech") },
    {
      label: "今日任务提醒",
      submenu: [
        {
          label: bridge?.connected
            ? "已连接今日任务"
            : "连接今日任务（原账号）",
          click: () => executeAction("connect-tasks"),
        },
        { label: "读一下今日任务", click: () => executeAction("speak-tasks") },
        { label: "主动提醒：08:00–22:00，每小时最多1次", enabled: false },
        {
          label: "开启主动任务提醒",
          type: "checkbox",
          checked: preferences.remindersEnabled,
          click: () => executeAction("toggle-reminders"),
        },
        {
          label: "免打扰",
          type: "checkbox",
          checked: preferences.dnd,
          click: () => executeAction("toggle-dnd"),
        },
        {
          label: "断开任务连接",
          click: () => executeAction("disconnect-tasks"),
        },
      ],
    },
    {
      label: "开机启动桌宠",
      type: "checkbox",
      checked: startupEnabled,
      click: () => executeAction("toggle-startup"),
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
    companion?.activity({ online: connection !== "offline" });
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
    !!win &&
    !win.isDestroyed() &&
    !event.sender.isDestroyed() &&
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame &&
    event.senderFrame.url === localURL
  );
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    if (win) show();
    if (argv?.includes("--chat")) chatWindow?.open();
  });
  app
    .whenReady()
    .then(async () => {
      const testOrigin = process.argv
        .find((arg) => arg.startsWith("--test-service="))
        ?.slice(15);
      if (!smoke)
        speechBridge = new SpeechBridge({
          BrowserWindow,
          session,
          base: "http://127.0.0.1:3000",
          onChange: () => {
            speech?.stop(true);
            sendStatus();
            if (tray && !tray.isDestroyed()) updateMenu();
          },
        });
      speech = makeSpeech();
      bridge = new TaskBridge({
        BrowserWindow,
        session,
        base: smoke && testOrigin ? testOrigin : "http://127.0.0.1:3000",
        onChange: () => {
          companion?.reset();
          sendStatus();
          if (!quitting && tray && !tray.isDestroyed()) updateMenu();
        },
      });
      companion = new Companion({
        bridge,
        speech,
        preferences,
        save: savePreferences,
      });
      liveReplyVoice = new LiveReplyVoice({
        speech: () => speech,
        allowed: () =>
          !smoke &&
          preferences.onlineVoice &&
          preferences.voiceEnabled &&
          speechBridge?.connected &&
          win?.isVisible() &&
          !companion.resting,
        paint: (text, label, expire = false) =>
          replyWindow?.update(text, label, expire),
      });
      chatWindow = new PetChatWindow({
        BrowserWindow,
        session,
        base: smoke && testOrigin ? testOrigin : "http://127.0.0.1:3000",
        onStopVoice: () => speech.stop(true),
        onEvent: (value) => {
          if (
            !quitting &&
            win &&
            !win.isDestroyed() &&
            !win.webContents.isDestroyed()
          ) {
            win.webContents.send("pet:chat-event", value);
            if (!liveReplyVoice.chat(value)) replyWindow?.chat(value);
          }
        },
        onReply: (reply) => {
          if (liveReplyVoice.complete(reply)) return;
          if (win && !win.isDestroyed() && win.isVisible()) {
            replyWindow.streamKey = null;
            replyWindow.update(reply, "白龙 · AI回答");
            if (!companion.resting) {
              replyWindow.nextText = reply;
              replyWindow.nextLabel = "白龙 · AI回答";
              companion.epoch++;
              speech.say(reply, preferences.voiceEnabled, "reply");
            }
          }
        },
      });
      try {
        startupEnabled = app.getLoginItemSettings(startupOptions).openAtLogin;
      } catch {}
      win = new BrowserWindow({
        ...placePet(
          readPosition(),
          screen.getAllDisplays(),
          screen.getPrimaryDisplay().id,
          sizeForScale(preferences.sizePercent),
        ),
        title: "地球 Online · 桌宠技术预览",
        frame: false,
        transparent: true,
        backgroundColor: "#00000000",
        hasShadow: false,
        resizable: false,
        maximizable: false,
        fullscreenable: false,
        alwaysOnTop: preferences.alwaysOnTop,
        skipTaskbar: true,
        show: false,
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          autoplayPolicy: "no-user-gesture-required",
          webSecurity: true,
          devTools: false,
          spellcheck: false,
        },
      });
      replyWindow = new FloatingReply({
        BrowserWindow,
        screen,
        anchor: () => (win && !win.isDestroyed() ? win.getBounds() : null),
        visible: () => win && !win.isDestroyed() && win.isVisible(),
        percent: () => preferences.sizePercent,
        topmost: () => preferences.alwaysOnTop,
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
      ipcMain.handle("pet:chat", (event, action, payload) => {
        if (!chatWindow.validSender(event))
          throw Error("Forbidden chat sender");
        return chatWindow.act(action, payload);
      });
      ipcMain.handle("pet:audio-ack", (event, value) => {
        if (!validSender(event) || !validAudioAck(value))
          throw Error("Forbidden audio acknowledgement");
        return speech.ack?.(value) ?? false;
      });
      ipcMain.handle("pet:inline-chat", (event, action, payload) => {
        if (!validSender(event)) throw Error("Forbidden inline sender");
        validateInlineAction(action, payload);
        return chatWindow.act(action, payload, win);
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
        companion.activity({ suspended: false });
        companion.reset();
        speech.stop(true);
        recover();
        void poll();
      });
      powerMonitor.on("suspend", () => companion.activity({ suspended: true }));
      win.on("moved", () => {
        replyWindow?.paint();
        if (drag.active) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => recover(), 250);
      });
      win.on("close", savePosition);
      win.on("closed", () => {
        if (!quitting) app.quit();
      });
      win.on("blur", endDrag);
      win.on("hide", endDrag);
      win.on("hide", () => companion.activity({ visible: false }));
      win.on("hide", () => {
        chatWindow.stopFor(win);
        replyWindow?.hide();
      });
      win.on("show", () => companion.activity({ visible: true }));
      win.webContents.on("render-process-gone", () => app.quit());
      await win.loadFile(path.join(__dirname, "index.html"));
      win.webContents.setZoomFactor(preferences.sizePercent / 100);
      win.show();
      await poll();
      await speech.init();
      sendStatus();
      console.log(
        JSON.stringify({
          event: "pet-ready",
          visible: win.isVisible(),
          topmost: win.isAlwaysOnTop(),
          configuredTopmost: preferences.alwaysOnTop,
          connection,
          bounds: win.getBounds(),
          displayCount: screen.getAllDisplays().length,
        }),
      );
      if (!smoke && process.argv.includes("--chat")) chatWindow.open();
      timer = setInterval(poll, 15000);
      reminderTimer = setInterval(() => void companion.tick(), 60000);
      if (smoke)
        await require(
          process.argv.includes("--audio-smoke")
            ? "./online-audio-native-smoke.cjs"
            : "./smoke.cjs",
        )({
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
          speech,
          bridge,
          companion,
          startupOptions,
          chatWindow,
          replyWindow,
          speechEvent,
        });
    })
    .catch((error) => {
      console.error("Pet startup failed:", error.message);
      app.exit(1);
    });
}
app.on("before-quit", () => {
  quitting = true;
  bridge?.dispose();
  speechBridge?.dispose();
  chatWindow?.dispose();
  replyWindow?.dispose();
  clearInterval(timer);
  clearInterval(reminderTimer);
  speech?.stop(true);
  clearTimeout(saveTimer);
  savePosition();
  tray?.destroy();
});
app.on("window-all-closed", () => app.quit());
