import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { placeReply } = require("../desktop/pet/reply-layout.cjs");
const display = {
  id: 1,
  scaleFactor: 1.5,
  workArea: { x: 0, y: 0, width: 1600, height: 1000 },
};
test("reply prefers upper right and flips left at the work area edge", () => {
  const anchor = { x: 300, y: 200, width: 260, height: 440 };
  const right = placeReply(anchor, [display], 100, 80);
  assert.equal(right.side, "right");
  assert.ok(right.x >= anchor.x + anchor.width);
  assert.ok(right.y >= anchor.y && right.y < anchor.y + 50);
  const left = placeReply({ ...anchor, x: 1300 }, [display], 100, 80);
  assert.equal(left.side, "left");
  assert.ok(left.x + left.width <= 1300);
});
test("reply uses DIP on negative monitors and clamps tiny work areas at every size", () => {
  const negative = {
    id: 2,
    scaleFactor: 2,
    workArea: { x: -1280, y: -100, width: 1280, height: 900 },
  };
  const placed = placeReply(
    { x: -800, y: 50, width: 260, height: 440 },
    [display, negative],
    125,
    240,
  );
  assert.ok(placed.x < 0);
  assert.equal(placed.width, 375);
  const tiny = {
    id: 3,
    scaleFactor: 1.25,
    workArea: { x: 20, y: 40, width: 180, height: 190 },
  };
  for (const percent of [75, 100, 125, 150]) {
    const b = placeReply(
      { x: 25, y: 50, width: 160, height: 150 },
      [tiny],
      percent,
      12000,
    );
    assert.ok(b.x >= 20 && b.y >= 40);
    assert.ok(b.x + b.width <= 200);
    assert.ok(b.y + b.height <= 230);
  }
});
test("reply size always comes from canonical preferences, never prior native rounding", () => {
  const anchor = { x: 300, y: 200, width: 260, height: 440 };
  const baseline = placeReply(anchor, [display], 100, 160);
  for (let i = 0; i < 200; i++) {
    const next = placeReply(
      { ...anchor, x: 300 + (i % 30), width: 261 },
      [display],
      100,
      160,
    );
    assert.equal(next.width, baseline.width);
    assert.equal(next.height, baseline.height);
  }
  assert.throws(() => placeReply(anchor, [], 100, 20));
});
