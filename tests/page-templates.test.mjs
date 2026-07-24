import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { access, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);

const expectedSourceSlides = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71];
const portableTypeface = "Arial";
const forbiddenTypefaces = ["楷体", "华文行楷", "仿宋"];
const normalizedInput = path.resolve("work/normalized/normalized.pptx");
const rebuildOptions = existsSync(normalizedInput)
  ? {}
  : { skip: "normalized source deck is not archived; page templates are carried forward unchanged" };

async function readPptxXml(pptxPath, prefixes) {
  const { stdout: listing } = await execFileAsync("unzip", ["-Z1", pptxPath]);
  const entries = listing
    .split(/\r?\n/u)
    .filter((entry) => prefixes.some((prefix) => entry.startsWith(prefix)) && entry.endsWith(".xml"));
  return Promise.all(entries.map(async (entry) => {
    const { stdout } = await execFileAsync("unzip", ["-p", pptxPath, entry], {
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  }));
}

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
  assert.equal(report.portableTypeface, portableTypeface);
  assert.ok(report.portableTypefaceCount > 0);
  assert.equal(report.autoFitShapeCount, 0);
  assert.deepEqual(report.forbiddenTypefaceCounts, {
    "楷体": 0,
    "华文行楷": 0,
    "仿宋": 0,
  });
  assert.deepEqual(report.nonPortableTypefaceCounts, {});
});

test("published page templates explicitly use the portable typeface", async () => {
  const xmlParts = await readPptxXml(
    "library/page-templates.pptx",
    ["ppt/slides/", "ppt/charts/"],
  );
  const xml = xmlParts.join("\n");
  const declaredTypefaces = [...xml.matchAll(/typeface="([^"]+)"/gu)]
    .map((match) => match[1]);
  assert.ok(declaredTypefaces.length > 0);
  assert.deepEqual([...new Set(declaredTypefaces)], [portableTypeface]);
  for (const typeface of forbiddenTypefaces) {
    assert.doesNotMatch(xml, new RegExp(`typeface="${typeface}"`, "u"));
  }
  assert.match(xml, new RegExp(`typeface="${portableTypeface}"`, "u"));
  assert.doesNotMatch(xml, /<a:spAutoFit\b/u);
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

  const bottomLabel = frameMap.outputSlides[5].editTargets.find(
    (target) => target.targetId === "sh/jyhcbqd4",
  );
  assert.equal(bottomLabel.action, "rewrite-text-frame");
  assert.equal(bottomLabel.payload.text, "纵向：联动");
  assert.ok(bottomLabel.payload.frame.top + bottomLabel.payload.frame.height <= 716);

  const evolutionPlan = frameMap.outputSlides[3];
  const obsoleteAnnotations = new Set([
    "sh/5gfqxkn2",
    "sh/a947i54f",
    "sh/wb6pkfml",
    "sh/vad8ra50",
  ]);
  assert.deepEqual(
    evolutionPlan.editTargets
      .filter((target) => obsoleteAnnotations.has(target.targetId))
      .map((target) => [target.targetId, target.action]),
    [...obsoleteAnnotations].map((targetId) => [targetId, "delete"]),
  );

  const targetPlan = frameMap.outputSlides[7];
  const leftTarget = targetPlan.editTargets.find(
    (target) => target.targetId === "sh/gr2to7u1",
  );
  assert.equal(leftTarget.action, "rewrite-text-frame");
  assert.deepEqual(leftTarget.payload, {
    text: "+120人",
    frame: {
      left: -1.965354330708664,
      top: 514.8094488188976,
      width: 243.28818897637797,
      height: 79.86141732283465,
    },
  });
  assert.equal(
    targetPlan.editTargets.find((target) => target.targetId === "ch/p8fepk3e").payload.title,
    "分行人才储备",
  );
  assert.equal(
    targetPlan.editTargets.find((target) => target.targetId === "ch/o76dwf2t").payload.title,
    "总行人才储备",
  );
});

test("published target charts have explicit non-default titles", async () => {
  const chartXml = (await readPptxXml(
    "library/page-templates.pptx",
    ["ppt/charts/", "ppt/slides/charts/"],
  )).join("\n");
  assert.doesNotMatch(chartXml, /Chart Title/u);
  assert.match(chartXml, /分行人才储备/u);
  assert.match(chartXml, /总行人才储备/u);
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
  assert.equal(audit.portableTypeface, portableTypeface);
  assert.ok(audit.portableTypefaceCount > 0);
  assert.equal(audit.autoFitShapeCount, 0);
  assert.deepEqual(audit.forbiddenTypefaceCounts, {
    "楷体": 0,
    "华文行楷": 0,
    "仿宋": 0,
  });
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

test("a complete portable build leaves no output inspect sidecar", rebuildOptions, async () => {
  const scratch = await mkdtemp(path.join(os.tmpdir(), "page-template-build-"));
  const output = path.join(scratch, "library", "page-templates.pptx");
  const workspace = path.join(scratch, "workspace");
  const workspaceRequire = createRequire(
    path.resolve("work/page-templates/package.json"),
  );
  const artifactModule = pathToFileURL(
    workspaceRequire.resolve("@oai/artifact-tool"),
  ).href;
  try {
    await execFileAsync(
      process.execPath,
      [
        "scripts/build_page_templates.mjs",
        "--input", "work/normalized/normalized.pptx",
        "--config", "config/first-release.yaml",
        "--rules", "config/genericize-rules.yaml",
        "--frame-map", "work/page-templates/template-frame-map.json",
        "--output", output,
        "--workspace", workspace,
        "--artifact-tool-module", artifactModule,
      ],
      { maxBuffer: 4 * 1024 * 1024 },
    );
    await access(output);
    await assert.rejects(access(`${output}.inspect.ndjson`), { code: "ENOENT" });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
