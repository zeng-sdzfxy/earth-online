const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async function companionSmoke(ctx, check) {
  const {
    win,
    speech,
    bridge,
    companion,
    executeAction,
    stateDir,
    app,
    startupOptions,
    getState,
  } = ctx;
  const js = (code) => win.webContents.executeJavaScript(code);
  const until = async (fn, label, timeout = 10000) => {
    const start = Date.now();
    while (!(await fn())) {
      if (Date.now() - start > timeout) throw Error(label);
      await wait(35);
    }
  };
  speech.stop(true);
  if (!companion.preferences.motionEnabled) {
    executeAction("toggle-motion");
    await wait(80);
  }
  const renderer = await js(
    "document.querySelector('.character').dataset.renderer",
  );
  check("regional mesh renderer is active", () =>
    assert.equal(renderer, "mesh"),
  );
  const frames = await js(
    "Number(document.querySelector('canvas').dataset.frames)",
  );
  await wait(180);
  const later = await js(
    "Number(document.querySelector('canvas').dataset.frames)",
  );
  check("mesh continuously redraws distinct regional motion", () =>
    assert.ok(later > frames),
  );
  await js("document.querySelector('.character').focus({focusVisible:true})");
  const outline = await js(
    "getComputedStyle(document.querySelector('.character')).outlineStyle",
  );
  check("no white dashed frame even when focus-visible", () =>
    assert.equal(outline, "none"),
  );
  check("local Chinese speech voice is available", () =>
    assert.equal(speech.available, true),
  );
  const events = [],
    originalEvent = speech.onEvent;
  speech.onEvent = (e) => {
    events.push(e);
    originalEvent(e);
  };
  const voiceId = speech.say("主人，这是本机中文语音测试。".repeat(5), true);
  await until(() => !speech.busy, "Chinese speech did not finish");
  const wave = path.join(stateDir, `speech-${process.pid}-${voiceId}.wav`),
    bytes = fs.readFileSync(wave);
  check(
    "real SAPI synthesizes a nonempty WAV without remote voice requests",
    () => {
      assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
      assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
      assert.ok(bytes.length > 1000);
    },
  );
  fs.copyFileSync(wave, path.join(stateDir, "voice-verified.wav"));
  const lifecycleId = 90001;
  ctx.speechEvent({
    type: "text",
    id: lifecycleId,
    text: "主人，口型跟随朗读状态。",
  });
  ctx.speechEvent({ type: "start", id: lifecycleId });
  await until(
    async () =>
      String(
        await js(
          "document.querySelector('.character-image').getAttribute('src')",
        ),
      ).includes("talk-v1"),
    "Mouth frame did not animate",
  );
  check("speech lifecycle drives visible speaking-mouth frame", () =>
    assert.ok(events.some((e) => e.type === "start")),
  );
  fs.writeFileSync(
    path.join(stateDir, "speaking.png"),
    (await win.webContents.capturePage()).toPNG(),
  );
  await until(
    () => ctx.replyWindow.window?.isVisible(),
    "Reply projection did not show",
  );
  check(
    "projection is transparent, read-only and cannot steal input focus",
    () => {
      const bubble = ctx.replyWindow.window,
        prefs = bubble.webContents.getLastWebPreferences();
      assert.equal(bubble.isFocusable(), false);
      assert.equal(prefs.sandbox, true);
      assert.equal(prefs.nodeIntegration, false);
    },
  );
  fs.writeFileSync(
    path.join(stateDir, "reply-projection.png"),
    (await ctx.replyWindow.window.webContents.capturePage()).toPNG(),
  );
  ctx.speechEvent({ type: "clear", id: lifecycleId });
  await wait(100);
  const clearedBubble = !ctx.replyWindow.window.isVisible();
  check("cleared speech hides the temporary bubble", () =>
    assert.equal(clearedBubble, true),
  );
  const beforeMute = fs
    .readdirSync(stateDir)
    .filter((n) => /^speech-.*\.wav$/.test(n)).length;
  if (companion.preferences.voiceEnabled) executeAction("toggle-voice");
  executeAction("speak-click");
  await wait(200);
  const text = await js("document.querySelector('#reaction').textContent");
  const bubbleVisible = ctx.replyWindow.window.isVisible();
  check("mute retains a text bubble without spawning speech", () => {
    assert.equal(bubbleVisible, true);
    assert.match(text, /宿主/);
    assert.equal(speech.busy, false);
    assert.equal(
      fs.readdirSync(stateDir).filter((n) => /^speech-.*\.wav$/.test(n)).length,
      beforeMute,
    );
  });
  await wait(8200);
  const expiredBubble = !ctx.replyWindow.window.isVisible();
  check("text-only speech bubble expires without leaving a panel", () =>
    assert.equal(expiredBubble, true),
  );
  executeAction("toggle-voice");
  const oldSet = app.setLoginItemSettings,
    oldGet = app.getLoginItemSettings,
    calls = [];
  let startup = getState().startupEnabled;
  try {
    app.setLoginItemSettings = (value) => {
      calls.push(value);
      startup = value.openAtLogin;
    };
    app.getLoginItemSettings = () => ({ openAtLogin: startup });
    executeAction("toggle-startup");
    executeAction("toggle-startup");
    check(
      "startup changes only on explicit actions with fixed program arguments",
      () => {
        assert.equal(calls.length, 2);
        assert.equal(calls[0].name, "EarthOnlinePet");
        assert.deepEqual(calls[0].args, startupOptions.args);
        assert.notEqual(calls[0].openAtLogin, calls[1].openAtLogin);
      },
    );
  } finally {
    app.setLoginItemSettings = oldSet;
    app.getLoginItemSettings = oldGet;
  }
  if (bridge.base === "http://127.0.0.1:3140") {
    const control = async (route, value) => {
      const response = await fetch(
        bridge.base + "/test/" + route,
        value
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(value),
            }
          : {},
      );
      assert.equal(response.status, 200);
      return response.json();
    };
    const fixture = await control("state");
    let clock = fixture.now;
    companion.clock = () => clock;
    companion.reset();
    const advance = async () => {
      clock += 3600000;
      await control("time", { now: clock });
    };
    check("task account session is ephemeral and starts disconnected", () => {
      assert.equal(bridge.session.isPersistent(), false);
      assert.equal(bridge.connected, false);
    });
    bridge.connect();
    await until(
      () =>
        bridge.window &&
        !bridge.window.isDestroyed() &&
        !bridge.window.webContents.isLoadingMainFrame(),
      "Connection page did not load",
    );
    const login = bridge.window,
      prefs = login.webContents.getLastWebPreferences();
    check("login has no native preload or Node access", () => {
      assert.ok(!prefs.preload);
      assert.equal(prefs.nodeIntegration, false);
      assert.equal(prefs.sandbox, true);
    });
    await login.webContents.executeJavaScript(
      "document.querySelector('input[name=password]').value='Pet-preview-2026';document.querySelector('form').requestSubmit()",
    );
    await until(
      () => bridge.connected,
      "Synthetic original-password connection failed: " + bridge.error,
    );
    const snapshot = await bridge.read();
    check(
      "authenticated task bridge exposes only the minimal projection",
      () => {
        assert.deepEqual(Object.keys(snapshot).sort(), [
          "asOf",
          "pending",
          "timezone",
          "today",
        ]);
        assert.ok(
          snapshot.pending.every(
            (t) => Object.keys(t).sort().join(",") === "id,title",
          ),
        );
      },
    );
    await until(() => !speech.busy, "Speech before reminder test");
    const taskEvents = () =>
      events.filter((e) => e.type === "text" && /（合成）/.test(e.text));
    if (process.argv.includes("--restore")) {
      check("reminder dedupe metadata survives restart without titles", () => {
        assert.ok(companion.schedule.history().ids.length >= 3);
        assert.ok(
          !JSON.stringify(companion.schedule.history()).includes("合成"),
        );
      });
      const before = taskEvents().length;
      await advance();
      await companion.tick();
      check("restarted app does not repeat already-reminded tasks", () =>
        assert.equal(taskEvents().length, before),
      );
    } else {
      const initial = taskEvents().length;
      await companion.tick();
      check("connection does not immediately replay task reminders", () =>
        assert.equal(taskEvents().length, initial),
      );
      await executeAction("speak-tasks");
      await until(() => !speech.busy, "Manual task speech");
      check("explicit task speech uses a current unfinished task", () =>
        assert.match(taskEvents().at(-1).text, /读书十分钟/),
      );
      await control("complete", { id: fixture.taskIds[0] });
      await advance();
      await companion.tick();
      await until(() => !speech.busy, "Automatic task speech");
      check(
        "automatic reminder rechecks completion and chooses an unannounced task",
        () => assert.match(taskEvents().at(-1).text, /整理笔记/),
      );
      const count = taskEvents().length;
      companion.setFlag("dnd", true);
      await advance();
      await companion.tick();
      check("DND suppresses speech for still-unfinished tasks", () =>
        assert.equal(taskEvents().length, count),
      );
      companion.setFlag("dnd", false);
      companion.activity({ resting: true });
      await advance();
      await companion.tick();
      check("rest suppresses proactive task speech", () =>
        assert.equal(taskEvents().length, count),
      );
      companion.activity({ resting: false });
      await companion.tick();
      check("waking does not replay a missed reminder", () =>
        assert.equal(taskEvents().length, count),
      );
      await advance();
      await companion.tick();
      await until(() => !speech.busy, "Fresh task reminder");
      check("one fresh task is announced after a full new interval", () =>
        assert.match(taskEvents().at(-1).text, /练习英语/),
      );
      const finalCount = taskEvents().length;
      await advance();
      await companion.tick();
      check(
        "one task is not announced automatically twice on the same day",
        () => assert.equal(taskEvents().length, finalCount),
      );
    }
    await executeAction("disconnect-tasks");
    check("disconnect clears task access immediately", () =>
      assert.equal(bridge.connected, false),
    );
    const unauthorized = await bridge.session.fetch(
      bridge.base + "/api/pet/tasks/today",
      { credentials: "include" },
    );
    check("disconnected session cannot read task details", () =>
      assert.equal(unauthorized.status, 401),
    );
  }
  speech.stop(true);
  speech.onEvent = originalEvent;
  if (companion.preferences.motionEnabled) executeAction("toggle-motion");
};
