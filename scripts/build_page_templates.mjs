#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_UTILS =
  "/Users/alexwang/.codex/plugins/cache/openai-primary-runtime/presentations/26.709.11516/skills/presentations/container_tools/artifact_tool_utils.mjs";

function parseArgs(argv) {
  const out = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    out[key] = argv[index + 1] && !argv[index + 1].startsWith("--") ? argv[++index] : true;
  }
  return out;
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

function slidesOf(presentation) {
  if (Array.isArray(presentation.slides?.items)) return presentation.slides.items;
  return Array.from({ length: presentation.slides.count }, (_, index) => presentation.slides.getItem(index));
}

function shapeText(shape) {
  try {
    return String(shape.text ?? "");
  } catch {
    return "";
  }
}

function allShapes(slide) {
  const result = [];
  const seen = new Set();
  const visit = (items) => {
    for (const item of items ?? []) {
      if (!item || seen.has(item)) continue;
      seen.add(item);
      result.push(item);
      visit(item.shapes?.items);
      visit(item.children?.items ?? item.children);
    }
  };
  visit(slide.shapes?.items);
  return result;
}

function replaceShapeText(shape, nextText) {
  const current = shapeText(shape);
  if (current === nextText) return;
  shape.text = nextText;
}

function exampleNumber(token) {
  const plain = token.replaceAll(",", "");
  const numeric = Number(plain);
  if (!Number.isFinite(numeric) || numeric < 10) return token;
  if (numeric >= 2024 && numeric <= 2035 && Number.isInteger(numeric)) return String(numeric - 1);
  const decimals = plain.includes(".") ? plain.split(".")[1].length : 0;
  const scaled = numeric * 0.82;
  const formatted = decimals ? scaled.toFixed(decimals) : String(Math.max(10, Math.round(scaled)));
  if (!token.includes(",")) return formatted;
  const [integer, fraction] = formatted.split(".");
  return `${Number(integer).toLocaleString("en-US")}${fraction ? `.${fraction}` : ""}`;
}

function genericizeText(text, patterns) {
  let result = text;
  const replacements = new Map([
    ["南京银行", "示例银行"],
    ["徐小锋", "示例讲者"],
    ["数据消费驱动业务增长", "数据驱动业务增长"],
    ["魔数师", "示例平台"],
    ["鑫星榜", "示例榜单"],
    ["代发锦囊", "示例工具"],
  ]);
  for (const pattern of patterns) {
    result = result.replaceAll(pattern, replacements.get(pattern) ?? "示例内容");
  }
  for (const [source, replacement] of replacements) result = result.replaceAll(source, replacement);
  result = result.replace(/[\u4e00-\u9fff]{2,12}支行/g, "示例支行");
  return result.replace(/\d[\d,]*(?:\.\d+)?/g, exampleNumber);
}

function validateFrameMap(frameMap, templates) {
  const expected = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71];
  if (!Array.isArray(frameMap.outputSlides) || frameMap.outputSlides.length !== 10) {
    throw new Error("frame map must contain exactly ten outputSlides");
  }
  const actual = frameMap.outputSlides.map((entry) => entry.sourceSlide);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("frame map source-slide order is invalid");
  frameMap.outputSlides.forEach((entry, index) => {
    if (entry.outputSlide !== index + 1 || entry.reuseMode !== "duplicate-slide") {
      throw new Error(`invalid duplication contract at output slide ${index + 1}`);
    }
    if (!entry.narrativeRole?.trim() || !entry.editTargets?.length) {
      throw new Error(`missing narrative role or edit targets at output slide ${index + 1}`);
    }
    for (const target of entry.editTargets) {
      if (!target.action || !target.reason || !(target.sourceElementId || target.sourceElementIds)) {
        throw new Error(`unresolved edit target at output slide ${index + 1}`);
      }
    }
  });
  const manifestSlides = templates.map((item) => item.source_slide_number);
  if (JSON.stringify(manifestSlides) !== JSON.stringify(expected)) {
    throw new Error("release manifest and frame map disagree");
  }
}

async function scanBrandMatches(presentation, patterns) {
  const matches = [];
  for (const pattern of patterns) {
    const result = await presentation.inspect({
      kind: "slide,textbox,shape,table,chart,notes",
      search: pattern,
      maxChars: 20000,
    });
    for (const line of String(result.ndjson ?? "").split(/\r?\n/)) {
      if (!line.trim()) continue;
      const record = JSON.parse(line);
      if (["slide", "textbox", "shape", "table", "chart"].includes(record.kind)) {
        matches.push({ pattern, kind: record.kind, id: record.id, slide: record.slide });
      }
    }
  }
  return matches;
}

async function removeVisibleBrandMatches(presentation, patterns) {
  for (let pass = 0; pass < 4; pass += 1) {
    const matches = await scanBrandMatches(presentation, patterns);
    if (!matches.length) return;
    for (const match of matches) {
      if (!match.id || match.kind === "slide") continue;
      const target = presentation.resolve(match.id);
      const current = shapeText(target);
      if (!current) continue;
      replaceShapeText(target, genericizeText(current, patterns));
    }
  }
}

function layoutChecks(layout) {
  const slideElements = Array.isArray(layout.elements) ? layout.elements : [];
  const inherited = Array.isArray(layout.inheritedLayers) ? layout.inheritedLayers : [];
  const emptyPlaceholders = slideElements.filter(
    (element) => /placeholder/i.test(String(element.name ?? "")) && !String(element.text ?? "").trim(),
  ).length;
  const topRightLogos = inherited.flatMap((layer) => layer.elements ?? []).filter((element) => {
    const [left = 0, top = 0] = element.bbox ?? [];
    return element.kind === "image" && left > 1000 && top < 100;
  }).length;
  return { emptyPlaceholders, topRightLogos };
}

export async function buildPageTemplate(options) {
  const input = path.resolve(options.input);
  const configPath = path.resolve(options.config);
  const rulesPath = path.resolve(options.rules);
  const frameMapPath = path.resolve(options.frameMap);
  const output = path.resolve(options.output);
  const workspace = path.resolve(options.workspace);
  const release = await readJson(configPath);
  const rules = await readJson(rulesPath);
  const frameMap = await readJson(frameMapPath);
  validateFrameMap(frameMap, release.templates);

  const utilsPath = process.env.PRESENTATION_ARTIFACT_UTILS || DEFAULT_UTILS;
  const { ensureArtifactToolWorkspace, importArtifactTool, saveBlobToFile } = await import(
    pathToFileUrl(utilsPath)
  );
  await ensureArtifactToolWorkspace(workspace);
  const { FileBlob, PresentationFile } = await importArtifactTool(workspace);
  const presentation = await PresentationFile.importPptx(await FileBlob.load(input));
  const originals = [...slidesOf(presentation)];
  if (originals.length !== 77) throw new Error(`expected 77 normalized source slides, got ${originals.length}`);

  const sourceMaster = presentation.masters.items.find(
    (master) => master.id === "/ppt/slideMasters/slideMaster4.xml",
  );
  const masterLogo = sourceMaster?.images.items.find((image) => String(image.id) === "42");
  if (!masterLogo) throw new Error("could not resolve the inherited top-right source logo");
  masterLogo.delete();

  for (const id of ["sh/h8zidwji", "sh/xwnep0r6"]) {
    const branded = presentation.resolve(id);
    replaceShapeText(branded, shapeText(branded).replaceAll("南京银行", "示例银行"));
  }

  const portraitIds = ["im/jiho3i1w", "im/snqp07id", "im/doz69cjy", "im/6l87yx0n"];
  const portraitSlide = originals[14];
  for (const portraitId of portraitIds) {
    const image = presentation.resolve(portraitId);
    const frame = { ...image.frame };
    image.delete();
    const slot = portraitSlide.shapes.add({
      geometry: "roundRect",
      position: frame,
      fill: { type: "solid", color: "EAF2FF" },
      line: { style: "solid", fill: "9ABEFF", width: 1.5 },
    });
    slot.text = "图片槽";
  }

  const selected = [];
  for (let index = 0; index < frameMap.outputSlides.length; index += 1) {
    const plan = frameMap.outputSlides[index];
    const template = release.templates[index];
    const source = originals[plan.sourceSlide - 1];
    const titleTarget = presentation.resolve(plan.editTargets[0].sourceElementId);
    replaceShapeText(titleTarget, template.name_zh);

    for (const shape of allShapes(source)) {
      const current = shapeText(shape);
      if (/placeholder/i.test(String(shape.name ?? "")) && !current.trim()) {
        shape.delete();
        continue;
      }
      if (!current.trim() || shape === titleTarget) continue;
      const next = genericizeText(current, rules.remove_text_patterns);
      if (next !== current) replaceShapeText(shape, next);
    }
    const duplicate = source.duplicate();
    const provenance = [
      `来源PPT：${template.source_deck_title}`,
      `来源文件：${template.source_filename}`,
      `来源页码：${template.source_slide_number}`,
      `来源页标题：${template.source_slide_title}`,
      `模板ID：${template.template_id}`,
    ].join("\n");
    duplicate.speakerNotes.textFrame.setText(provenance);
    duplicate.speakerNotes.setVisible(true);
    selected.push({ plan, template, slide: duplicate });
  }

  for (const slide of originals) slide.delete();
  selected.forEach(({ slide }, index) => slide.moveTo(index));

  await removeVisibleBrandMatches(presentation, rules.remove_text_patterns);
  const remainingBrandMatches = await scanBrandMatches(presentation, rules.remove_text_patterns);
  if (remainingBrandMatches.length) {
    throw new Error(`brand matches remain: ${JSON.stringify(remainingBrandMatches.slice(0, 8))}`);
  }

  const previewDir = path.resolve("library/previews/templates");
  const layoutDir = path.join(workspace, "layout");
  await fs.mkdir(previewDir, { recursive: true });
  await fs.mkdir(layoutDir, { recursive: true });
  let emptyPlaceholderCount = 0;
  let topRightSourceLogoCount = 0;
  const slides = [];
  for (let index = 0; index < selected.length; index += 1) {
    const stem = String(index + 1).padStart(2, "0");
    const previewPath = path.join(previewDir, `slide-${stem}.png`);
    const layoutPath = path.join(layoutDir, `slide-${stem}.layout.json`);
    await saveBlobToFile(await presentation.export({ slide: selected[index].slide, format: "png", scale: 2 }), previewPath);
    await saveBlobToFile(await presentation.export({ slide: selected[index].slide, format: "layout" }), layoutPath);
    const layout = await readJson(layoutPath);
    const checks = layoutChecks(layout);
    emptyPlaceholderCount += checks.emptyPlaceholders;
    topRightSourceLogoCount += checks.topRightLogos;
    slides.push({
      outputSlide: index + 1,
      templateId: selected[index].template.template_id,
      genericTitle: selected[index].template.name_zh,
      sourceSlide: selected[index].plan.sourceSlide,
      sourceSlideTitle: selected[index].template.source_slide_title,
      previewPath: path.relative(process.cwd(), previewPath),
      layoutPath: path.relative(process.cwd(), layoutPath),
      editability: [4, 9].includes(index + 1) ? "mixed-with-visual-reference" : "native-editable",
    });
  }
  if (emptyPlaceholderCount || topRightSourceLogoCount) {
    throw new Error(`template QA failed: empty placeholders=${emptyPlaceholderCount}, top-right logos=${topRightSourceLogoCount}`);
  }

  await fs.mkdir(path.dirname(output), { recursive: true });
  const pptx = await PresentationFile.exportPptx(presentation);
  await pptx.save(output);
  const manifest = {
    sourceSlides: frameMap.outputSlides.map((entry) => entry.sourceSlide),
    slideCount: selected.length,
    remainingBrandMatches,
    emptyPlaceholderCount,
    topRightSourceLogoCount,
    visualReferenceSlides: [4, 9],
    provenanceInSpeakerNotes: true,
    output: path.relative(process.cwd(), output),
    slides,
  };
  await writeJson(path.resolve("work/qa/page-templates.manifest.json"), manifest);
  await writeJson(path.join(path.dirname(output), "page-templates.manifest.json"), manifest);
  return manifest;
}

function pathToFileUrl(value) {
  const normalized = path.resolve(value);
  return new URL(`file://${normalized}`).href;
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
  });
  console.log(JSON.stringify(manifest, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message || String(error));
    process.exit(1);
  });
}
