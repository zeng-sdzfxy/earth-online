import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser animation code is plain JavaScript.
import { buildRig, deformRig } from "../desktop/pet/motion-model.js";
test("mesh gives hair, wings and tail distinct motion while feet stay planted", () => {
  const rig = buildRig(),
    a = deformRig(rig, 0, "idle", true),
    b = deformRig(rig, 1.2, "idle", true);
  assert.notDeepEqual(a, b);
  let moving = 0;
  for (let i = 0; i < a.length; i++)
    if (Math.abs(a[i] - b[i]) > 0.005) moving++;
  assert.ok(moving > 50);
  for (let i = 0; i < rig.base.length; i += 2)
    if (rig.base[i + 1] > 0.95 && rig.base[i] > 0.43 && rig.base[i] < 0.68)
      assert.ok(Math.abs(a[i] - b[i]) < 0.001);
});
test("paused motion is stable and actions stay within padded canvas bounds", () => {
  const rig = buildRig();
  assert.deepEqual(
    deformRig(rig, 1, "idle", false),
    deformRig(rig, 100, "idle", false),
  );
  for (const state of [
    "idle",
    "nod",
    "tilt",
    "stretch",
    "greet",
    "happy",
    "rest",
  ])
    for (const t of [0, 0.4, 1.3, 5]) {
      for (const n of deformRig(rig, t, state, true))
        assert.ok(Number.isFinite(n) && n > -0.1 && n < 1.1);
    }
});
