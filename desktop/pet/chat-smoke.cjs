const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, label) {
  const start = Date.now();
  while (!(await fn())) {
    if (Date.now() - start > 8000) throw Error(label);
    await wait(50);
  }
}
module.exports = async (ctx, check) => {
  const {
    chatWindow: chat,
    executeAction,
    win,
    stateDir,
    speech,
    bridge,
  } = ctx;
  const restore = process.argv.includes("--restore"),
    tag = restore ? "restart" : "first";
  executeAction("open-chat");
  await until(
    () => chat.window && !chat.window.webContents.isLoadingMainFrame(),
    "Chat window not loaded",
  );
  const window = chat.window;
  window.setIgnoreMouseEvents(true);
  window.setFocusable(false);
  const js = (code) => window.webContents.executeJavaScript(code);
  await until(
    () => js("document.body.dataset.ready==='true'"),
    "Chat renderer not ready",
  );
  check(
    "chat local window is sandboxed and has only fixed chat preload",
    () => {
      const prefs = window.webContents.getLastWebPreferences();
      assert.equal(prefs.sandbox, true);
      assert.equal(prefs.nodeIntegration, false);
      assert.equal(prefs.contextIsolation, true);
    },
  );
  const surface = await js(
    "({node:typeof require,api:Object.keys(window.petChat).sort()})",
  );
  check("chat renderer has no Node, cookies or general IPC", () =>
    assert.deepEqual(surface, { node: "undefined", api: ["act", "onEvent"] }),
  );
  check("pet renderer cannot impersonate chat sender", () =>
    assert.equal(
      chat.validSender({
        sender: win.webContents,
        senderFrame: win.webContents.mainFrame,
      }),
      false,
    ),
  );
  const calls = async () =>
    await (await fetch("http://127.0.0.1:3140/test/chat-calls")).json();
  const beforeLogin = (await calls()).length;
  await js("document.querySelector('#connect').click()");
  await until(
    () =>
      chat.bridge.window &&
      !chat.bridge.window.webContents.isLoadingMainFrame(),
    "Chat login not loaded",
  );
  const login = chat.bridge.window;
  login.setIgnoreMouseEvents(true);
  login.setFocusable(false);
  check(
    "chat login has no native preload and uses independent memory session",
    () => {
      assert.ok(!login.webContents.getLastWebPreferences().preload);
      assert.equal(chat.bridge.session.isPersistent(), false);
      assert.notEqual(chat.bridge.session, bridge.session);
    },
  );
  await login.webContents.executeJavaScript(
    "document.querySelector('input').value='Pet-preview-2026';document.querySelector('button').click()",
  );
  await until(() => chat.bridge.connected, "Chat login did not connect");
  await until(
    () => js("!document.querySelector('#send').disabled"),
    "Chat send not enabled",
  );
  check("chat login does not enable task reminders", () =>
    assert.equal(bridge.connected, false),
  );
  const initialCalls = (await calls()).length;
  await wait(150);
  check("login and history do not call model", () =>
    assert.equal(initialCalls, beforeLogin),
  );
  const submit = async (text, context = false) => {
    await js(
      `document.querySelector('#text').value=${JSON.stringify(text)};document.querySelector('#context').checked=${context};document.querySelector('#form').requestSubmit()`,
    );
  };
  await submit("合成桌宠问候 " + tag);
  await until(
    () =>
      js(
        "document.querySelector('#stop').hidden&&document.querySelector('#history').textContent.includes('十分钟')",
      ),
    "Chat did not finish",
  );
  const first = (await calls()).at(-1);
  check("native chat sends only current text by default", () =>
    assert.deepEqual(Object.keys(first.context).sort(), [
      "recentMessages",
      "text",
    ]),
  );
  check("native model context defaults empty", () =>
    assert.deepEqual(first.context.recentMessages, []),
  );
  const textBubble = await win.webContents.executeJavaScript(
    "document.querySelector('#reaction').textContent",
  );
  check("complete AI answer reaches pet local speech bubble", () =>
    assert.match(textBubble, /十分钟/),
  );
  await submit("[html] 合成转义 " + tag, true);
  await until(
    () =>
      js(
        "document.querySelector('#stop').hidden&&document.querySelector('#history').textContent.includes('<img')",
      ),
    "HTML answer not complete",
  );
  const injected = await js("document.querySelectorAll('#history img').length");
  check("AI markup remains plain text without HTML execution", () =>
    assert.equal(injected, 0),
  );
  const contextual = (await calls()).at(-1);
  const contextReset = await js("document.querySelector('#context').checked");
  check("selected pet context is sent only for that request", () => {
    assert.ok(contextual.context.recentMessages.length > 0);
    assert.equal(contextReset, false);
  });
  await submit("[fail-once] 合成失败 " + tag);
  await until(
    () => js("!document.querySelector('#retry').hidden"),
    "Retry not offered",
  );
  await js("document.querySelector('#retry').click()");
  await until(
    () =>
      js(
        "document.querySelector('#stop').hidden&&document.querySelector('#retry').hidden",
      ),
    "Retry did not finish",
  );
  const duplicated = await js(
    `Array.from(document.querySelectorAll('#history article.user p')).filter(p=>p.textContent==='[fail-once] 合成失败 ${tag}').length`,
  );
  check("retry does not duplicate the saved user input", () =>
    assert.equal(duplicated, 1),
  );
  await submit("[slow] 合成停止 " + tag);
  await until(
    () => js("document.querySelector('#reply').textContent.includes('慢慢')"),
    "Slow stream did not start",
  );
  await js("document.querySelector('#stop').click()");
  await until(
    () => js("document.querySelector('#stop').hidden"),
    "Generation did not stop",
  );
  const partial = await js("document.querySelector('#live small').textContent");
  check("stopped partial response is labelled incomplete", () =>
    assert.match(partial, /未完成/),
  );
  const previousTone = (await chat.bridge.read()).preferences.revision;
  await js(
    "document.querySelector('#tone').value='coach';document.querySelector('#tone').dispatchEvent(new Event('change'))",
  );
  await until(
    async () => (await chat.bridge.read()).preferences.revision > previousTone,
    "Tone did not persist",
  );
  await wait(120);
  const old = (await chat.bridge.read()).preferences;
  await js("document.querySelector('#archive').click()");
  const confirmation = await js(
    "!document.querySelector('#archive-confirm').hidden",
  );
  check("archive asks for confirmation and preserves history", () =>
    assert.equal(confirmation, true),
  );
  await js("document.querySelector('#confirm-archive').click()");
  await until(
    async () =>
      (await chat.bridge.read()).preferences.generation === old.generation + 1,
    "Archive did not complete",
  );
  await wait(150);
  const history = await chat.act("history", { generation: old.generation });
  check("archived pet history remains readable", () =>
    assert.ok(history.items.length >= 7),
  );
  await js(
    `document.querySelector('#generation').value='${old.generation}';document.querySelector('#generation').dispatchEvent(new Event('change'))`,
  );
  await wait(150);
  const readOnly = await js("document.querySelector('#send').disabled");
  check("archived generation is read-only in chat window", () =>
    assert.equal(readOnly, true),
  );
  const clearedPartial = await js("document.querySelector('#live').hidden");
  check("archive history never shows an unrelated unfinished live reply", () =>
    assert.equal(clearedPartial, true),
  );
  fs.writeFileSync(
    path.join(stateDir, "chat-history.png"),
    (await window.webContents.capturePage()).toPNG(),
  );
  window.setSize(390, 720);
  await wait(120);
  const narrow = await js(
    "document.querySelector('#send').getBoundingClientRect().bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth",
  );
  check(
    "narrow native chat window keeps send visible without horizontal overflow",
    () => assert.equal(narrow, true),
  );
  fs.writeFileSync(
    path.join(stateDir, "chat-narrow.png"),
    (await window.webContents.capturePage()).toPNG(),
  );
  await js(
    `document.querySelector('#generation').value='${old.generation + 1}';document.querySelector('#generation').dispatchEvent(new Event('change'))`,
  );
  await wait(100);
  await submit("[slow] 合成关闭 " + tag);
  await until(
    () => js("document.querySelector('#reply').textContent.includes('慢慢')"),
    "Close cancellation stream missing",
  );
  const beforeClose = (await calls()).length;
  window.close();
  executeAction("open-chat");
  await until(
    () =>
      chat.window &&
      chat.window !== window &&
      !chat.window.webContents.isLoadingMainFrame(),
    "Chat reopen failed",
  );
  await wait(150);
  const afterReopen = (await calls()).length;
  check("chat reopening does not replay a model request", () =>
    assert.equal(afterReopen, beforeClose),
  );
  const cancelled = await chat.act("history", {
    generation: old.generation + 1,
  });
  check("closing generation keeps user message but never saves late AI", () => {
    assert.equal(
      cancelled.items.filter((m) => m.source === "pet-ai").length,
      0,
    );
    assert.ok(cancelled.items.some((m) => m.content.includes("合成关闭")));
    assert.equal(speech.busy, false);
  });
  await chat.act("disconnect");
  check("chat disconnect clears only its own session", () =>
    assert.equal(chat.bridge.connected, false),
  );
  chat.window.close();
  speech.stop(true);
};
