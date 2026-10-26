import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
test("nonzero speech edges begin/end at silence while the middle waveform stays unchanged", () => {
  const context = vm.createContext({
    document: { addEventListener() {} },
    window: { addEventListener() {} },
    Float32Array,
  });
  vm.runInContext(
    readFileSync("desktop/pet/online-audio.js", "utf8").replaceAll(
      "export ",
      "",
    ),
    context,
  );
  context.samples = new Float32Array(2400).fill(0.8);
  vm.runInContext("softenEdges(samples,true,true)", context);
  assert.equal(context.samples[0], 0);
  assert.equal(context.samples[2399], 0);
  assert.ok(Math.abs(context.samples[1200] - 0.8) < 1e-6);
  assert.ok(Math.abs(context.samples[1] - context.samples[0]) < 0.01);
  assert.ok(Math.abs(context.samples[2399] - context.samples[2398]) < 0.01);
});
