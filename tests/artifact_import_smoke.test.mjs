import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import test from "node:test";


const script = path.resolve("scripts/artifact_import_smoke.mjs");


function runSmoke({ slideCount = 77, expected = 77, importError = false } = {}) {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), "artifact-smoke-test-"));
  const fakeModule = path.join(fixtureDir, "fake-artifact-tool.mjs");
  fs.writeFileSync(
    fakeModule,
    `export const FileBlob = { load: async (input) => ({ input }) };
export const PresentationFile = {
  importPptx: async () => {
    if (process.env.FAKE_IMPORT_ERROR === "1") throw new Error("fake import failed");
    return { slides: { items: Array.from({ length: Number(process.env.FAKE_SLIDE_COUNT) }) } };
  },
};
`,
  );
  try {
    return spawnSync(
      process.execPath,
      [script, "fixture.pptx", "--expected-slides", String(expected)],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          ARTIFACT_TOOL_MODULE: pathToFileURL(fakeModule).href,
          FAKE_SLIDE_COUNT: String(slideCount),
          FAKE_IMPORT_ERROR: importError ? "1" : "0",
        },
      },
    );
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}


test("successful import prints slide count JSON and exits zero", () => {
  const result = runSmoke();

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), '{"slideCount":77}');
});


test("slide count mismatch exits two", () => {
  const result = runSmoke({ expected: 76 });

  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout.trim(), '{"slideCount":77}');
});


test("artifact import failure exits one", () => {
  const result = runSmoke({ importError: true });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /fake import failed/);
});
