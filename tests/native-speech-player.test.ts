import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
test("native browser player ACK follows actual audio start, stops replacements, and releases blob URLs", async () => {
  const players: any[] = [],
    acks: any[] = [],
    revoked: string[] = [];
  class AudioStub {
    src: string;
    volume = 1;
    paused = false;
    onplay?: () => void;
    onended?: () => void;
    onerror?: () => void;
    constructor(src: string) {
      this.src = src;
      players.push(this);
    }
    play() {
      this.onplay?.();
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }
  const context = vm.createContext({
    Audio: AudioStub,
    Uint8Array,
    Blob,
    atob,
    URL: {
      createObjectURL: () => `blob:${players.length}`,
      revokeObjectURL: (s: string) => revoked.push(s),
    },
    document: { addEventListener() {} },
    window: { addEventListener() {} },
  });
  vm.runInContext(
    readFileSync("desktop/pet/online-audio.js", "utf8").replaceAll(
      "export ",
      "",
    ),
    context,
  );
  context.ack = (v: any) => {
    acks.push(v);
  };
  context.payload = {
    type: "audio",
    id: 1,
    mime: "audio/wav",
    data: Buffer.from("audio").toString("base64"),
    volume: 0.3,
  };
  vm.runInContext("receiveOnlineAudio(payload,ack)", context);
  assert.equal(acks[0].event, "start");
  assert.equal(players[0].volume, 0.3);
  context.payload = { ...context.payload, id: 2 };
  vm.runInContext("receiveOnlineAudio(payload,ack)", context);
  assert.equal(players[0].paused, true);
  const count = acks.length;
  players[0].onended();
  assert.equal(acks.length, count);
  players[1].onended();
  assert.equal(acks.at(-1).event, "end");
  assert.equal(revoked.length, 2);
});
