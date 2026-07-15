import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { loadYamlFile } from "./helpers/yaml.mjs";
import {
  buildComponentsDeck,
  validateReleaseConfig,
} from "../scripts/build_components_deck.mjs";

test("component deck config validation rejects missing, duplicate, and unsafe renderer targets", async () => {
  const release = await loadYamlFile("config/first-release.yaml");
  assert.throws(
    () => validateReleaseConfig({ ...release, components: release.components.slice(0, 27) }),
    /exactly 28/,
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

test("buildComponentsDeck dynamically renders and finalizes all 28 manifest exports", { timeout: 180_000 }, async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "ppt-components-deck-"));
  const output = path.join(temp, "editable-components.pptx");
  const previewDir = path.join(temp, "previews", "components");
  try {
    const manifest = await buildComponentsDeck({
      config: path.resolve("config/first-release.yaml"),
      output,
      previewDir,
      python: process.env.PYTHON || "python3",
    });
    assert.equal(manifest.slideCount, 28);
    assert.equal(manifest.artifactReimportSlideCount, 28);
    assert.equal(manifest.provenanceNotesVerified, 28);
    assert.equal(manifest.externalRelationshipCount, 0);
    assert.ok(manifest.persistedImageSlots >= 1);
    assert.ok(manifest.typefaceMatches >= 28);
    assert.equal(new Set(manifest.slides.map((slide) => slide.componentId)).size, 28);
    const files = await readdir(previewDir);
    assert.equal(files.filter((file) => file.endsWith(".png")).length, 28);
    assert.equal(files.filter((file) => file.endsWith(".layout.json")).length, 28);
    const notes = manifest.slides.map((slide) => slide.provenanceLabel).join("\n");
    assert.match(notes, /来源：《数据消费驱动业务增长/);
    assert.match(notes, /第 71 页/);
    const bytes = await readFile(output);
    assert.ok(bytes.length > 100_000);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
