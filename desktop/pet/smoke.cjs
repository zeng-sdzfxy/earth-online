// Explicit native test mode; never opens or modifies a business database.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
module.exports = async function smoke(ctx) {
  const {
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
    getState,
  } = ctx;
  const checks = [];
  const check = (name, fn) => {
    fn();
    checks.push(name);
  };
  const errors = [];
  // Test-only isolation: physical desktop input must not alter timed assertions.
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setFocusable(false);
  win.webContents.on("console-message", (details) => {
    if (details.level === "error") errors.push(details.message);
  });
  try {
    await win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
      const start = Date.now(); const timer = setInterval(() => {
        if (document.querySelector('.character').dataset.ready === 'true') { clearInterval(timer); resolve(); }
        else if (Date.now() - start > 5000) { clearInterval(timer); reject(new Error('Renderer not ready')); }
      }, 30);
    })`);
    check("native transparent and visible window", () => {
      assert.equal(win.isVisible(), true);
      // Electron returns RGB here; actual transparency is checked from capturePage alpha below.
      assert.equal(win.getBackgroundColor(), "#000000");
      assert.equal(win.isAlwaysOnTop(), true);
      assert.equal(win.isResizable(), false);
    });
    await win.webContents.executeJavaScript(`window.__petInputTrace=[];
      for (const type of ['pointerdown','pointerup','keydown']) document.addEventListener(type, e => {
        if(type !== 'keydown' || ['Enter',' ','Escape','F10'].includes(e.key))
          window.__petInputTrace.push({type, trusted:e.isTrusted, key:type==='keydown'?e.key:null, state:document.querySelector('.character').dataset.state});
      },true);`);
    const prefs = win.webContents.getLastWebPreferences();
    check("sandboxed local renderer", () => {
      assert.equal(prefs.sandbox, true);
      assert.equal(prefs.contextIsolation, true);
      assert.equal(prefs.nodeIntegration, false);
      assert.equal(prefs.webSecurity, true);
    });
    const context = await win.webContents.executeJavaScript(
      "({node: typeof require, process: typeof process, api: Object.keys(window.pet).sort()})",
    );
    check("no renderer Node or general IPC", () =>
      assert.deepEqual(context, {
        node: "undefined",
        process: "undefined",
        api: [
          "act",
          "audioAck",
          "inline",
          "onChat",
          "onCommand",
          "onSpeech",
          "onStatus",
          "status",
        ],
      }),
    );
    const character = await win.webContents.executeJavaScript(`(async () => {
      const img = document.querySelector('.character-image');
      if (!img) throw new Error('Missing character illustration');
      await img.decode();
      const bounds = img.getBoundingClientRect();
      return { width: img.naturalWidth, height: img.naturalHeight, top: bounds.top,
        bottom: bounds.bottom, viewport: innerHeight };
    })()`);
    check("full-body local character loads without clipping", () => {
      assert.ok(character.width > 0 && character.height > character.width);
      assert.ok(character.top >= 0 && character.bottom <= character.viewport);
    });
    const minimalUI = await win.webContents.executeJavaScript(
      "({controls:document.querySelectorAll('section,nav').length,input:!!document.querySelector('#inline-text'),bubbleHidden:document.querySelector('#reaction').hidden})",
    );
    check(
      "idle pet keeps only a direct input without the old control panel",
      () =>
        assert.deepEqual(minimalUI, {
          controls: 0,
          input: true,
          bubbleHidden: true,
        }),
    );
    const rejected = await win.webContents.executeJavaScript(
      "window.pet.act('exec').then(() => false, () => true)",
    );
    check("unlisted IPC action rejected", () => assert.equal(rejected, true));
    const before = readPosition();
    if (process.argv.includes("--restore")) {
      check("independent process restored saved position", () => {
        assert.ok(before);
        assert.equal(win.getBounds().x, before.x);
        assert.equal(win.getBounds().y, before.y);
        const expected = JSON.parse(
          fs.readFileSync(path.join(stateDir, "expected.json"), "utf8"),
        );
        assert.equal(before.x, expected.x);
        assert.equal(before.y, expected.y);
      });
    }
    check("native tray created with recovery menu", () => {
      assert.equal(tray.isDestroyed(), false);
      assert.ok(menuTemplate().some((item) => item.label === "显示桌宠"));
    });
    menuTemplate()
      .find((item) => item.label === "隐藏桌宠")
      .click();
    check("tray hides pet", () => assert.equal(win.isVisible(), false));
    menuTemplate()
      .find((item) => item.label === "显示桌宠")
      .click();
    check("tray restores pet", () => assert.equal(win.isVisible(), true));
    win.hide();
    const { spawn } = require("node:child_process");
    const duplicateCode = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [path.join(__dirname, "main.cjs"), `--state-dir=${stateDir}`],
        {
          windowsHide: true,
          stdio: "ignore",
        },
      );
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error("Duplicate instance did not exit"));
      }, 10000);
      child.on("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      child.on("exit", (code) => {
        clearTimeout(timeout);
        resolve(code);
      });
    });
    await wait(100);
    check("second launch reuses and restores the original window", () => {
      assert.equal(duplicateCode, 0);
      assert.equal(require("electron").BrowserWindow.getAllWindows().length, 1);
      assert.equal(win.isVisible(), true);
    });
    await win.webContents.executeJavaScript("window.pet.act('hide')");
    check("renderer hide control", () => assert.equal(win.isVisible(), false));
    show();
    recover({ x: -500000, y: 500000 });
    for (const event of [
      "display-added",
      "display-removed",
      "display-metrics-changed",
    ])
      screen.emit(event);
    powerMonitor.emit("resume");
    check("topology and resume event recovery", () => {
      const b = win.getBounds();
      assert.ok(
        screen
          .getAllDisplays()
          .some(
            (d) =>
              b.x >= d.workArea.x &&
              b.y >= d.workArea.y &&
              b.x + b.width <= d.workArea.x + d.workArea.width &&
              b.y + b.height <= d.workArea.y + d.workArea.height,
          ),
      );
    });
    for (const point of [
      { x: 500000, y: -500000 },
      { x: 500000, y: 500000 },
    ]) {
      recover(point);
      const bounds = win.getBounds();
      assert.ok(
        screen
          .getAllDisplays()
          .some(
            (d) =>
              bounds.x >= d.workArea.x &&
              bounds.y >= d.workArea.y &&
              bounds.x + bounds.width <= d.workArea.x + d.workArea.width &&
              bounds.y + bounds.height <= d.workArea.y + d.workArea.height,
          ),
        JSON.stringify(bounds),
      );
    }
    // Simulate health failures; do not stop the user's formal service.
    await wait(2700);
    const originalFetch = global.fetch;
    try {
      global.fetch = async () => {
        throw new Error("synthetic offline");
      };
      await poll();
      await wait(100);
      const offline = await win.webContents.executeJavaScript(
        "document.querySelector('#connection').textContent",
      );
      check("offline label and controls survive", () =>
        assert.match(offline, /离线/),
      );
      await win.webContents.executeJavaScript(
        "document.querySelector('.character').dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}))",
      );
      const offlineReaction = await win.webContents.executeJavaScript(
        "document.querySelector('.character').dataset.state",
      );
      check("offline keyboard interaction remains available", () =>
        assert.equal(offlineReaction, "happy"),
      );
      global.fetch = async () => ({
        ok: true,
        json: async () => ({ status: "ok", systemReady: false }),
      });
      await poll();
      check("model unavailable differs from service offline", () =>
        assert.equal(getState().connection, "model-unavailable"),
      );
    } finally {
      global.fetch = originalFetch;
    }
    await poll();
    await wait(100);
    check("real loopback health recovers", () =>
      assert.notEqual(getState().connection, "offline"),
    );
    await require("./size-smoke.cjs")(ctx, check);
    await require("./interaction-smoke.cjs")(ctx, check);
    await require("./companion-smoke.cjs")(ctx, check);
    if (
      process.argv.some((arg) => arg === "--test-service=http://127.0.0.1:3140")
    )
      await require("./chat-smoke.cjs")(ctx, check);
    if (
      process.argv.some((arg) => arg === "--test-service=http://127.0.0.1:3140")
    )
      await require("./inline-smoke.cjs")(ctx, check);
    ctx.executeAction("size-125");
    const current = win.getBounds();
    recover({ x: current.x + 21, y: current.y - 19 });
    await wait(400);
    savePosition();
    check("position only persistence", () => {
      const saved = JSON.parse(
        fs.readFileSync(path.join(stateDir, "position.json"), "utf8"),
      );
      assert.deepEqual(Object.keys(saved).sort(), ["version", "x", "y"]);
      assert.equal(saved.x, win.getBounds().x);
      assert.equal(saved.y, win.getBounds().y);
    });
    fs.writeFileSync(
      path.join(stateDir, "expected.json"),
      JSON.stringify(readPosition()),
    );
    // Verify save errors are visible and recovery works, using the independent test directory.
    const positionPath = path.join(stateDir, "position.json");
    const savedPath = path.join(stateDir, "position-saved.json");
    fs.renameSync(positionPath, savedPath);
    fs.mkdirSync(positionPath);
    savePosition();
    check("position write failure is reported", () =>
      assert.equal(getState().positionError, true),
    );
    // Preserve the failure fixture by renaming, without deleting anything.
    fs.renameSync(positionPath, path.join(stateDir, "write-failure-directory"));
    fs.renameSync(savedPath, positionPath);
    savePosition();
    check("position save recovers", () =>
      assert.equal(getState().positionError, false),
    );
    await wait(350);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(stateDir, "pet.png"), image.toPNG());
    const pixels = image.toBitmap();
    let transparent = 0,
      visible = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) transparent++;
      if (pixels[i] > 200) visible++;
    }
    check("rendered surface contains transparent and visible pixels", () => {
      assert.ok(transparent > 100);
      assert.ok(visible > 100);
    });
    const popup = await win.webContents.executeJavaScript(
      "window.open('https://example.invalid') === null",
    );
    check("new windows denied", () => assert.equal(popup, true));
    // Audio legitimately creates a reply projection; keep the earlier single-instance
    // window-count assertion isolated from this additional feature's side effects.
    await require("./online-speech-smoke.cjs")(ctx, check);
    check("no page console errors", () => assert.deepEqual(errors, []));
    fs.writeFileSync(
      path.join(stateDir, "result.json"),
      JSON.stringify(
        {
          checks,
          displays: screen.getAllDisplays().map((d) => ({
            id: d.id,
            scaleFactor: d.scaleFactor,
            workArea: d.workArea,
          })),
          state: getState(),
          errors,
        },
        null,
        2,
      ),
    );
    console.log(JSON.stringify({ passed: checks.length, stateDir }));
    app.quit();
  } catch (error) {
    fs.writeFileSync(
      path.join(stateDir, "failure.json"),
      JSON.stringify(
        {
          checks,
          bounds: win.getBounds(),
          displays: screen.getAllDisplays().map((d) => ({
            id: d.id,
            scaleFactor: d.scaleFactor,
            workArea: d.workArea,
          })),
          error: error.stack,
          inputs: await win.webContents.executeJavaScript(
            "window.__petInputTrace || []",
          ),
        },
        null,
        2,
      ),
    );
    console.error(error);
    app.exit(1);
  }
};
