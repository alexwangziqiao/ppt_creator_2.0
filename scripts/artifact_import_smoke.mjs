#!/usr/bin/env node

import fs from "node:fs/promises";

function usage() {
  console.error(
    "Usage: node scripts/artifact_import_smoke.mjs <input.pptx> --expected-slides <count>",
  );
}

async function main() {
  const [input, flag, expectedText, ...extra] = process.argv.slice(2);
  const expected = Number(expectedText);
  if (
    !input ||
    flag !== "--expected-slides" ||
    !Number.isInteger(expected) ||
    expected < 0 ||
    extra.length > 0
  ) {
    usage();
    process.exitCode = 1;
    return;
  }

  const artifactToolModule =
    process.env.ARTIFACT_TOOL_MODULE || "@oai/artifact-tool";
  const { FileBlob, PresentationFile } = await import(artifactToolModule);
  const presentation = await PresentationFile.importPptx(
    await FileBlob.load(input),
  );
  await fs.rm(`${input}.inspect.ndjson`, { force: true });
  const slides = presentation.slides.items;
  console.log(JSON.stringify({ slideCount: slides.length }));
  if (slides.length !== expected) process.exitCode = 2;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
