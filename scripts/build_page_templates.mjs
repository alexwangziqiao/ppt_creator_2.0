#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const EXPECTED_SOURCE_SLIDES = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71];
const PORTABLE_TYPEFACE = "Arial";
const FORBIDDEN_TYPEFACES = ["楷体", "华文行楷", "仿宋"];
const SENSITIVE_PATTERNS = [
  "南京银行", "南京", "徐小锋", "鑫星榜", "魔数师", "代发锦囊",
  "叶淑臣", "韩轩", "勇瑜峥", "江丽妮",
];

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    result[key] = argv[index + 1] && !argv[index + 1].startsWith("--")
      ? argv[++index]
      : true;
  }
  return result;
}

function required(args, name) {
  if (!args[name] || args[name] === true) throw new Error(`Missing --${name}`);
  return path.resolve(args[name]);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function saveBlob(filePath, blob) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, new Uint8Array(await blob.arrayBuffer()));
}

function slidesOf(presentation) {
  if (Array.isArray(presentation.slides?.items)) return presentation.slides.items;
  return Array.from(
    { length: presentation.slides.count },
    (_, index) => presentation.slides.getItem(index),
  );
}

function parseNdjson(value) {
  return String(value ?? "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

function validateFrameMapShape(frameMap, templates) {
  if (!Array.isArray(frameMap.outputSlides) || frameMap.outputSlides.length !== 10) {
    throw new Error("frame map must contain exactly ten outputSlides");
  }
  const sourceSlides = frameMap.outputSlides.map((entry) => entry.sourceSlide);
  if (JSON.stringify(sourceSlides) !== JSON.stringify(EXPECTED_SOURCE_SLIDES)) {
    throw new Error("frame map source-slide order is invalid");
  }
  const templateSlides = templates.map((entry) => entry.source_slide_number);
  if (JSON.stringify(templateSlides) !== JSON.stringify(EXPECTED_SOURCE_SLIDES)) {
    throw new Error("release manifest and frame map disagree");
  }
  for (const [index, entry] of frameMap.outputSlides.entries()) {
    if (entry.outputSlide !== index + 1 || entry.reuseMode !== "duplicate-slide") {
      throw new Error(`invalid duplication contract at output slide ${index + 1}`);
    }
    if (!entry.narrativeRole?.trim() || !entry.editTargets?.length) {
      throw new Error(`missing narrative role or edit targets at output slide ${index + 1}`);
    }
    for (const target of entry.editTargets) {
      if (!target.targetId || !target.targetKind || !target.action || !target.reason) {
        throw new Error(`incomplete edit target at output slide ${index + 1}`);
      }
      if (target.targetId.startsWith("sl/") || target.sourceSlide !== entry.sourceSlide) {
        throw new Error(`non-object or cross-slide edit target ${target.targetId}`);
      }
    }
  }
  if (!Array.isArray(frameMap.globalEditTargets) || frameMap.globalEditTargets.length !== 1) {
    throw new Error("frame map must declare the one inherited master-logo edit");
  }
}

async function resolveArtifactModule(workspace, explicitModule) {
  const requested = explicitModule || process.env.ARTIFACT_TOOL_MODULE;
  if (requested) {
    if (requested.startsWith("file:") || !requested.startsWith("/")) return requested;
    return pathToFileURL(requested).href;
  }
  const packageJson = path.join(workspace, "package.json");
  try {
    await fs.access(packageJson);
  } catch {
    await writeJson(packageJson, { private: true, type: "module" });
  }
  const requireFromWorkspace = createRequire(packageJson);
  try {
    return pathToFileURL(requireFromWorkspace.resolve("@oai/artifact-tool")).href;
  } catch {
    throw new Error(
      "Cannot resolve @oai/artifact-tool. Initialize --workspace or pass --artifact-tool-module/ARTIFACT_TOOL_MODULE.",
    );
  }
}

async function sourceObjectIndex(presentation) {
  const snapshot = await presentation.inspect({
    kind: "slide,textbox,shape,image,table,chart",
    include: "id,slide,name,title,text,textPreview,bbox,rows,cols,chartType",
    maxChars: 2_000_000,
  });
  return new Map(parseNdjson(snapshot.ndjson).filter((record) => record.id).map((record) => [record.id, record]));
}

function validateTargetResolution(frameMap, index, presentation) {
  for (const entry of frameMap.outputSlides) {
    for (const target of entry.editTargets) {
      const record = index.get(target.targetId);
      if (!record) throw new Error(`frame-map target does not exist: ${target.targetId}`);
      if (record.slide !== target.sourceSlide) {
        throw new Error(`frame-map target ${target.targetId} belongs to source slide ${record.slide}, not ${target.sourceSlide}`);
      }
      if (record.kind !== target.targetKind) {
        throw new Error(`frame-map target ${target.targetId} is ${record.kind}, not ${target.targetKind}`);
      }
      presentation.resolve(target.targetId);
    }
  }
  const globalTarget = frameMap.globalEditTargets[0];
  const master = presentation.masters.items.find((item) => item.id === globalTarget.masterId);
  const image = master?.images.items.find((item) => String(item.id) === String(globalTarget.objectId));
  if (!image) throw new Error(`frame-map master target does not exist: ${globalTarget.targetId}`);
}

function setText(target, text) {
  target.text = text;
}

function replaceImageWithSlot(slide, image, sourceObjectId, label) {
  const frame = { ...image.frame };
  image.delete();
  const slot = slide.shapes.add({
    name: `image-slot::${sourceObjectId}`,
    geometry: "roundRect",
    position: frame,
    fill: { type: "solid", color: "EAF2FF" },
    line: { style: "solid", fill: "9ABEFF", width: 1.5 },
  });
  slot.text = label || "图片槽\n可替换";
  slot.text.style = {
    typeface: PORTABLE_TYPEFACE,
    fontSize: Math.max(11, Math.min(18, frame.height / 7)),
    color: "4E78B8",
    alignment: "center",
    verticalAlignment: "middle",
  };
}

function rewriteTable(table, values) {
  const rowCount = table.data?.table?.rows?.length ?? table.rows?.length;
  const columnCount = table.data?.table?.columnWidths?.length;
  if (values.length !== rowCount || values.some((row) => row.length !== columnCount)) {
    throw new Error(`table ${table.id ?? table.name} payload is ${values.length}x${values[0]?.length}, expected ${rowCount}x${columnCount}`);
  }
  for (let row = 0; row < values.length; row += 1) {
    for (let column = 0; column < values[row].length; column += 1) {
      table.cells.set(row, column, values[row][column]);
    }
  }
}

function rewriteChart(chart, payload) {
  if (chart.series.items.length !== payload.series.length) {
    throw new Error(`chart ${chart.id ?? chart.name} series count mismatch`);
  }
  for (const [index, planned] of payload.series.entries()) {
    const series = chart.series.getItemAt(index);
    series.name = planned.name;
    series.categories = payload.categories;
    series.values = planned.values;
  }
  if (payload.title) chart.title = payload.title;
}

function setTypeface(style, typeface) {
  if (style) style.typeface = typeface;
}

function normalizePortableFonts(slide, typeface = PORTABLE_TYPEFACE) {
  let textObjects = 0;
  let tableCells = 0;
  let charts = 0;
  for (const shape of slide.shapes.items) {
    if (!shape.text) continue;
    shape.text.typeface = typeface;
    shape.text.autoFit = "none";
    textObjects += 1;
  }
  for (const table of slide.tables.items) {
    for (let row = 0; row < table.rowCount; row += 1) {
      for (let column = 0; column < table.columnCount; column += 1) {
        table.getCell(row, column).text.typeface = typeface;
        tableCells += 1;
      }
    }
  }
  for (const chart of slide.charts.items) {
    setTypeface(chart.titleTextStyle, typeface);
    setTypeface(chart.legend?.textStyle, typeface);
    setTypeface(chart.dataLabels?.textStyle, typeface);
    setTypeface(chart.dataTable?.textStyle, typeface);
    setTypeface(chart.xAxis?.textStyle, typeface);
    setTypeface(chart.yAxis?.textStyle, typeface);
    for (const series of chart.series.items) {
      setTypeface(series.dataLabels?.textStyle, typeface);
      for (const override of series.dataLabelOverrides?.toProto?.() ?? []) {
        setTypeface(series.dataLabelOverrides.add(override.idx)?.textStyle, typeface);
      }
    }
    charts += 1;
  }
  return { textObjects, tableCells, charts };
}

function applyTarget(presentation, sourceSlide, target, replacedRasterObjects) {
  const object = presentation.resolve(target.targetId);
  switch (target.action) {
    case "rewrite-text":
      setText(object, target.payload.text);
      break;
    case "rewrite-text-frame":
      setText(object, target.payload.text);
      object.frame = { ...target.payload.frame };
      break;
    case "delete":
      object.delete();
      break;
    case "replace-image-slot":
      replaceImageWithSlot(sourceSlide, object, target.targetId, target.payload?.label);
      replacedRasterObjects.push({
        outputSlide: target.outputSlide,
        sourceSlide: target.sourceSlide,
        sourceObjectId: target.targetId,
        reason: target.reason,
        replacementType: "native-image-slot",
      });
      break;
    case "rewrite-table":
      rewriteTable(object, target.payload.values);
      break;
    case "rewrite-chart":
      rewriteChart(object, target.payload);
      break;
    default:
      throw new Error(`unsupported frame-map action ${target.action}`);
  }
}

async function scanVisibleSensitiveText(presentation) {
  const matches = [];
  for (const pattern of SENSITIVE_PATTERNS) {
    const snapshot = await presentation.inspect({
      kind: "textbox,shape,table,chart",
      search: pattern,
      maxChars: 100_000,
    });
    for (const record of parseNdjson(snapshot.ndjson)) {
      if (["textbox", "shape", "table", "chart"].includes(record.kind)) {
        matches.push({ pattern, kind: record.kind, id: record.id, slide: record.slide });
      }
    }
  }
  return matches;
}

function layoutChecks(layout) {
  const elements = Array.isArray(layout.elements) ? layout.elements : [];
  const inherited = Array.isArray(layout.inheritedLayers) ? layout.inheritedLayers : [];
  const emptyPlaceholders = elements.filter(
    (element) => /placeholder/i.test(String(element.name ?? "")) && !String(element.text ?? "").trim(),
  ).length;
  const topRightLogos = inherited.flatMap((layer) => layer.elements ?? []).filter((element) => {
    const [left = 0, top = 0] = element.bbox ?? [];
    return element.kind === "image" && left > 1000 && top < 100;
  }).length;
  return { emptyPlaceholders, topRightLogos };
}

async function artifactReimportAudit(PresentationFile, FileBlob, output) {
  const reopened = await PresentationFile.importPptx(await FileBlob.load(output));
  const slideCount = slidesOf(reopened).length;
  await fs.rm(`${output}.inspect.ndjson`, { force: true });
  return { slideCount };
}

export async function buildPageTemplate(options) {
  const input = path.resolve(options.input);
  const configPath = path.resolve(options.config);
  const rulesPath = path.resolve(options.rules);
  const frameMapPath = path.resolve(options.frameMap);
  const output = path.resolve(options.output);
  const workspace = path.resolve(options.workspace);
  const previewDir = path.resolve(options.previewDir || path.join(path.dirname(output), "previews", "templates"));
  const qaDir = path.resolve(options.qaDir || path.join(workspace, "qa"));
  const release = await readJson(configPath);
  await readJson(rulesPath);
  const frameMap = await readJson(frameMapPath);
  validateFrameMapShape(frameMap, release.templates);

  const moduleUrl = await resolveArtifactModule(workspace, options.artifactToolModule);
  const { FileBlob, PresentationFile } = await import(moduleUrl);
  const presentation = await PresentationFile.importPptx(await FileBlob.load(input));
  const originals = [...slidesOf(presentation)];
  if (originals.length !== 77) throw new Error(`expected 77 normalized source slides, got ${originals.length}`);
  const objectIndex = await sourceObjectIndex(presentation);
  validateTargetResolution(frameMap, objectIndex, presentation);

  const declaredEditTargets = [
    ...frameMap.globalEditTargets.map((target) => target.targetId),
    ...frameMap.outputSlides.flatMap((entry) => entry.editTargets.map((target) => target.targetId)),
  ];
  const appliedEditTargets = [];
  const replacedRasterObjects = [];

  const globalTarget = frameMap.globalEditTargets[0];
  const master = presentation.masters.items.find((item) => item.id === globalTarget.masterId);
  master.images.items.find((item) => String(item.id) === String(globalTarget.objectId)).delete();
  appliedEditTargets.push(globalTarget.targetId);

  const selected = [];
  for (let index = 0; index < frameMap.outputSlides.length; index += 1) {
    const plan = frameMap.outputSlides[index];
    const template = release.templates[index];
    const source = originals[plan.sourceSlide - 1];
    for (const target of plan.editTargets) {
      applyTarget(presentation, source, { ...target, outputSlide: plan.outputSlide }, replacedRasterObjects);
      appliedEditTargets.push(target.targetId);
    }
    const duplicate = source.duplicate();
    const fontNormalization = normalizePortableFonts(duplicate);
    duplicate.speakerNotes.textFrame.setText([
      `来源PPT：${template.source_deck_title}`,
      `来源文件：${template.source_filename}`,
      `来源页码：${template.source_slide_number}`,
      `来源页标题：${template.source_slide_title}`,
      `模板ID：${template.template_id}`,
    ].join("\n"));
    duplicate.speakerNotes.setVisible(true);
    selected.push({ plan, template, slide: duplicate, fontNormalization });
  }
  for (const slide of originals) slide.delete();
  selected.forEach(({ slide }, index) => slide.moveTo(index));

  if (JSON.stringify(declaredEditTargets) !== JSON.stringify(appliedEditTargets)) {
    throw new Error("declared frame-map targets were not applied exactly once and in order");
  }
  const remainingSensitiveTextMatches = await scanVisibleSensitiveText(presentation);
  if (remainingSensitiveTextMatches.length) {
    throw new Error(`sensitive text remains: ${JSON.stringify(remainingSensitiveTextMatches.slice(0, 12))}`);
  }

  await fs.mkdir(previewDir, { recursive: true });
  const layoutDir = path.join(workspace, "layout");
  await fs.mkdir(layoutDir, { recursive: true });
  let inMemoryEmptyPlaceholderCount = 0;
  let inMemoryTopRightSourceLogoCount = 0;
  const slides = [];
  for (let index = 0; index < selected.length; index += 1) {
    const stem = String(index + 1).padStart(2, "0");
    const previewPath = path.join(previewDir, `slide-${stem}.png`);
    const layoutPath = path.join(layoutDir, `slide-${stem}.layout.json`);
    await saveBlob(previewPath, await presentation.export({ slide: selected[index].slide, format: "png", scale: 2 }));
    await saveBlob(layoutPath, await presentation.export({ slide: selected[index].slide, format: "layout" }));
    const checks = layoutChecks(await readJson(layoutPath));
    inMemoryEmptyPlaceholderCount += checks.emptyPlaceholders;
    inMemoryTopRightSourceLogoCount += checks.topRightLogos;
    slides.push({
      outputSlide: index + 1,
      templateId: selected[index].template.template_id,
      genericTitle: selected[index].template.name_zh,
      sourceSlide: selected[index].plan.sourceSlide,
      sourceSlideTitle: selected[index].template.source_slide_title,
      previewPath: path.relative(path.dirname(output), previewPath),
      layoutPath: path.relative(workspace, layoutPath),
      editability: "native-editable",
    });
  }
  if (inMemoryEmptyPlaceholderCount || inMemoryTopRightSourceLogoCount) {
    throw new Error(`in-memory template QA failed: placeholders=${inMemoryEmptyPlaceholderCount}, logos=${inMemoryTopRightSourceLogoCount}`);
  }

  await fs.mkdir(path.dirname(output), { recursive: true });
  await (await PresentationFile.exportPptx(presentation)).save(output);
  const artifactAudit = await artifactReimportAudit(PresentationFile, FileBlob, output);
  if (artifactAudit.slideCount !== 10) {
    throw new Error(`artifact reimport QA failed: ${JSON.stringify(artifactAudit)}`);
  }

  const manifestPath = path.join(path.dirname(output), "page-templates.manifest.json");
  const manifest = {
    sourceSlides: frameMap.outputSlides.map((entry) => entry.sourceSlide),
    slideCount: artifactAudit.slideCount,
    artifactReimportSlideCount: artifactAudit.slideCount,
    provenanceNotesVerified: 0,
    remainingBrandMatches: remainingSensitiveTextMatches,
    remainingSensitiveTextMatches,
    emptyPlaceholderCount: 0,
    topRightSourceLogoCount: inMemoryTopRightSourceLogoCount,
    visualReferenceSlides: [],
    provenanceInSpeakerNotes: false,
    portableTypeface: PORTABLE_TYPEFACE,
    portableTypefaceCount: 0,
    autoFitShapeCount: 0,
    forbiddenTypefaceCounts: Object.fromEntries(FORBIDDEN_TYPEFACES.map((typeface) => [typeface, 0])),
    nonPortableTypefaceCounts: {},
    fontNormalization: selected.map(({ plan, fontNormalization }) => ({
      outputSlide: plan.outputSlide,
      ...fontNormalization,
    })),
    declaredEditTargets,
    appliedEditTargets,
    replacedRasterObjects,
    output: path.basename(output),
    slides,
  };
  await writeJson(manifestPath, manifest);
  await writeJson(path.join(qaDir, "page-templates.manifest.json"), manifest);

  const verifier = path.resolve(options.verifier || path.join(path.dirname(fileURLToPath(import.meta.url)), "verify_page_templates.py"));
  const { stdout } = await execFileAsync(options.python || "python3", [
    verifier,
    output,
    "--frame-map", frameMapPath,
    "--manifest", manifestPath,
  ], { maxBuffer: 4 * 1024 * 1024 });
  const packageAudit = JSON.parse(stdout);
  Object.assign(manifest, {
    emptyPlaceholderCount: packageAudit.emptyPlaceholderCount,
    provenanceNotesVerified: packageAudit.provenanceNotesVerified,
    remainingSensitiveTextMatches: packageAudit.remainingSensitiveTextMatches,
    replacedRasterObjectsVerified: packageAudit.replacedRasterObjectsVerified,
    frameMapTargetsApplied: packageAudit.frameMapTargetsApplied,
    portableTypeface: packageAudit.portableTypeface,
    portableTypefaceCount: packageAudit.portableTypefaceCount,
    autoFitShapeCount: packageAudit.autoFitShapeCount,
    forbiddenTypefaceCounts: packageAudit.forbiddenTypefaceCounts,
    nonPortableTypefaceCounts: packageAudit.nonPortableTypefaceCounts,
    provenanceInSpeakerNotes: packageAudit.provenanceNotesVerified === 10,
  });
  await writeJson(manifestPath, manifest);
  await writeJson(path.join(qaDir, "page-templates.manifest.json"), manifest);
  await fs.rm(`${output}.inspect.ndjson`, { force: true });
  return manifest;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = await buildPageTemplate({
    input: required(args, "input"),
    config: required(args, "config"),
    rules: required(args, "rules"),
    frameMap: required(args, "frame-map"),
    output: required(args, "output"),
    workspace: required(args, "workspace"),
    previewDir: args["preview-dir"],
    qaDir: args["qa-dir"],
    artifactToolModule: args["artifact-tool-module"],
    verifier: args.verifier,
    python: args.python,
  });
  console.log(JSON.stringify(manifest, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message || String(error));
    process.exit(1);
  });
}
