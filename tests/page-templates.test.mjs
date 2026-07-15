import assert from "node:assert/strict";
import { access, readFile, stat } from "node:fs/promises";
import test from "node:test";

const expectedSourceSlides = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71];

test("page template deck contains the ten approved source pages", async () => {
  const report = JSON.parse(
    await readFile("library/page-templates.manifest.json", "utf8"),
  );

  assert.deepEqual(report.sourceSlides, expectedSourceSlides);
  assert.equal(report.slideCount, 10);
  assert.deepEqual(report.remainingBrandMatches, []);
  assert.equal(report.emptyPlaceholderCount, 0);
  assert.equal(report.topRightSourceLogoCount, 0);
  assert.deepEqual(report.visualReferenceSlides, [4, 9]);
});

test("validated frame map uses approved native slide duplication contract", async () => {
  const frameMap = JSON.parse(
    await readFile("work/page-templates/template-frame-map.json", "utf8"),
  );

  assert.equal(frameMap.outputSlides.length, 10);
  assert.deepEqual(
    frameMap.outputSlides.map(({ sourceSlide }) => sourceSlide),
    expectedSourceSlides,
  );

  for (const [index, entry] of frameMap.outputSlides.entries()) {
    assert.equal(entry.outputSlide, index + 1);
    assert.equal(entry.reuseMode, "duplicate-slide");
    assert.ok(entry.narrativeRole.trim());
    assert.ok(entry.editTargets.length > 0);
    assert.ok(
      entry.editTargets.every(
        (target) =>
          target.action &&
          target.reason &&
          (target.sourceElementId || target.sourceElementIds || target.shapeId || target.shapeIds),
      ),
    );
  }
});

test("builder exports one native deck, ten previews, and ten layout files", async () => {
  const deck = "library/page-templates.pptx";
  await access(deck);
  assert.ok((await stat(deck)).size > 0);

  const manifest = JSON.parse(
    await readFile("library/page-templates.manifest.json", "utf8"),
  );
  assert.equal(manifest.slides.length, 10);
  for (let index = 1; index <= 10; index += 1) {
    const stem = String(index).padStart(2, "0");
    await access(`library/previews/templates/slide-${stem}.png`);
    assert.match(manifest.slides[index - 1].layoutPath, /\.layout\.json$/);
    await access(manifest.slides[index - 1].layoutPath);
  }
});
