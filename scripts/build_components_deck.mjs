#!/usr/bin/env node

import { execFile as execFileCallback } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { TOKENS } from "../components/shared/tokens.mjs";
import { loadArtifactTool } from "./resolve_artifact_tool.mjs";

const execFile = promisify(execFileCallback);
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_LABEL_PREFIX = "来源：";
const ARTIFACT_TOOL_LIMITATION = "artifact-tool 2.8.22 exporter limitation: PowerPoint p:cNvPr descr/alt text is not preserved; image-slot semantics are carried by the embedded neutral SVG <title>/<desc>, the named image-slot object, a visible native label, and registry alt_text.";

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

function nonEmptyString(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} must be a non-empty string`);
  }
}

export function validateReleaseConfig(release) {
  if (!release || typeof release !== "object") throw new Error("release config must be an object");
  if (!Array.isArray(release.components) || release.components.length < 1) {
    throw new Error("release config must contain at least one component");
  }
  const seen = new Set();
  const requiredStrings = [
    "component_id", "name_zh", "category", "target_module", "target_export",
    "source_deck_title", "source_filename", "source_slide_title", "source_file_hash",
    "import_batch", "editability", "compatibility", "status", "introduced_in",
  ];
  for (const [index, record] of release.components.entries()) {
    for (const key of requiredStrings) nonEmptyString(record[key], `components[${index}].${key}`);
    if (seen.has(record.component_id)) throw new Error(`duplicate component_id: ${record.component_id}`);
    seen.add(record.component_id);
    if (!Number.isInteger(record.source_slide_number) || record.source_slide_number < 1) {
      throw new Error(`${record.component_id}.source_slide_number must be a positive integer`);
    }
    const modulePath = record.target_module.replaceAll("\\", "/");
    if (
      path.isAbsolute(record.target_module)
      || modulePath.includes("../")
      || modulePath.startsWith("./")
      || !modulePath.startsWith("components/")
      || !modulePath.endsWith(".mjs")
    ) {
      throw new Error(`${record.component_id}.target_module must be a safe components/*.mjs path`);
    }
    if (record.target_module_export !== `${record.target_module}#${record.target_export}`) {
      throw new Error(`${record.component_id}.target_module_export disagrees with its module and export`);
    }
  }
  return release;
}

async function readJson(filePath) {
  let text;
  try {
    text = await fs.readFile(filePath, "utf8");
  } catch (error) {
    throw new Error(`cannot read release config ${filePath}: ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`release config must use the supported JSON/YAML subset: ${error.message}`);
  }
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

function provenanceLabel(record) {
  return `${SOURCE_LABEL_PREFIX}《${record.source_deck_title}》｜${record.source_filename}｜第 ${record.source_slide_number} 页｜${record.source_slide_title}`;
}

function speakerNotes(record) {
  return [
    `组件ID：${record.component_id}`,
    `中文名称：${record.name_zh}`,
    provenanceLabel(record),
    `导入批次：${record.import_batch}`,
    `源文件SHA-256：${record.source_file_hash}`,
    `编辑能力：${record.editability}`,
  ].join("\n");
}

function catalogLabel(record) {
  return `${record.name_zh}｜${record.component_id}`;
}

function addCatalogLabel(slide, record) {
  const name = `catalog-label:${record.component_id}`;
  const label = slide.shapes.add({
    name,
    geometry: "roundRect",
    position: { left: 710, top: 684, width: 540, height: 28 },
    fill: `#${TOKENS.colors.white}`,
    line: { style: "solid", fill: `#${TOKENS.colors.border}`, width: 1 },
  });
  label.name = name;
  label.text = catalogLabel(record);
  label.text.style = {
    typeface: TOKENS.typeface,
    fontSize: TOKENS.fontSizes.body,
    color: `#${TOKENS.colors.darkBlue}`,
    bold: false,
    alignment: "right",
    verticalAlignment: "middle",
    autoFit: "none",
    wrap: "none",
    insets: { top: 1, right: 10, bottom: 1, left: 10 },
  };
  return name;
}

async function zipEntries(pptxPath) {
  const { stdout } = await execFile("unzip", ["-Z1", pptxPath], {
    maxBuffer: 20 * 1024 * 1024,
  });
  return stdout.split(/\r?\n/u).filter(Boolean);
}

async function readZipText(pptxPath, entry) {
  const { stdout } = await execFile("unzip", ["-p", pptxPath, entry], {
    encoding: "utf8",
    maxBuffer: 100 * 1024 * 1024,
  });
  return stdout;
}

function relationshipAttributes(xml) {
  return [...xml.matchAll(/<Relationship\b[^>]*\/?\s*>/gu)].map(([tag]) => {
    const attributes = {};
    for (const match of tag.matchAll(/\b(Id|Type|Target|TargetMode)=["']([^"']*)["']/gu)) {
      attributes[match[1]] = match[2];
    }
    return attributes;
  });
}

function resolveRelationship(sourceEntry, target) {
  if (target.startsWith("/")) return path.posix.normalize(target.slice(1));
  return path.posix.normalize(path.posix.join(path.posix.dirname(sourceEntry), target));
}

function slideRelationshipEntry(slideEntry) {
  return path.posix.join(
    path.posix.dirname(slideEntry),
    "_rels",
    `${path.posix.basename(slideEntry)}.rels`,
  );
}

async function presentationSlideOrder(output) {
  const presentationXml = await readZipText(output, "ppt/presentation.xml");
  const relationshipXml = await readZipText(output, "ppt/_rels/presentation.xml.rels");
  const slideIds = [...presentationXml.matchAll(/<p:sldId\b[^>]*\br:id=["']([^"']+)["'][^>]*\/?\s*>/gu)]
    .map((match) => match[1]);
  const relationships = new Map(
    relationshipAttributes(relationshipXml)
      .filter((relationship) => relationship.Type?.endsWith("/slide"))
      .map((relationship) => [relationship.Id, relationship.Target]),
  );
  return slideIds.map((id, index) => {
    const target = relationships.get(id);
    if (!target) throw new Error(`presentation slide ${index + 1} is missing its relationship target`);
    return resolveRelationship("ppt/presentation.xml", target);
  });
}

export async function auditComponentPackage(output, records) {
  const entries = await zipEntries(output);
  const notesEntries = entries.filter((entry) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/u.test(entry));
  const relationshipEntries = entries.filter((entry) => entry.endsWith(".rels"));
  const slideEntries = await presentationSlideOrder(output);
  if (notesEntries.length !== records.length || slideEntries.length !== records.length) {
    throw new Error(`package must contain ${records.length} slides and notes slides, got ${slideEntries.length}/${notesEntries.length}`);
  }
  let provenanceNotesVerified = 0;
  let typefaceMatches = 0;
  let personSlideXml = "";
  let personRelationshipXml = "";
  for (const [index, record] of records.entries()) {
    const slideEntry = slideEntries[index];
    if (!entries.includes(slideEntry)) throw new Error(`slide ${index + 1} target is missing: ${slideEntry}`);
    const relEntry = slideRelationshipEntry(slideEntry);
    const slideXml = await readZipText(output, slideEntry);
    const relXml = await readZipText(output, relEntry);
    const notesRelationship = relationshipAttributes(relXml)
      .find((relationship) => relationship.Type?.endsWith("/notesSlide"));
    if (!notesRelationship?.Target) throw new Error(`slide ${index + 1} is missing its notes relationship`);
    const noteEntry = resolveRelationship(slideEntry, notesRelationship.Target);
    if (!entries.includes(noteEntry)) throw new Error(`slide ${index + 1} notes target is missing: ${noteEntry}`);
    const noteXml = await readZipText(output, noteEntry);
    const expectedNoteValues = [
      `组件ID：${record.component_id}`,
      `中文名称：${record.name_zh}`,
      provenanceLabel(record),
      `导入批次：${record.import_batch}`,
      `源文件SHA-256：${record.source_file_hash}`,
      `编辑能力：${record.editability}`,
    ];
    for (const value of expectedNoteValues) {
      if (!noteXml.includes(value)) {
        throw new Error(`slide ${index + 1} notes do not match ${record.component_id}: missing ${value}`);
      }
    }
    const labelName = `catalog-label:${record.component_id}`;
    if (!slideXml.includes(labelName) || !slideXml.includes(catalogLabel(record))) {
      throw new Error(`slide ${index + 1} is missing catalog label ${labelName}`);
    }
    provenanceNotesVerified += 1;
    typefaceMatches += (slideXml.match(/微软雅黑/gu) ?? []).length;
    if (record.component_id === "data-person-score-card-001") {
      personSlideXml = slideXml;
      personRelationshipXml = relXml;
    }
  }
  const relationshipXml = (await Promise.all(relationshipEntries.map((entry) => readZipText(output, entry)))).join("\n");
  const externalRelationshipCount = (relationshipXml.match(/TargetMode=["']External["']/giu) ?? []).length;
  const slotName = "component:data-person-score-card-001:image-slot";
  const slotLabelName = `${slotName}:label`;
  const imageRelationships = relationshipAttributes(personRelationshipXml)
    .filter((relationship) => relationship.Type?.endsWith("/image") && relationship.Target);
  const personSlideEntry = slideEntries[records.findIndex((record) => record.component_id === "data-person-score-card-001")];
  const svgEntry = imageRelationships
    .map((relationship) => resolveRelationship(personSlideEntry, relationship.Target))
    .find((entry) => entry.endsWith(".svg"));
  const slotSvg = svgEntry && entries.includes(svgEntry) ? await readZipText(output, svgEntry) : "";
  const hasSlotPicture = personSlideXml.includes("<p:pic")
    && personSlideXml.includes(slotName)
    && personSlideXml.includes(slotLabelName)
    && personSlideXml.includes("图片槽")
    && slotSvg.includes("<title")
    && slotSvg.includes("可替换人物图片槽")
    && slotSvg.includes("<desc")
    && slotSvg.includes("中性占位图，无真实人物");
  if (typefaceMatches < records.length) throw new Error(`approved typeface appears only ${typefaceMatches} times`);
  if (externalRelationshipCount) throw new Error(`package contains ${externalRelationshipCount} external relationships`);
  if (!hasSlotPicture) throw new Error("person image-slot p:pic, neutral SVG semantics, or visible native label are missing");
  return {
    provenanceNotesVerified,
    typefaceMatches,
    externalRelationshipCount,
    persistedImageSlots: hasSlotPicture ? 1 : 0,
  };
}

export async function buildComponentsDeck(options) {
  const projectRoot = path.resolve(options.projectRoot || PROJECT_ROOT);
  const config = path.resolve(options.config);
  const output = path.resolve(options.output);
  const previewDir = path.resolve(options.previewDir || path.join(path.dirname(output), "previews", "components"));
  const release = validateReleaseConfig(await readJson(config));
  const { FileBlob, Presentation, PresentationFile } = await loadArtifactTool({
    projectRoot,
    workspaceHints: [path.join(projectRoot, "work", "page-templates")],
  });
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slides = [];
  await fs.mkdir(previewDir, { recursive: true });

  for (const [index, record] of release.components.entries()) {
    const modulePath = path.resolve(projectRoot, record.target_module);
    if (!modulePath.startsWith(`${path.join(projectRoot, "components")}${path.sep}`)) {
      throw new Error(`${record.component_id}.target_module escapes components/`);
    }
    const module = await import(pathToFileURL(modulePath).href);
    const renderer = module[record.target_export];
    if (typeof renderer !== "function") {
      throw new Error(`missing renderer export ${record.target_module}#${record.target_export}`);
    }
    const slide = presentation.slides.add();
    slide.background.fill = `#${TOKENS.colors.white}`;
    const result = renderer(slide, {});
    if (result?.componentId !== record.component_id) {
      throw new Error(`${record.target_module}#${record.target_export} returned ${result?.componentId ?? "no componentId"}`);
    }
    if (!Array.isArray(result.objectNames) || result.objectNames.length < 2) {
      throw new Error(`${record.component_id} must return every named native object`);
    }
    const catalogLabelName = addCatalogLabel(slide, record);
    slide.speakerNotes.textFrame.setText(speakerNotes(record));
    slide.speakerNotes.setVisible(true);
    const previewPath = path.join(previewDir, `${record.component_id}.png`);
    const layoutPath = path.join(previewDir, `${record.component_id}.layout.json`);
    await saveBlob(previewPath, await presentation.export({ slide, format: "png", scale: 2 }));
    const layout = await slide.export({ format: "layout" });
    await saveBlob(layoutPath, layout);
    const layoutJson = JSON.parse(await fs.readFile(layoutPath, "utf8"));
    const names = new Set((layoutJson.elements ?? []).map((element) => element.name));
    for (const name of result.objectNames) {
      if (!names.has(name)) throw new Error(`${record.component_id} layout is missing rendered object ${name}`);
    }
    if (!names.has(catalogLabelName)) throw new Error(`${record.component_id} layout is missing ${catalogLabelName}`);
    slides.push({
      slideNumber: index + 1,
      componentId: record.component_id,
      nameZh: record.name_zh,
      category: record.category,
      targetModuleExport: record.target_module_export,
      provenanceLabel: provenanceLabel(record),
      previewPath: path.relative(path.dirname(output), previewPath).replaceAll(path.sep, "/"),
      layoutPath: path.relative(path.dirname(output), layoutPath).replaceAll(path.sep, "/"),
      objectCount: result.objectNames.length + 1,
      catalogLabelName,
      catalogLabelText: catalogLabel(record),
      editability: record.editability,
      compatibility: record.compatibility,
    });
  }

  const contactSheetPath = path.join(previewDir, "contact-sheet.webp");
  await saveBlob(contactSheetPath, await presentation.export({ format: "webp", montage: true, scale: 1 }));
  await fs.mkdir(path.dirname(output), { recursive: true });
  await (await PresentationFile.exportPptx(presentation)).save(output);
  const packageResult = await auditComponentPackage(output, release.components);
  const reopened = await PresentationFile.importPptx(await FileBlob.load(output));
  const artifactReimportSlideCount = slidesOf(reopened).length;
  await fs.rm(`${output}.inspect.ndjson`, { force: true });
  if (artifactReimportSlideCount !== release.components.length) {
    throw new Error(`artifact-tool reimport produced ${artifactReimportSlideCount} slides, expected ${release.components.length}`);
  }
  const manifest = {
    version: release.version,
    slideCount: slides.length,
    artifactReimportSlideCount,
    provenanceNotesVerified: packageResult.provenanceNotesVerified,
    typefaceMatches: packageResult.typefaceMatches,
    externalRelationshipCount: packageResult.externalRelationshipCount,
    persistedImageSlots: packageResult.persistedImageSlots,
    provenanceInSpeakerNotes: true,
    pureArtifactToolExport: true,
    compatibilityLimitations: [ARTIFACT_TOOL_LIMITATION],
    contactSheetPath: path.relative(path.dirname(output), contactSheetPath).replaceAll(path.sep, "/"),
    output: path.basename(output),
    slides,
  };
  await writeJson(path.join(path.dirname(output), "editable-components.manifest.json"), manifest);
  return manifest;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = await buildComponentsDeck({
    config: required(args, "config"),
    output: required(args, "output"),
    previewDir: args["preview-dir"] ? path.resolve(args["preview-dir"]) : undefined,
  });
  console.log(JSON.stringify(manifest, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message || String(error));
    process.exit(1);
  });
}
