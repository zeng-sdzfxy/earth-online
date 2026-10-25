const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, label) {
  const start = Date.now();
  while (!(await fn())) {
    if (Date.now() - start > 9000) throw Error(label);
    await wait(40);
  }
}
module.exports = async (ctx, check) => {
  const {
    win,
    chatWindow: chat,
    replyWindow: reply,
    stateDir,
    recover,
    screen,
  } = ctx;
  const js = (code) => win.webContents.executeJavaScript(code),
    tag = process.argv.includes("--restore") ? "restart" : "first";
  const calls = async () =>
    await (await fetch("http://127.0.0.1:3140/test/chat-calls")).json();
  await until(() => !chat.window, "Previous history window did not close");
  await until(
    () => js("document.body.dataset.inlineReady==='true'"),
    "Inline input not ready",
  );
  const before = (await calls()).length;
  const prompt = "[slow] 角色下方直接合成 " + tag;
  await js(
    `document.querySelector('#inline-text').value=${JSON.stringify(prompt)};document.querySelector('#inline-form').requestSubmit()`,
  );
  await until(
    () =>
      chat.bridge.window &&
      !chat.bridge.window.webContents.isLoadingMainFrame(),
    "Inline login did not open",
  );
  check("typing below the character does not open a detached chat window", () =>
    assert.equal(chat.window, null),
  );
  await chat.bridge.window.webContents.executeJavaScript(
    "document.querySelector('input').value='Pet-preview-2026';document.querySelector('button').click()",
  );
  await until(
    () => js("document.querySelector('#inline-connect').hidden"),
    "Inline connection not ready",
  );
  const afterLogin = (await calls()).length;
  check("inline login retains draft without automatically sending it", () =>
    assert.equal(afterLogin, before),
  );
  const draft = await js("document.querySelector('#inline-text').value");
  assert.equal(draft, prompt);
  await js(
    "document.querySelector('#inline-text').focus();document.querySelector('#inline-form').requestSubmit();document.querySelector('#inline-form').requestSubmit()",
  );
  await until(
    () => reply.window?.isVisible() && reply.label.includes("未完成"),
    "Streaming projection missing",
  );
  const focused = await js("document.activeElement.id");
  check("upper projection cannot steal focus from the inline input", () => {
    assert.equal(reply.window.isFocusable(), false);
    assert.equal(focused, "inline-text");
  });
  await until(
    () =>
      js(
        "document.querySelector('#inline-stop').hidden&&document.querySelector('#inline-text').value===''",
      ),
    "Inline answer did not finish",
  );
  const afterFirst = (await calls()).length;
  check("rapid repeated inline submit creates only one model request", () =>
    assert.equal(afterFirst, before + 1),
  );
  const first = (await calls()).at(-1);
  check("direct input preserves the same minimal context contract", () =>
    assert.deepEqual(first.context.recentMessages, []),
  );
  check("inline reply completes while history window stays closed", () => {
    assert.equal(chat.window, null);
    assert.match(reply.text, /十分钟/);
    assert.match(reply.label, /AI回答/);
  });
  const original = win.getBounds(),
    display = screen.getDisplayMatching(original),
    area = display.workArea;
  recover({ x: area.x + 20, y: area.y + 100 });
  reply.paint();
  await wait(120);
  check("projection chooses right side when that side has space", () =>
    assert.equal(reply.layout.side, "right"),
  );
  fs.writeFileSync(
    path.join(stateDir, "inline-input.png"),
    (await win.webContents.capturePage()).toPNG(),
  );
  fs.writeFileSync(
    path.join(stateDir, "reply-right.png"),
    (await reply.window.webContents.capturePage()).toPNG(),
  );
  recover({ x: area.x + area.width - original.width - 12, y: area.y + 100 });
  reply.paint();
  await wait(120);
  check("projection flips to upper left without leaving the work area", () => {
    assert.equal(reply.layout.side, "left");
    assert.ok(reply.layout.x >= area.x);
    assert.ok(reply.layout.x + reply.layout.width + 1 <= area.x + area.width);
  });
  fs.writeFileSync(
    path.join(stateDir, "reply-left.png"),
    (await reply.window.webContents.capturePage()).toPNG(),
  );
  const api = await reply.window.webContents.executeJavaScript(
    "({node:typeof require,api:Object.keys(window.petReply).sort()})",
  );
  check("projection preload is read-only and exposes no commands", () =>
    assert.deepEqual(api, { node: "undefined", api: ["onReply"] }),
  );
  recover(original);
  await js(
    `document.querySelector('#inline-text').value=${JSON.stringify("[html] 下方上下文合成 " + tag)};document.querySelector('#inline-context').checked=true;document.querySelector('#inline-text').focus()`,
  );
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Return" });
  win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Return" });
  await until(
    () =>
      js(
        "document.querySelector('#inline-stop').hidden&&document.querySelector('#inline-text').value===''",
      ),
    "Contextual inline answer missing",
  );
  const contextual = (await calls()).at(-1),
    contextReset = await js(
      "document.querySelector('#inline-context').checked",
    );
  check("Enter in the character input submits one real chat request", () =>
    assert.match(contextual.text, /下方上下文合成/),
  );
  check("inline context is explicit and resets after one send", () => {
    assert.ok(contextual.context.recentMessages.length > 0);
    assert.equal(contextReset, false);
  });
  const safe = await reply.window.webContents.executeJavaScript(
    "({text:document.querySelector('#text').textContent,images:document.querySelectorAll('img').length})",
  );
  check("hologram answer is plain text even when model returns HTML", () => {
    assert.match(safe.text, /<img/);
    assert.equal(safe.images, 0);
  });
  await js(
    `document.querySelector('#inline-text').value=${JSON.stringify("[slow] 下方取消合成 " + tag)};document.querySelector('#inline-form').requestSubmit()`,
  );
  await until(
    () => chat.active && reply.text.includes("慢慢"),
    "Inline cancel stream missing",
  );
  const active = chat.active;
  ctx.executeAction("open-chat");
  await until(
    () => chat.window && !chat.window.webContents.isLoadingMainFrame(),
    "History window did not open",
  );
  chat.window.close();
  await wait(100);
  check(
    "closing history settings does not cancel a direct-input generation",
    () => assert.equal(chat.active, active),
  );
  await js("document.querySelector('#inline-stop').click()");
  await until(
    () => !chat.active && js("document.querySelector('#inline-stop').hidden"),
    "Inline stop failed",
  );
  check("inline stop cancels exactly its active generation", () =>
    assert.equal(chat.active, null),
  );
  const retained = await js("document.querySelector('#inline-text').value");
  assert.match(retained, /下方取消/);
  win.hide();
  await wait(100);
  check("hiding the character hides the independent projection", () =>
    assert.equal(reply.window.isVisible(), false),
  );
  win.show();
  await wait(100);
  check("show does not replay a stale projection", () =>
    assert.equal(reply.window.isVisible(), false),
  );
  const denied = await js(
    "window.pet.inline('archive',{}).then(()=>false,()=>true)",
  );
  check(
    "inline entry cannot invoke archive or other privileged operations",
    () => assert.equal(denied, true),
  );
  await chat.act("disconnect");
};
