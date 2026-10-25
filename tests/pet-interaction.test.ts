import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
// @ts-expect-error Browser module is deliberately plain JavaScript.
import { PetInteraction } from "../desktop/pet/interaction.js";
const require = createRequire(import.meta.url);
const {
  DragSession,
  parsePreferences,
  actionURL,
} = require("../desktop/pet/controls.cjs");

test("idle blinks and returns without running a queued reaction", () => {
  const pet = new PetInteraction(0);
  assert.equal(pet.view().state, "idle");
  pet.tick(5000);
  assert.equal(pet.view().state, "blink");
  pet.tick(5200);
  assert.equal(pet.view().state, "idle");
});
test("new reactions interrupt previous deadlines", () => {
  const pet = new PetInteraction(0);
  pet.command("greet", 10);
  pet.command("rest", 30);
  pet.tick(99999);
  assert.equal(pet.view().state, "rest");
  pet.command("tap", 100000);
  assert.equal(pet.view().state, "greet");
  pet.command("tap", 100100);
  pet.tick(101810);
  assert.equal(pet.view().state, "happy");
  pet.tick(102000);
  assert.equal(pet.view().state, "idle");
});
test("drag interrupts gestures without becoming a tap and preserves resting mode", () => {
  const pet = new PetInteraction(0);
  pet.command("greet", 0);
  pet.command("drag-start", 5);
  assert.equal(pet.view().state, "dragging");
  pet.command("drag-end", 10);
  assert.equal(pet.view().state, "idle");
  pet.command("rest", 20);
  pet.command("drag-start", 30);
  pet.command("drag-end", 40);
  assert.equal(pet.view().state, "rest");
});
test("pause and reduced motion suppress automatic blinks, while explicit interaction remains", () => {
  for (const setting of ["paused", "reduced"]) {
    const pet = new PetInteraction(0);
    pet.configure(
      {
        motionEnabled: setting !== "paused",
        reducedMotion: setting === "reduced",
      },
      1,
    );
    pet.tick(99999);
    assert.equal(pet.view().state, "idle");
    assert.equal(pet.view().animate, false);
    pet.command("tap", 100000);
    assert.equal(pet.view().state, "happy");
  }
});
test("hiding cancels transient gestures and prevents catch-up blinks", () => {
  const pet = new PetInteraction(0);
  pet.command("greet", 1);
  pet.configure({ visible: false }, 2);
  pet.tick(10000);
  assert.equal(pet.view().state, "idle");
  pet.configure({ visible: true }, 10000);
  pet.tick(10001);
  assert.equal(pet.view().state, "idle");
  assert.equal(pet.view().animate, true);
});
test("escape and unsupported commands never leave stale states", () => {
  const pet = new PetInteraction(0);
  pet.command("rest", 0);
  pet.command("cancel", 2);
  assert.equal(pet.view().state, "idle");
  assert.throws(() => pet.command("execute-command", 3));
});
test("drag uses native cursor offsets and has a click threshold", () => {
  const drag = new DragSession();
  drag.begin({ x: 100, y: -20 }, { x: 50, y: 50 }, 0);
  assert.equal(drag.update({ x: 53, y: 52 }, 1), null);
  assert.deepEqual(drag.update({ x: 65, y: 40 }, 2), { x: 115, y: -30 });
  assert.equal(drag.end(), true);
  assert.equal(drag.update({ x: 70, y: 70 }, 3), null);
});
test("cancelled, expired and duplicate drag events cannot move a window", () => {
  const drag = new DragSession();
  assert.equal(drag.end(), false);
  drag.begin({ x: 0, y: 0 }, { x: 0, y: 0 }, 0);
  assert.equal(drag.update({ x: 100, y: 100 }, 30001), null);
  assert.equal(drag.end(), false);
  assert.throws(() => drag.begin({ x: NaN, y: 0 }, { x: 0, y: 0 }, 0));
});
test("animation preference decoder is strict and excludes business data", () => {
  assert.deepEqual(
    parsePreferences('{"version":1,"motionEnabled":false,"token":"ignored"}'),
    { motionEnabled: false },
  );
  for (const text of [
    "{",
    "null",
    '{"version":2,"motionEnabled":true}',
    '{"version":1,"motionEnabled":"false"}',
  ])
    assert.equal(parsePreferences(text), null);
});
test("menu targets are fixed localhost routes without credentials or arbitrary navigation", () => {
  for (const [name, route] of Object.entries({
    "open-system": "dashboard",
    "open-growth": "growth",
    "open-tasks": "tasks",
    "open-achievements": "achievements",
    "open-shop": "rewards",
    "open-settings": "settings",
  })) {
    assert.equal(actionURL(name), `http://127.0.0.1:3000/#${route}`);
  }
  for (const name of [
    "https://evil.test",
    "open-system?token=secret",
    "javascript:alert(1)",
    "exec",
  ])
    assert.equal(actionURL(name), null);
});
