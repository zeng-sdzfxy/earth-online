const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { shell } = require("electron");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
module.exports = async function interactionSmoke(ctx, check) {
  const {
    win,
    screen,
    stateDir,
    interactionMenu,
    executeAction,
    getPopup,
    getState,
  } = ctx;
  const js = (code) => win.webContents.executeJavaScript(code);
  const state = () => js("document.querySelector('.character').dataset.state");
  const checkState = async (name, expected) => {
    const actual = await state();
    check(name, () =>
      Array.isArray(expected)
        ? assert.ok(
            expected.includes(actual),
            `${name}: expected ${expected.join("/")}, actual ${actual}`,
          )
        : assert.equal(actual, expected),
    );
  };
  const key = async (key) => {
    await js(
      `document.querySelector('.character').dispatchEvent(new KeyboardEvent('keydown', {key:${JSON.stringify(key)},bubbles:true}))`,
    );
    await wait(60);
  };
  const menuCommand = async (label) => {
    interactionMenu()
      .find((item) => item.label === label)
      .click();
    await wait(100);
  };
  const shot = async (name) =>
    fs.writeFileSync(
      path.join(stateDir, name + ".png"),
      (await win.webContents.capturePage()).toPNG(),
    );
  const restore = process.argv.includes("--restore");
  if (restore)
    check("animation pause preference survives a new process", () =>
      assert.equal(getState().motionEnabled, false),
    );
  if (!getState().motionEnabled) {
    executeAction("toggle-motion");
    await wait(100);
  }
  const ready = await js(
    "document.querySelector('.character').dataset.assetError !== 'true'",
  );
  check("all expression assets decode", () => assert.equal(ready, true));
  await key("Escape");
  const reduced = await js(
    "matchMedia('(prefers-reduced-motion: reduce)').matches",
  );
  if (reduced) {
    // Only emulate this app's media query; never change the user's OS settings.
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
    await wait(100);
  }
  const firstFrame = (await win.webContents.capturePage()).toBitmap();
  await wait(700);
  const secondFrame = (await win.webContents.capturePage()).toBitmap();
  check("idle animation changes actual rendered pixels", () =>
    assert.equal(firstFrame.equals(secondFrame), false),
  );
  await shot("idle");
  await key("Escape");
  const blinkFrame =
    await js(`new Promise((resolve,reject) => { const start=Date.now(); const timer=setInterval(() => {
    if(document.querySelector('.character').dataset.state==='blink') { clearInterval(timer); resolve(document.querySelector('.character-image').getAttribute('src')); }
    else if(Date.now()-start>6500) { clearInterval(timer); reject(new Error('Automatic blink did not run')); }
  },20); })`);
  check("real idle timer swaps to the closed-eye frame", () =>
    assert.match(blinkFrame, /blink-v1\.png$/),
  );
  await wait(230);
  await checkState("blink returns to idle", "idle");
  win.hide();
  await wait(120);
  const hiddenMotion = await js(
    "document.querySelector('.character').dataset.motion",
  );
  check("hidden windows stop motion", () =>
    assert.equal(hiddenMotion, "false"),
  );
  win.show();
  await wait(120);
  await checkState("show resumes without replaying old gestures", "idle");
  if (!win.webContents.debugger.isAttached())
    win.webContents.debugger.attach("1.3");
  await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await wait(150);
  const reducedData = await js(
    "({motion:document.querySelector('.character').dataset.motion, animation:getComputedStyle(document.querySelector('.character-image')).animationName})",
  );
  check("system reduced-motion stops CSS and automatic animation", () => {
    assert.equal(reducedData.motion, "false");
    assert.equal(reducedData.animation, "none");
  });
  await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
    features: [],
  });
  win.webContents.debugger.detach();
  await wait(100);
  await menuCommand("招手打招呼");
  await checkState("native menu greeting reaches the renderer", "greet");
  await shot("greet");
  await menuCommand("闭目休息");
  assert.equal(await state(), "rest");
  await wait(1850);
  await checkState(
    "rest interrupts prior gestures without late reversion",
    "rest",
  );
  await shot("rest");
  await key("Enter");
  const woke = await state();
  await key("Escape");
  const cancelled = await state();
  check("keyboard wakes and Escape cancels", () => {
    assert.equal(woke, "greet");
    assert.equal(cancelled, "idle");
  });
  const area = screen.getPrimaryDisplay().workArea;
  ctx.recover({ x: area.x + 100, y: area.y + 100 });
  await wait(150);
  const center = await js(
    "(() => {const r=document.querySelector('.character').getBoundingClientRect();return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}})()",
  );
  center.x = Math.round(center.x * win.webContents.getZoomFactor());
  center.y = Math.round(center.y * win.webContents.getZoomFactor());
  win.setFocusable(true);
  win.focus();
  win.webContents.sendInputEvent({
    type: "mouseDown",
    ...center,
    button: "left",
    clickCount: 1,
  });
  await wait(70);
  win.webContents.sendInputEvent({
    type: "mouseUp",
    ...center,
    button: "left",
    clickCount: 1,
  });
  for (
    let attempt = 0;
    attempt < 20 &&
    !["happy", "nod", "tilt", "stretch"].includes(await state());
    attempt++
  )
    await wait(50);
  await checkState("native left click triggers a reaction", [
    "happy",
    "nod",
    "tilt",
    "stretch",
  ]);
  const focusOutline = await js(
    "document.querySelector('.character').focus({focusVisible:true});getComputedStyle(document.querySelector('.character')).outlineStyle",
  );
  check("character has no rectangular focus outline", () =>
    assert.equal(focusOutline, "none"),
  );
  await key("Escape");
  const originalCursor = screen.getCursorScreenPoint;
  let cursor = { x: 100, y: 100 };
  try {
    screen.getCursorScreenPoint = () => cursor;
    const before = win.getBounds();
    win.webContents.sendInputEvent({
      type: "mouseDown",
      ...center,
      button: "left",
      clickCount: 1,
    });
    await wait(70);
    cursor = { x: 124, y: 116 };
    win.webContents.sendInputEvent({
      type: "mouseMove",
      x: center.x + 24,
      y: center.y + 16,
      movementX: 24,
      movementY: 16,
    });
    await wait(100);
    win.webContents.sendInputEvent({
      type: "mouseUp",
      x: center.x + 24,
      y: center.y + 16,
      button: "left",
      clickCount: 1,
    });
    await wait(200);
    const after = win.getBounds();
    check(
      "native drag moves actual window using cursor offsets without tap",
      () => {
        assert.ok(Math.abs(after.x - before.x - 24) <= 1);
        assert.ok(Math.abs(after.y - before.y - 16) <= 1);
      },
    );
    assert.equal(await state(), "idle");
  } finally {
    screen.getCursorScreenPoint = originalCursor;
  }
  const previousPopup = getPopup();
  win.webContents.sendInputEvent({
    type: "mouseDown",
    ...center,
    button: "right",
    clickCount: 1,
  });
  win.webContents.sendInputEvent({
    type: "mouseUp",
    ...center,
    button: "right",
    clickCount: 1,
  });
  await wait(120);
  check("right-click creates a native context menu", () =>
    assert.ok(getPopup() && getPopup() !== previousPopup),
  );
  getPopup().closePopup(win);
  const keyboardPopup = getPopup();
  await js("document.querySelector('.character').focus()");
  win.webContents.sendInputEvent({
    type: "keyDown",
    keyCode: "F10",
    modifiers: ["shift"],
  });
  win.webContents.sendInputEvent({
    type: "keyUp",
    keyCode: "F10",
    modifiers: ["shift"],
  });
  await wait(100);
  check("keyboard context menu is accessible", () =>
    assert.notEqual(getPopup(), keyboardPopup),
  );
  getPopup().closePopup(win);
  const originalOpen = shell.openExternal,
    opened = [];
  try {
    shell.openExternal = async (url) => {
      opened.push(url);
    };
    for (const label of [
      "指挥中心",
      "成长与属性",
      "今日任务",
      "成就",
      "商店",
      "设置",
    ])
      await interactionMenu()
        .find((item) => item.label === label)
        .click();
    check("all system menu callbacks use fixed routes and no credentials", () =>
      assert.deepEqual(
        opened,
        [
          "dashboard",
          "growth",
          "tasks",
          "achievements",
          "rewards",
          "settings",
        ].map((route) => `http://127.0.0.1:3000/#${route}`),
      ),
    );
    await interactionMenu()
      .find((item) => item.label === "任务发布、奖励与调整")
      .click();
    check(
      "native task entry opens only fixed authenticated browser panel",
      () =>
        assert.equal(
          opened.at(-1),
          "http://127.0.0.1:3000/?companion=tasks#tasks",
        ),
    );
  } finally {
    shell.openExternal = originalOpen;
  }
  executeAction("toggle-motion");
  await wait(150);
  const paused = await js(
    "({motion:document.querySelector('.character').dataset.motion, animation:getComputedStyle(document.querySelector('.character-image')).animationName})",
  );
  check("pause stops animation while keeping controls", () => {
    assert.equal(paused.motion, "false");
    assert.equal(paused.animation, "none");
  });
  await key("Enter");
  assert.ok(["happy", "nod", "tilt", "stretch"].includes(await state()));
  await shot("paused-interaction");
  const file = path.join(stateDir, "preferences.json"),
    backup = path.join(stateDir, "preferences-saved.json");
  const topmost = win.isAlwaysOnTop();
  executeAction("toggle-topmost");
  check("topmost menu changes actual native window", () =>
    assert.equal(win.isAlwaysOnTop(), !topmost),
  );
  executeAction("toggle-topmost");
  const priorSize = getState().sizePercent;
  executeAction("size-100");
  await js(
    "document.querySelector('.character').dispatchEvent(new WheelEvent('wheel',{deltaY:-120,bubbles:true,cancelable:true}))",
  );
  await wait(220);
  check("wheel renderer changes canonical size through IPC", () =>
    assert.equal(getState().sizePercent, 125),
  );
  executeAction(`size-${priorSize}`);
  fs.renameSync(file, backup);
  fs.mkdirSync(file);
  executeAction("toggle-motion");
  await wait(100);
  check("preference save failure is visible", () =>
    assert.equal(getState().preferencesError, true),
  );
  assert.match(
    await js("document.querySelector('#position').textContent"),
    /偏好未保存/,
  );
  fs.renameSync(
    file,
    path.join(
      stateDir,
      restore ? "restore-preference-failure" : "first-preference-failure",
    ),
  );
  fs.renameSync(backup, file);
  executeAction("toggle-motion");
  await wait(100);
  check("preference write recovers without storing business data", () => {
    assert.equal(getState().preferencesError, false);
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(value.version, 1);
    assert.equal(value.motionEnabled, false);
    assert.deepEqual(Object.keys(value).sort(), [
      "alwaysOnTop",
      "dnd",
      "motionEnabled",
      "onlineVoice",
      "reminderHistory",
      "remindersEnabled",
      "sizePercent",
      "version",
      "voiceEnabled",
    ]);
  });
  await key("Escape");
};
