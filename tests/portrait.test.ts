import { test } from "node:test";
import assert from "node:assert/strict";
import { portraitFileError } from "../src/ui/portrait-file.ts";
test("portrait allows local raster photos and rejects SVG, huge or empty files", () => {
  assert.equal(portraitFileError({ type: "image/jpeg", size: 100 }), null);
  assert.ok(portraitFileError({ type: "image/svg+xml", size: 100 }));
  assert.ok(portraitFileError({ type: "image/png", size: 9 * 1024 * 1024 }));
  assert.ok(portraitFileError({ type: "image/png", size: 0 }));
});
