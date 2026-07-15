import assert from "node:assert/strict";
import { access, readFile, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);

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
  assert.deepEqual(report.visualReferenceSlides, []);
  assert.equal(report.provenanceNotesVerified, 10);
  assert.equal(report.artifactReimportSlideCount, 10);
  assert.deepEqual(report.remainingSensitiveTextMatches, []);
  assert.equal(report.replacedRasterObjects.length, 11);
  assert.deepEqual(report.declaredEditTargets, report.appliedEditTargets);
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
    assert.ok(entry.editTargets.every((target) => target.action && target.reason));
    assert.ok(entry.editTargets.every((target) => target.targetId && target.targetKind));
    assert.ok(entry.editTargets.every((target) => !target.targetId.startsWith("sl/")));
    assert.ok(entry.editTargets.every((target) => target.sourceSlide === entry.sourceSlide));
  }
  assert.equal(frameMap.globalEditTargets.length, 1);
  assert.equal(frameMap.globalEditTargets[0].targetKind, "master-image");
});

test("builder has no broad numeric scaling or whole-slide edit bypass", async () => {
  const source = await readFile("scripts/build_page_templates.mjs", "utf8");
  assert.doesNotMatch(source, /exampleNumber/);
  assert.doesNotMatch(source, /genericizeText/);
  assert.doesNotMatch(source, /replace\(\/\\d\[\\d,/);
  assert.doesNotMatch(source, /presentation\.resolve\(["']sl\//);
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
    await access(path.join("work/page-templates", manifest.slides[index - 1].layoutPath));
  }
});

test("independent verifier audits the exported pptx package and artifact import", async () => {
  const { stdout } = await execFileAsync("python3", [
    "scripts/verify_page_templates.py",
    "library/page-templates.pptx",
    "--frame-map",
    "work/page-templates/template-frame-map.json",
    "--manifest",
    "library/page-templates.manifest.json",
  ]);
  const audit = JSON.parse(stdout);
  assert.equal(audit.slideCount, 10);
  assert.equal(audit.provenanceNotesVerified, 10);
  assert.equal(audit.emptyPlaceholderCount, 0);
  assert.deepEqual(audit.remainingSensitiveTextMatches, []);
  assert.equal(audit.replacedRasterObjectsVerified, 11);
  assert.equal(audit.frameMapTargetsApplied, true);
});

test("artifact-tool independently reimports the exported ten-slide deck", async () => {
  const workspaceRequire = createRequire(
    path.resolve("work/page-templates/package.json"),
  );
  const artifactModule = pathToFileURL(
    workspaceRequire.resolve("@oai/artifact-tool"),
  ).href;
  const { stdout } = await execFileAsync(
    process.execPath,
    [
      "../../scripts/artifact_import_smoke.mjs",
      "../../library/page-templates.pptx",
      "--expected-slides",
      "10",
    ],
    {
      cwd: "work/page-templates",
      env: { ...process.env, ARTIFACT_TOOL_MODULE: artifactModule },
    },
  );
  assert.deepEqual(JSON.parse(stdout), { slideCount: 10 });
});
