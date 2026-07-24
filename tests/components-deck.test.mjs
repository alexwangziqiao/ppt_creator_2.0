import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { loadYamlFile } from "./helpers/yaml.mjs";
import {
  buildComponentsDeck,
  validateReleaseConfig,
} from "../scripts/build_components_deck.mjs";

const execFile = promisify(execFileCallback);

async function zipEntries(pptxPath) {
  const { stdout } = await execFile("unzip", ["-Z1", pptxPath]);
  return stdout.trim().split(/\r?\n/u).filter(Boolean);
}

async function readZipText(pptxPath, entry) {
  const { stdout } = await execFile("unzip", ["-p", pptxPath, entry], {
    encoding: "utf8",
    maxBuffer: 30 * 1024 * 1024,
  });
  return stdout;
}

async function swapNotesEntries(pptxPath) {
  const script = `
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import sys
p = Path(sys.argv[1])
t = p.with_suffix('.swapped.pptx')
with ZipFile(p) as source, ZipFile(t, 'w', compression=ZIP_DEFLATED) as target:
    one = source.read('ppt/notesSlides/notesSlide1.xml')
    two = source.read('ppt/notesSlides/notesSlide2.xml')
    for info in source.infolist():
        payload = source.read(info.filename)
        if info.filename == 'ppt/notesSlides/notesSlide1.xml': payload = two
        elif info.filename == 'ppt/notesSlides/notesSlide2.xml': payload = one
        target.writestr(info.filename, payload)
t.replace(p)
`;
  await execFile(process.env.PYTHON || "python3", ["-c", script, pptxPath]);
}

test("component deck config validation rejects missing, duplicate, and unsafe renderer targets", async () => {
  const release = await loadYamlFile("config/first-release.yaml");
  assert.throws(
    () => validateReleaseConfig({ ...release, components: [] }),
    /at least one component/,
  );
  assert.doesNotThrow(
    () => validateReleaseConfig({ ...release, components: release.components.slice(0, 27) }),
  );
  assert.throws(
    () => validateReleaseConfig({ ...release, components: [...release.components.slice(0, 27), release.components[0]] }),
    /duplicate component_id/,
  );
  assert.throws(
    () => validateReleaseConfig({
      ...release,
      components: release.components.map((record, index) => index === 0
        ? { ...record, target_module: "../outside.mjs" }
        : record),
    }),
    /target_module/,
  );
});

test("component deck production path is a direct artifact-tool export with no OOXML finalizer", async () => {
  const source = await readFile("scripts/build_components_deck.mjs", "utf8");
  assert.doesNotMatch(source, /finalize_data_component_pptx|finalizePptx|\.artifact\.pptx/u);
  assert.match(source, /PresentationFile\.exportPptx/u);
});

test("buildComponentsDeck dynamically renders and directly exports every manifest entry", { timeout: 180_000 }, async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "ppt-components-deck-"));
  const output = path.join(temp, "editable-components.pptx");
  const previewDir = path.join(temp, "previews", "components");
  const release = await loadYamlFile("config/first-release.yaml");
  const componentCount = release.components.length;
  try {
    const manifest = await buildComponentsDeck({
      config: path.resolve("config/first-release.yaml"),
      output,
      previewDir,
    });
    assert.equal(manifest.slideCount, componentCount);
    assert.equal(manifest.artifactReimportSlideCount, componentCount);
    assert.equal(manifest.provenanceNotesVerified, componentCount);
    assert.equal(manifest.externalRelationshipCount, 0);
    assert.ok(manifest.persistedImageSlots >= 1);
    assert.equal(manifest.pureArtifactToolExport, true);
    assert.match(manifest.compatibilityLimitations.join("\n"), /artifact-tool 2\.8\.22.*cNvPr descr/u);
    assert.ok(manifest.typefaceMatches >= componentCount);
    assert.equal(new Set(manifest.slides.map((slide) => slide.componentId)).size, componentCount);
    const files = await readdir(previewDir);
    assert.equal(files.filter((file) => file.endsWith(".png")).length, componentCount);
    assert.equal(files.filter((file) => file.endsWith(".layout.json")).length, componentCount);
    const notes = manifest.slides.map((slide) => slide.provenanceLabel).join("\n");
    assert.match(notes, /来源：《数据消费驱动业务增长/);
    assert.match(notes, /第 71 页/);
    const bytes = await readFile(output);
    assert.ok(bytes.length > 100_000);

    for (const [index, record] of release.components.entries()) {
      const slideXml = await readZipText(output, `ppt/slides/slide${index + 1}.xml`);
      assert.match(slideXml, new RegExp(`catalog-label:${record.component_id}`, "u"));
      assert.ok(slideXml.includes(`${record.name_zh}｜${record.component_id}`));
    }
    const entries = await zipEntries(output);
    const svgEntry = entries.find((entry) => /^ppt\/media\/.*\.svg$/u.test(entry));
    assert.ok(svgEntry);
    const personIndex = release.components.findIndex((record) => record.component_id === "data-person-score-card-001");
    assert.ok(personIndex >= 0);
    const personSlide = await readZipText(output, `ppt/slides/slide${personIndex + 1}.xml`);
    const personSvg = await readZipText(output, svgEntry);
    assert.match(personSlide, /<p:pic>/u);
    assert.match(personSlide, /component:data-person-score-card-001:image-slot/u);
    assert.match(personSlide, /component:data-person-score-card-001:image-slot:label/u);
    assert.match(personSlide, /图片槽/u);
    assert.match(personSvg, /<title\b[^>]*>可替换人物图片槽<\/title>/u);
    assert.match(personSvg, /<desc\b[^>]*>中性占位图，无真实人物<\/desc>/u);

    const module = await import("../scripts/build_components_deck.mjs");
    const swapped = path.join(temp, "swapped-notes.pptx");
    await execFile("cp", [output, swapped]);
    await swapNotesEntries(swapped);
    assert.equal(typeof module.auditComponentPackage, "function");
    await assert.rejects(
      () => module.auditComponentPackage(swapped, release.components),
      /slide 1.*notes|notes.*slide 1/iu,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
