import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  placePet,
  parsePosition,
  serviceState,
  allowedAction,
} = require("../desktop/pet/policy.cjs");
const primary = {
  id: 1,
  scaleFactor: 1.25,
  workArea: { x: 0, y: 0, width: 1536, height: 824 },
};
const left = {
  id: 2,
  scaleFactor: 2,
  workArea: { x: -1280, y: -100, width: 1280, height: 720 },
};

test("pet defaults inside primary work area, excluding taskbar", () => {
  assert.deepEqual(placePet(null, [primary], 1), {
    x: 1280,
    y: 520,
    width: 240,
    height: 288,
  });
});
test("pet restores negative coordinates on a secondary display in DIP", () => {
  assert.deepEqual(placePet({ x: -900, y: 30 }, [primary, left], 1), {
    x: -900,
    y: 30,
    width: 240,
    height: 288,
  });
});
test("pet recovers removed displays and gaps to the closest visible work area", () => {
  assert.deepEqual(placePet({ x: -900, y: 30 }, [primary], 1), {
    x: 2,
    y: 30,
    width: 240,
    height: 288,
  });
  const gap = {
    id: 3,
    scaleFactor: 1,
    workArea: { x: 2200, y: 0, width: 800, height: 600 },
  };
  const bounds = placePet({ x: 1850, y: 50 }, [primary, gap], 1);
  assert.equal(bounds.x, 2202);
});
test("pet clamps after DPI/work area changes without double scaling", () => {
  for (const scaleFactor of [1, 1.25, 1.5, 2]) {
    const display = {
      ...primary,
      scaleFactor,
      workArea: { x: 0, y: 0, width: 1024, height: 700 },
    };
    assert.deepEqual(placePet({ x: 1400, y: 800 }, [display], 1), {
      x: 782,
      y: 410,
      width: 240,
      height: 288,
    });
  }
});
test("pet handles tiny screens and invalid saved coordinates", () => {
  const tiny = { id: 7, workArea: { x: 20, y: 40, width: 180, height: 220 } };
  assert.deepEqual(placePet({ x: NaN, y: Infinity }, [tiny], 7), {
    x: 20,
    y: 40,
    width: 180,
    height: 220,
  });
  assert.throws(() => placePet(null, [], 1));
});
test("pet leaves room for native fractional-DPI rounding at all work area edges", () => {
  for (const point of [
    { x: -500000, y: 500000 },
    { x: 500000, y: -500000 },
  ]) {
    const bounds = placePet(point, [primary], 1);
    assert.ok(bounds.x >= primary.workArea.x + 1);
    assert.ok(bounds.y >= primary.workArea.y + 1);
    assert.ok(bounds.x + bounds.width + 1 <= primary.workArea.width);
    assert.ok(bounds.y + bounds.height + 1 <= primary.workArea.height);
  }
});
test("position file is versioned, bounded and never interprets extra data", () => {
  assert.deepEqual(
    parsePosition('{"version":1,"x":-20,"y":33,"token":"ignored"}'),
    { x: -20, y: 33 },
  );
  for (const value of [
    "{}",
    "{",
    '{"version":2,"x":1,"y":2}',
    '{"version":1,"x":1e30,"y":2}',
    "null",
  ])
    assert.equal(parsePosition(value), null);
});
test("service status distinguishes online, AI unavailable and offline", () => {
  assert.equal(serviceState({ status: "ok", systemReady: true }), "online");
  assert.equal(
    serviceState({ status: "ok", systemReady: false }),
    "model-unavailable",
  );
  assert.equal(serviceState({ status: "failed" }), "offline");
  assert.equal(serviceState(null), "offline");
});
test("renderer can request only fixed pet controls, never arbitrary URL or commands", () => {
  for (const name of ["hide", "quit", "open-system"])
    assert.equal(allowedAction(name), true);
  for (const name of [
    "exec",
    "http://evil.test",
    "open-system#tasks",
    {},
    null,
  ])
    assert.equal(allowedAction(name), false);
});
