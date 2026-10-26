import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { stepScale } = require("../desktop/pet/size.cjs");
const { allowedAction } = require("../desktop/pet/policy.cjs");
const { actionURL, parsePreferences } = require("../desktop/pet/controls.cjs");
test("native wheel uses bounded canonical size actions and remembers topmost without allowing arbitrary IPC", () => {
  assert.equal(stepScale(100, 1), 125);
  assert.equal(stepScale(150, 1), 150);
  assert.equal(stepScale(75, -1), 75);
  for (const a of ["size-up", "size-down", "toggle-topmost", "open-companion"])
    assert.equal(allowedAction(a), true);
  assert.equal(allowedAction("open-url"), false);
  assert.equal(
    actionURL("open-companion"),
    "http://127.0.0.1:3000/?companion=tasks#tasks",
  );
  assert.equal(
    parsePreferences('{"version":1,"motionEnabled":true,"alwaysOnTop":false}')
      .alwaysOnTop,
    false,
  );
});
