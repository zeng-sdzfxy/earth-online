import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  movePet,
  sizeForScale,
  parseScale,
} = require("../desktop/pet/size.cjs");
const { placePet, allowedAction } = require("../desktop/pet/policy.cjs");
const { parsePreferences } = require("../desktop/pet/controls.cjs");
test("repeated moves never reuse rounded native dimensions", () => {
  let bounds = { x: 0, y: 0, width: 261, height: 441 };
  const win = {
    setPosition(x: number, y: number) {
      bounds = { x, y, width: bounds.width + 1, height: bounds.height + 1 };
    },
    setBounds(value: typeof bounds) {
      bounds = { ...value, width: value.width + 1, height: value.height + 1 };
    },
  };
  for (let i = 0; i < 200; i++) movePet(win, { x: i, y: i }, sizeForScale(100));
  assert.equal(bounds.width, 261);
  assert.equal(bounds.height, 441);
  assert.equal(bounds.x, 199);
});
test("size presets are bounded and position recovery retains chosen size", () => {
  for (const scale of [75, 100, 125, 150]) {
    const size = sizeForScale(scale);
    assert.equal(size.width, Math.round((260 * scale) / 100));
    assert.equal(size.height, Math.round((440 * scale) / 100));
    const result = placePet(
      { x: 2000, y: 2000 },
      [{ id: 1, workArea: { x: 0, y: 0, width: 1200, height: 900 } }],
      1,
      size,
    );
    assert.equal(result.width, size.width);
    assert.equal(result.height, size.height);
    assert.ok(result.x + result.width < 1200);
    assert.ok(result.y + result.height < 900);
    assert.equal(allowedAction(`size-${scale}`), true);
  }
  for (const value of [0, -1, 200, 1e9, "125", null, NaN])
    assert.equal(parseScale(value), 100);
  assert.equal(allowedAction("size-9000"), false);
});
test("size preference is compatible with old files and cannot expand without limits", () => {
  assert.deepEqual(parsePreferences('{"version":1,"motionEnabled":true}'), {
    motionEnabled: true,
  });
  assert.equal(
    parsePreferences('{"version":1,"motionEnabled":true,"sizePercent":125}')
      .sizePercent,
    125,
  );
  assert.equal(
    parsePreferences('{"version":1,"motionEnabled":true,"sizePercent":9000}')
      .sizePercent,
    100,
  );
});
