import assert from "node:assert/strict";
import test from "node:test";
import {
  drawPreviewTalent,
  getTalentAbility,
  previewTalentProbabilities,
  TALENT_CATALOG,
  TALENT_FAMILIES,
} from "../src/awakening-preview/catalog.ts";

test("the preview has 48 stable ability records and 12 distinct trial modes", () => {
  assert.equal(TALENT_FAMILIES.length, 12);
  assert.equal(TALENT_CATALOG.length, 48);
  assert.equal(new Set(TALENT_CATALOG.map(({ id }) => id)).size, 48);
  assert.equal(new Set(TALENT_CATALOG.map(({ name }) => name)).size, 48);
  assert.equal(new Set(TALENT_CATALOG.map(({ trial }) => trial.mode)).size, 12);
  for (const family of TALENT_FAMILIES) {
    assert.equal(family.abilities.length, 4);
    for (const ability of family.abilities) {
      assert.equal(getTalentAbility(ability.id), ability);
      assert.equal(ability.familyId, family.id);
      assert.ok(ability.description && ability.limit && ability.trial.result);
    }
  }
  assert.equal(getTalentAbility("made-up"), undefined);
});

test("valid initial assessment scores only influence the separate 10% branch", () => {
  const base = [50, 25, 14, 7, 3, 1];
  assert.deepEqual(previewTalentProbabilities([100], false), base);
  assert.deepEqual(previewTalentProbabilities([NaN, -1, 101], true), base);
  assert.deepEqual(
    previewTalentProbabilities([100, 90], true),
    [0, 25, 28, 25, 15, 7],
  );
  const weighted = previewTalentProbabilities([72, 90], true);
  const combined = base.map((chance, i) => chance * 0.9 + weighted[i] * 0.1);
  assert.ok(Math.abs(combined[0] - 45.5) < 1e-9);
  assert.ok(Math.abs(combined[5] - 1.54) < 1e-9);
  assert.ok(
    Math.abs(combined.reduce((sum, chance) => sum + chance, 0) - 100) < 1e-9,
  );
});

test("draw boundaries are stable and ability selection is independent of grade", () => {
  const scores = [100];
  const draw = (grade: number, ability: number, branch = 0.8999) =>
    drawPreviewTalent({ scores, grade, ability, branch });
  assert.equal(draw(0.4999, 0).grade, "NONE");
  assert.equal(draw(0.5, 0).grade, "D");
  assert.equal(draw(0.75, 0).grade, "C");
  assert.equal(draw(0.89, 0).grade, "B");
  assert.equal(draw(0.96, 0).grade, "A");
  assert.equal(draw(0.99, 0).grade, "S");
  assert.equal(draw(0, 0, 0.9).grade, "D");
  assert.equal(draw(0.9299, 0, 0.9).grade, "A");
  assert.equal(draw(0.93, 0, 0.9).grade, "S");
  assert.equal(draw(0.99, 0.9999).ability, TALENT_CATALOG[47]);
  assert.equal(draw(0, 0.9791).ability, TALENT_CATALOG[46]);
  assert.equal(draw(0.99, 0.9791).ability, TALENT_CATALOG[46]);
  assert.equal(draw(0, 0, 0.9).usedAssessment, true);
  assert.equal(draw(0, 0).usedAssessment, false);
  assert.equal(
    drawPreviewTalent({ scores: [], grade: 0, ability: 0, branch: 0.99 })
      .usedAssessment,
    false,
  );
  assert.throws(() => draw(1, 0), RangeError);
});
