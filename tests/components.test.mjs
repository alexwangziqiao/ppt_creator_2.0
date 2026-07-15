import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import {
  addArrow,
  addCard,
  addMetric,
  addPill,
  addTitleBar,
} from "../components/shared/primitives.mjs";
import { TOKENS } from "../components/shared/tokens.mjs";
import { loadYamlFile, parseYamlText } from "./helpers/yaml.mjs";

const TEMPLATE_RECORDS = [
  ["layout-multilayer-architecture-001", "多层能力架构", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 3, "部门整体工作框架"],
  ["layout-dual-flywheel-system-001", "双飞轮运营体系", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 13, "全面打造数字化产品运营体系"],
  ["layout-business-panorama-001", "业务全景地图", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 27, "数字化产品赋能业务实践全景图"],
  ["layout-four-stage-evolution-001", "四阶段演进路径", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 29, "零售客户画像产品形态的演变进程"],
  ["layout-multistage-operating-loop-001", "多阶段运营闭环", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 47, "营销大脑——全域运营，精准触达时机"],
  ["layout-dual-loop-mechanism-001", "双轨闭环机制", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 76, "三类工作机制全面保障全行数据消费"],
  ["layout-performance-scorecard-001", "综合经营成绩页", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 15, "魔数师访问量与用户数据"],
  ["layout-dual-target-charts-001", "双图表目标页", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 18, "“数据先锋”培养计划"],
  ["layout-ranking-group-comparison-001", "排行榜与分组对比", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 25, "数字化产品与人才匹配"],
  ["layout-detail-trend-001", "明细表与趋势曲线", "page-template", "scripts/build_page_templates.mjs", "buildPageTemplate", 71, "产品使用次数和业务结果关联分析"],
];

const COMPONENT_RECORDS = [
  ["frame-titlebar-blue-001", "蓝色标题栏", "frame", "components/shared/primitives.mjs", "addTitleBar", 3, "部门整体工作框架"],
  ["frame-section-divider-001", "章节分隔页", "frame", "components/shared/primitives.mjs", "addSectionDivider", 3, "部门整体工作框架"],
  ["frame-conclusion-strip-001", "结论强调条", "frame", "components/shared/primitives.mjs", "addConclusionStrip", 47, "营销大脑——全域运营，精准触达时机"],
  ["info-number-highlight-001", "数字强调卡", "information", "components/shared/primitives.mjs", "addNumberHighlight", 15, "魔数师访问量与用户数据"],
  ["info-label-pill-001", "信息标签胶囊", "information", "components/shared/primitives.mjs", "addPill", 3, "部门整体工作框架"],
  ["relation-multilayer-foundation-001", "多层能力底座", "architecture", "components/architecture/multilayer.mjs", "renderMultilayerFoundation", 3, "部门整体工作框架"],
  ["relation-capability-flywheel-001", "能力建设飞轮", "architecture", "components/architecture/multilayer.mjs", "renderCapabilityFlywheel", 3, "部门整体工作框架"],
  ["relation-three-layer-architecture-001", "三层能力架构", "architecture", "components/architecture/multilayer.mjs", "renderThreeLayerArchitecture", 3, "部门整体工作框架"],
  ["relation-dual-flywheel-001", "双飞轮运营体系", "architecture", "components/architecture/dual-flywheel.mjs", "renderDualFlywheel", 13, "全面打造数字化产品运营体系"],
  ["relation-value-chain-001", "价值链协同路径", "architecture", "components/architecture/dual-flywheel.mjs", "renderValueChain", 13, "全面打造数字化产品运营体系"],
  ["relation-business-panorama-001", "业务实践全景图", "architecture", "components/architecture/business-panorama.mjs", "renderBusinessPanorama", 27, "数字化产品赋能业务实践全景图"],
  ["relation-four-domain-foundation-001", "四域一底座架构", "architecture", "components/architecture/business-panorama.mjs", "renderFourDomainFoundation", 27, "数字化产品赋能业务实践全景图"],
  ["evolution-four-stage-cards-001", "四阶段演进卡片", "process-evolution", "components/evolution/four-stage.mjs", "renderFourStageCards", 29, "零售客户画像产品形态的演变进程"],
  ["evolution-progress-arrow-001", "阶段推进箭头", "process-evolution", "components/evolution/four-stage.mjs", "renderProgressArrow", 29, "零售客户画像产品形态的演变进程"],
  ["process-four-stage-loop-001", "四阶段运营闭环", "process-evolution", "components/evolution/operating-loop.mjs", "renderFourStageLoop", 47, "营销大脑——全域运营，精准触达时机"],
  ["process-result-strip-001", "运营结果条", "process-evolution", "components/evolution/operating-loop.mjs", "renderResultStrip", 47, "营销大脑——全域运营，精准触达时机"],
  ["process-dual-loop-001", "双轨工作闭环", "process-evolution", "components/evolution/dual-loop.mjs", "renderDualLoop", 76, "三类工作机制全面保障全行数据消费"],
  ["process-loop-node-ring-001", "环形节点路径", "process-evolution", "components/evolution/dual-loop.mjs", "renderLoopNodeRing", 76, "三类工作机制全面保障全行数据消费"],
  ["data-kpi-row-001", "经营指标行", "data-operations", "components/data/performance-scorecard.mjs", "renderKpiRow", 15, "魔数师访问量与用户数据"],
  ["data-year-over-year-001", "同比对比指标", "data-operations", "components/data/performance-scorecard.mjs", "renderYearOverYear", 15, "魔数师访问量与用户数据"],
  ["data-ranking-table-001", "经营排行榜", "data-operations", "components/data/performance-scorecard.mjs", "renderRankingTable", 15, "魔数师访问量与用户数据"],
  ["data-person-score-card-001", "人员成绩卡", "data-operations", "components/data/performance-scorecard.mjs", "renderPersonScoreCard", 15, "魔数师访问量与用户数据"],
  ["data-dual-stacked-bar-001", "双堆叠柱状图", "data-operations", "components/data/target-charts.mjs", "renderDualStackedBar", 18, "“数据先锋”培养计划"],
  ["data-three-year-target-001", "三年目标路径", "data-operations", "components/data/target-charts.mjs", "renderThreeYearTarget", 18, "“数据先锋”培养计划"],
  ["data-ranking-chart-split-001", "排行与图表分栏", "data-operations", "components/data/ranking-comparison.mjs", "renderRankingChartSplit", 25, "数字化产品与人才匹配"],
  ["data-grouped-bar-001", "分组柱状图", "data-operations", "components/data/ranking-comparison.mjs", "renderGroupedBar", 25, "数字化产品与人才匹配"],
  ["data-detail-table-001", "经营明细表", "data-operations", "components/data/detail-trend.mjs", "renderDetailTable", 71, "产品使用次数和业务结果关联分析"],
  ["data-dual-trend-001", "双序列趋势曲线", "data-operations", "components/data/detail-trend.mjs", "renderDualTrend", 71, "产品使用次数和业务结果关联分析"],
];

const APPROVED_COMPONENT_CATEGORIES = new Set([
  "frame",
  "information",
  "architecture",
  "process-evolution",
  "data-operations",
]);

const SOURCE_DECK_TITLE = "数据消费驱动业务增长——数智化产品赋能全行业务实践";
const SOURCE_FILENAME = "数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx";

function assertNonEmptyString(value, label) {
  assert.equal(typeof value, "string", `${label} must be a string`);
  assert.ok(value.length > 0, `${label} must not be empty`);
}

function assertReleaseRecord(record, idKey) {
  assertNonEmptyString(record[idKey], idKey);
  assertNonEmptyString(record.name_zh, `${record[idKey]}.name_zh`);
  assertNonEmptyString(record.category, `${record[idKey]}.category`);
  assertNonEmptyString(record.source_deck_title, `${record[idKey]}.source_deck_title`);
  assertNonEmptyString(record.source_filename, `${record[idKey]}.source_filename`);
  assertNonEmptyString(record.source_slide_title, `${record[idKey]}.source_slide_title`);
  assertNonEmptyString(record.target_module, `${record[idKey]}.target_module`);
  assertNonEmptyString(record.target_export, `${record[idKey]}.target_export`);
  assertNonEmptyString(record.target_module_export, `${record[idKey]}.target_module_export`);
  assert.equal(record.source_deck_title, SOURCE_DECK_TITLE);
  assert.equal(record.source_filename, SOURCE_FILENAME);
  assert.match(record.source_file_hash, /^[a-f0-9]{64}$/);
  assert.equal(typeof record.import_batch, "string");
  assert.ok(Number.isInteger(record.source_slide_number));
  assert.ok(record.source_slide_number > 0);
  assert.ok(Number.isInteger(record.recommended_item_count));
  assert.ok(record.recommended_item_count > 0);
  assert.ok(Array.isArray(record.keywords));
  assert.ok(record.keywords.length > 0);
  assert.ok(record.keywords.every((value) => typeof value === "string" && value.length > 0));
  assert.ok(Array.isArray(record.replaceable_fields));
  assert.ok(record.replaceable_fields.length > 0);
  assert.ok(
    record.replaceable_fields.every(
      (value) => typeof value === "string" && value.length > 0,
    ),
  );
  assert.equal(
    record.target_module_export,
    `${record.target_module}#${record.target_export}`,
  );
}

function lockedRecord(record, idKey) {
  return [
    record[idKey],
    record.name_zh,
    record.category,
    record.target_module,
    record.target_export,
    record.target_module_export,
    record.source_slide_number,
    record.source_slide_title,
  ];
}

function expectedLockedRecord([
  id,
  name,
  category,
  targetModule,
  targetExport,
  sourceSlideNumber,
  sourceSlideTitle,
]) {
  return [
    id,
    name,
    category,
    targetModule,
    targetExport,
    `${targetModule}#${targetExport}`,
    sourceSlideNumber,
    sourceSlideTitle,
  ];
}

test("JSON/YAML-subset loader preserves concrete JSON SyntaxError failures", () => {
  assert.throws(
    () => parseYamlText('{"templates":[{"template_id":"broken",}]}'),
    (error) => {
      assert.ok(error instanceof SyntaxError);
      assert.match(error.message, /JSON|position|line|column/i);
      return true;
    },
  );
});

test("configuration files use portable JSON syntax within YAML 1.2", async () => {
  for (const path of ["config/first-release.yaml", "config/genericize-rules.yaml"]) {
    const text = await readFile(path, "utf8");
    assert.doesNotThrow(() => JSON.parse(text), `${path} must be valid JSON syntax`);
  }
});

test("first release parses as YAML and locks exact template identities", async () => {
  const manifest = await loadYamlFile("config/first-release.yaml");
  assert.equal(manifest.version, "0.1.0");
  assert.equal(manifest.templates.length, 10);
  assert.deepEqual(
    manifest.templates.map((record) => lockedRecord(record, "template_id")),
    TEMPLATE_RECORDS.map(expectedLockedRecord),
  );
});

test("first release locks exact component identities and provenance", async () => {
  const manifest = await loadYamlFile("config/first-release.yaml");
  assert.equal(manifest.components.length, 28);
  assert.deepEqual(
    manifest.components.map((record) => lockedRecord(record, "component_id")),
    COMPONENT_RECORDS.map(expectedLockedRecord),
  );
  assert.ok(
    manifest.components.every((record) =>
      APPROVED_COMPONENT_CATEGORIES.has(record.category),
    ),
  );
});

test("every parsed release record has strict authoring and provenance semantics", async () => {
  const manifest = await loadYamlFile("config/first-release.yaml");
  const allRecords = [...manifest.templates, ...manifest.components];
  for (const record of manifest.templates) assertReleaseRecord(record, "template_id");
  for (const record of manifest.components) assertReleaseRecord(record, "component_id");

  const allIds = allRecords.map(
    (record) => record.template_id ?? record.component_id,
  );
  assert.equal(new Set(allIds).size, allIds.length);
});

test("genericization policy parses as the exact approved rule object", async () => {
  const rules = await loadYamlFile("config/genericize-rules.yaml");
  assert.deepEqual(rules, {
    remove_text_patterns: ["南京银行", "徐小锋", "数据消费驱动业务增长"],
    remove_top_right_brand_zone: true,
    replace_portraits_with: "image-slot",
    replace_business_values_with: "example-data",
    optional_logo_slot: true,
  });
});

test("tokens expose the exact approved debranded design system", () => {
  assert.deepEqual(TOKENS.slide, { width: 1280, height: 720 });
  assert.deepEqual(TOKENS.colors, {
    primary: "006EFF",
    secondary: "197ED9",
    darkBlue: "0048BF",
    accent: "ED7D31",
    cyan: "00CCE2",
    text: "2E2E38",
    mutedText: "697386",
    white: "FFFFFF",
    background: "F5F8FC",
    lightBlue: "EAF3FF",
    border: "D8E2F0",
  });
  assert.equal(TOKENS.typeface, "微软雅黑");
  assert.deepEqual(TOKENS.fontSizes, {
    deckTitle: 50,
    title: 35,
    subtitle: 24,
    body: 16,
    caption: 14,
    metric: 40,
    minimum: 16,
  });
  assert.equal(TOKENS.titleSize, 35);
  assert.equal(TOKENS.bodySize, 16);
  assert.deepEqual(TOKENS.margins, {
    left: 72,
    right: 72,
    top: 56,
    bottom: 56,
    gutter: 24,
  });
  assert.deepEqual(TOKENS.radii, {
    small: 6,
    medium: 12,
    large: 20,
    pill: 999,
  });
  assert.deepEqual(TOKENS.lineWidths, {
    hairline: 1,
    regular: 2,
    strong: 4,
  });
});

function makeRecordingSlide() {
  const created = [];
  return {
    created,
    shapes: {
      add(config) {
        let value = "";
        const text = { style: {} };
        const shape = {
          config,
          get text() {
            return text;
          },
          set text(next) {
            value = next;
          },
          get textValue() {
            return value;
          },
        };
        created.push(shape);
        return shape;
      },
    },
  };
}

test("every shared primitive explicitly assigns the approved typeface", () => {
  const slide = makeRecordingSlide();
  addTitleBar(slide, { title: "标题" });
  addPill(slide, { text: "标签" });
  addArrow(slide, { text: "推进" });
  addMetric(slide, { label: "指标", value: "100" });
  addCard(slide, { title: "卡片", body: "说明" });

  const textShapes = slide.created.filter((shape) => shape.textValue !== "");
  assert.ok(textShapes.length >= 7);
  assert.ok(
    textShapes.every((shape) => shape.text.style.typeface === TOKENS.typeface),
    "each text-bearing primitive shape must set text.style.typeface",
  );
});

const ARCHITECTURE_AND_BASE_IDS = new Set([
  "frame-titlebar-blue-001",
  "frame-section-divider-001",
  "frame-conclusion-strip-001",
  "info-number-highlight-001",
  "info-label-pill-001",
  "relation-multilayer-foundation-001",
  "relation-capability-flywheel-001",
  "relation-three-layer-architecture-001",
  "relation-dual-flywheel-001",
  "relation-value-chain-001",
  "relation-business-panorama-001",
  "relation-four-domain-foundation-001",
]);

async function loadArtifactTool() {
  if (process.env.ARTIFACT_TOOL_MODULE) {
    return import(pathToFileURL(path.resolve(process.env.ARTIFACT_TOOL_MODULE)).href);
  }
  const runtimeRequire = createRequire(path.resolve("work/page-templates/package.json"));
  return import(pathToFileURL(runtimeRequire.resolve("@oai/artifact-tool")).href);
}

function assertBoundsInsideSlide(layout, componentId) {
  const elements = Array.isArray(layout.elements) ? layout.elements : [];
  assert.ok(elements.length >= 2, `${componentId} must export at least two layout elements`);
  for (const element of elements) {
    const [left, top, width, height] = element.bbox ?? [];
    assert.ok([left, top, width, height].every(Number.isFinite), `${element.name} needs a finite bbox`);
    assert.ok(left >= 0 && top >= 0, `${element.name} begins outside the slide`);
    assert.ok(width >= 0 && height >= 0, `${element.name} has negative dimensions`);
    assert.ok(left + width <= TOKENS.slide.width + 0.5, `${element.name} overflows horizontally`);
    assert.ok(top + height <= TOKENS.slide.height + 0.5, `${element.name} overflows vertically`);
    if (element.text) {
      assert.equal(element.resolvedTextStyle?.typeface, TOKENS.typeface, `${element.name} must use the approved typeface`);
    }
  }
}

test("architecture and base manifest renderers create named native objects inside a blank 1280x720 slide", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => ARCHITECTURE_AND_BASE_IDS.has(record.component_id));
  assert.equal(records.length, 12);

  const qaDir = path.resolve("work/qa/architecture-components");
  await mkdir(qaDir, { recursive: true });
  for (const record of records) {
    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    assert.equal(typeof module[record.target_export], "function", `${record.target_module}#${record.target_export}`);

    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    slide.background.fill = "#FFFFFF";
    const result = module[record.target_export](slide, {});
    assert.equal(result.componentId, record.component_id);
    assert.ok(result.objectNames.length >= 2);
    assert.ok(result.objectNames.every((name) => typeof name === "string"));
    assert.equal(new Set(result.objectNames).size, result.objectNames.length);
    assert.ok(result.objectNames.every((name) => name.startsWith(`component:${record.component_id}:`)));

    const png = await presentation.export({ slide, format: "png", scale: 1 });
    await writeFile(path.join(qaDir, `${record.component_id}.png`), new Uint8Array(await png.arrayBuffer()));
    const layoutBlob = await slide.export({ format: "layout" });
    const layoutText = await layoutBlob.text();
    await writeFile(path.join(qaDir, `${record.component_id}.layout.json`), layoutText, "utf8");
    const layout = JSON.parse(layoutText);
    assertBoundsInsideSlide(layout, record.component_id);
    assert.deepEqual(
      layout.elements.map((element) => element.name).sort(),
      [...result.objectNames].sort(),
      `${record.component_id} must name and return every native object`,
    );
    if (record.category === "architecture") {
      const connectors = layout.elements.filter((element) => element.name.includes(":connector:"));
      const nodes = layout.elements.filter((element) => element.name.includes(":node:"));
      if (connectors.length && nodes.length) {
        assert.ok(
          Math.max(...connectors.map((element) => element.order)) < Math.min(...nodes.map((element) => element.order)),
          `${record.component_id} connectors must be authored before nodes`,
        );
      }
    }
  }
});

test("architecture renderers honor labels, color overrides, and optional logo slots", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderBusinessPanorama } = await import("../components/architecture/business-panorama.mjs");
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = presentation.slides.add();
  const labels = ["增长域", "服务域", "风控域", "协同域"];
  const result = renderBusinessPanorama(slide, {
    labels,
    colors: { primary: "663399" },
    logoSlot: true,
  });
  const layout = JSON.parse(await (await slide.export({ format: "layout" })).text());
  const text = layout.elements.map((element) => element.text ?? "").join("|");
  assert.ok(labels.every((label) => text.includes(label)));
  assert.ok(layout.elements.some((element) => element.fillColor === "#663399"));
  assert.ok(result.objectNames.includes("component:relation-business-panorama-001:logo-slot"));
});
