import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
const require = createRequire(import.meta.url);
const { WindowsSpeech, safeSpeechText } = require("../desktop/pet/speech.cjs");
function fixture() {
  const children: any[] = [],
    events: any[] = [];
  const spawn = (exe: string, args: string[]) => {
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = {
      end: (data: string) => {
        child.input = data;
      },
    };
    child.kill = () => {
      child.killed = true;
    };
    child.args = args;
    children.push(child);
    return child;
  };
  const speech = new WindowsSpeech({
    spawn,
    onEvent: (e: any) => events.push(e),
  });
  speech.available = true;
  speech.voice = "Microsoft Huihui Desktop";
  return { speech, children, events };
}
test("local speech uses JSON stdin, never task text in a shell command or args", () => {
  const f = fixture(),
    text = '主人，$(whoami) "task" `literal`';
  f.speech.say(text);
  assert.ok(!f.children[0].args.join(" ").includes(text));
  assert.equal(JSON.parse(f.children[0].input).text, text);
  assert.equal(
    JSON.parse(f.children[0].input).voice,
    "Microsoft Huihui Desktop",
  );
  f.speech.stop();
});
test("new speech cancels the old process and late completion cannot stop the new mouth state", () => {
  const f = fixture();
  f.speech.say("第一句");
  const old = f.children[0];
  f.speech.say("第二句");
  assert.equal(old.killed, true);
  old.emit("close", 0);
  assert.equal(f.speech.busy, true);
  f.children[1].stdout.emit("data", Buffer.from('{"event":"start"}\n'));
  assert.equal(f.events.at(-1).type, "start");
  f.children[1].emit("close", 0);
  assert.equal(f.speech.busy, false);
});
test("mute and unavailable voice keep the bubble without starting any process", () => {
  const f = fixture();
  f.speech.say("静音文字", false);
  f.speech.available = false;
  f.speech.say("仅文字", true);
  assert.equal(f.children.length, 0);
  assert.equal(f.events.filter((e) => e.type === "text").length, 2);
});
test("rest can clear a bubble after the audio has already completed", () => {
  const f = fixture();
  f.speech.say("已经说完的话");
  f.children[0].emit("close", 0);
  f.speech.stop(true);
  assert.equal(f.events.at(-1).type, "clear");
});
test("speech sanitation is bounded and control characters do not reach the synthesizer", () => {
  assert.equal(safeSpeechText(" a\u0000b\n c "), "a b c");
  assert.equal(safeSpeechText("x".repeat(500)).length, 240);
  assert.throws(() => safeSpeechText({ text: "not a string" }));
});
