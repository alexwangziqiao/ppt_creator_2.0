import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
  ["frame-titlebar-blue-001", "蓝色标题栏", "frame", "components/shared/primitives.mjs", "renderTitleBar", 3, "部门整体工作框架"],
  ["frame-section-divider-001", "章节分隔页", "frame", "components/shared/primitives.mjs", "renderSectionDivider", 3, "部门整体工作框架"],
  ["frame-conclusion-strip-001", "结论强调条", "frame", "components/shared/primitives.mjs", "renderConclusionStrip", 47, "营销大脑——全域运营，精准触达时机"],
  ["info-number-highlight-001", "数字强调卡", "information", "components/shared/primitives.mjs", "renderNumberHighlight", 15, "魔数师访问量与用户数据"],
  ["info-label-pill-001", "信息标签胶囊", "information", "components/shared/primitives.mjs", "renderLabelPill", 3, "部门整体工作框架"],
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

test("shared title and pill helpers preserve their Task 5 shape facade contract", async () => {
  const { Presentation } = await loadArtifactTool();
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = presentation.slides.add();
  const title = addTitleBar(slide, { title: "兼容标题", name: "legacy:title" });
  const pill = addPill(slide, { text: "兼容标签", name: "legacy:pill" });

  assert.equal(title.name, "legacy:title");
  assert.equal(pill.name, "legacy:pill");
  assert.ok(title.text, "title helper must return the primary shape text facade");
  assert.ok(pill.text, "pill helper must return the primary shape text facade");
  assert.ok(title.position ?? title.frame, "title helper must expose shape geometry");
  assert.ok(pill.position ?? pill.frame, "pill helper must expose shape geometry");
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

const PROCESS_AND_EVOLUTION_IDS = new Set([
  "evolution-four-stage-cards-001",
  "evolution-progress-arrow-001",
  "process-four-stage-loop-001",
  "process-result-strip-001",
  "process-dual-loop-001",
  "process-loop-node-ring-001",
]);

const DATA_AND_OPERATING_IDS = new Set([
  "data-kpi-row-001",
  "data-year-over-year-001",
  "data-ranking-table-001",
  "data-person-score-card-001",
  "data-dual-stacked-bar-001",
  "data-three-year-target-001",
  "data-ranking-chart-split-001",
  "data-grouped-bar-001",
  "data-detail-table-001",
  "data-dual-trend-001",
]);

const MANIFEST_FIELD_OPTION_KEYS = Object.freeze({
  title: "title",
  "fill-color": "fill",
  logo: "logoSlot",
  "section-number": "sectionNumber",
  "section-title": "title",
  "conclusion-text": "text",
  value: "value",
  unit: "unit",
  label: "label",
  "accent-color": "accent",
  "layer-labels": "layerLabels",
  "foundation-label": "foundationLabel",
  colors: "colors",
  "node-labels": "nodeLabels",
  "center-label": "centerLabel",
  "item-labels": "itemLabels",
  "left-nodes": "leftNodes",
  "right-nodes": "rightNodes",
  "center-labels": "centerLabels",
  "stage-labels": "stageLabels",
  descriptions: "descriptions",
  "domain-labels": "domainLabels",
  "capability-items": "capabilityItems",
  "stage-titles": "stageTitles",
  "stage-descriptions": "stageDescriptions",
  "stage-icons": "stageIcons",
  "progress-label": "progressLabel",
  "node-details": "nodeDetails",
  "result-labels": "resultLabels",
  "result-values": "resultValues",
  "upper-nodes": "upperNodes",
  "lower-nodes": "lowerNodes",
  "loop-labels": "loopLabels",
  metrics: "metrics",
  values: "values",
  units: "units",
  "comparison-basis": "comparisonBasis",
  categories: "categories",
  "current-values": "currentValues",
  "comparison-values": "comparisonValues",
  "rank-labels": "rankLabels",
  names: "names",
  "image-slot": "imageSlot",
  name: "name",
  role: "role",
  series: "series",
  years: "years",
  "target-values": "targetValues",
  annotations: "annotations",
  "rank-data": "rankData",
  "chart-data": "chartData",
  columns: "columns",
  rows: "rows",
});

const RENDERER_OPTION_CASES = {
  "frame-titlebar-blue-001": {
    options: { title: "合同标题甲", fill: "A10000", logoSlot: true },
    expected: { title: { text: "合同标题甲" }, "fill-color": { fill: "#A10000" }, logo: { name: ":logo-slot" } },
  },
  "frame-section-divider-001": {
    options: { sectionNumber: "S-02", title: "合同章节乙", fill: "A20000", logoSlot: true },
    expected: { "section-number": { text: "S-02" }, "section-title": { text: "合同章节乙" }, "fill-color": { fill: "#A20000" }, logo: { name: ":logo-slot" } },
  },
  "frame-conclusion-strip-001": {
    options: { text: "合同结论丙", fill: "A30000" },
    expected: { "conclusion-text": { text: "合同结论丙" }, "fill-color": { fill: "#A30000" } },
  },
  "info-number-highlight-001": {
    options: { value: "314", unit: "亿元", label: "合同指标丁", accent: "A40000" },
    expected: { value: { text: "314" }, unit: { text: "亿元" }, label: { text: "合同指标丁" }, "accent-color": { fill: "#A40000" } },
  },
  "info-label-pill-001": {
    options: { label: "合同标签戊", fill: "A50000" },
    expected: { label: { text: "合同标签戊" }, "fill-color": { fill: "#A50000" } },
  },
  "relation-multilayer-foundation-001": {
    options: { layerLabels: ["合同层一", "合同层二", "合同层三"], foundationLabel: "合同底座己", colors: { primary: "A60000" }, logoSlot: true },
    expected: { "layer-labels": { text: ["合同层一", "合同层二", "合同层三"] }, "foundation-label": { text: "合同底座己" }, colors: { fill: "#A60000" }, logo: { name: ":logo-slot" } },
  },
  "relation-capability-flywheel-001": {
    options: { nodeLabels: ["合同节点一", "合同节点二", "合同节点三", "合同节点四"], centerLabel: "合同中心庚", colors: { primary: "A70000" } },
    expected: { "node-labels": { text: ["合同节点一", "合同节点二", "合同节点三", "合同节点四"] }, "center-label": { text: "合同中心庚" }, colors: { fill: "#A70000" } },
  },
  "relation-three-layer-architecture-001": {
    options: { layerLabels: ["合同应用层", "合同服务层", "合同基础层"], itemLabels: ["甲一", "甲二", "甲三", "乙一", "乙二", "乙三", "丙一", "丙二", "丙三"], colors: { primary: "A80000" } },
    expected: { "layer-labels": { text: ["合同应用层", "合同服务层", "合同基础层"] }, "item-labels": { text: ["甲一", "乙二", "丙三"] }, colors: { fill: "#A80000" } },
  },
  "relation-dual-flywheel-001": {
    options: { leftNodes: ["左一", "左二", "左三", "左四"], rightNodes: ["右一", "右二", "右三", "右四"], centerLabels: ["左中心辛", "右中心辛"], colors: { primary: "A90000" } },
    expected: { "left-nodes": { text: ["左一", "左四"] }, "right-nodes": { text: ["右一", "右四"] }, "center-labels": { text: ["左中心辛", "右中心辛"] }, colors: { fill: "#A90000" } },
  },
  "relation-value-chain-001": {
    options: { stageLabels: ["阶段一", "阶段二", "阶段三", "阶段四", "阶段五"], descriptions: ["描述一", "描述二", "描述三", "描述四", "描述五"], colors: { primary: "AA0000" } },
    expected: { "stage-labels": { text: ["阶段一", "阶段五"] }, descriptions: { text: ["描述一", "描述五"] }, colors: { fill: "#AA0000" } },
  },
  "relation-business-panorama-001": {
    options: { domainLabels: ["合同域一", "合同域二", "合同域三", "合同域四"], capabilityItems: [["域一能一", "域一能二"], ["域二能一"], ["域三能一"], ["域四能一"]], foundationLabel: "合同全景底座壬", logoSlot: true },
    expected: { "domain-labels": { text: ["合同域一", "合同域四"] }, "capability-items": { text: ["域一能二", "域四能一"] }, "foundation-label": { text: "合同全景底座壬" }, logo: { name: ":logo-slot" } },
  },
  "relation-four-domain-foundation-001": {
    options: { domainLabels: ["甲域", "乙域", "丙域", "丁域"], foundationLabel: "合同四域底座癸", colors: { primary: "AB0000" } },
    expected: { "domain-labels": { text: ["甲域", "丁域"] }, "foundation-label": { text: "合同四域底座癸" }, colors: { fill: "#AB0000" } },
  },
};

const PROCESS_RENDERER_OPTION_CASES = {
  "evolution-four-stage-cards-001": {
    options: {
      stageTitles: ["识别机会", "形成洞察", "配置策略", "持续优化"],
      stageDescriptions: ["明确经营问题", "聚合多源信息", "匹配行动方案", "沉淀复盘经验"],
      stageIcons: ["机", "察", "策", "优"],
      colors: { primary: "B10000" },
    },
    expected: {
      "stage-titles": { text: ["识别机会", "持续优化"] },
      "stage-descriptions": { text: ["明确经营问题", "沉淀复盘经验"] },
      "stage-icons": { text: ["机", "优"] },
      colors: { fill: "#B10000" },
    },
  },
  "evolution-progress-arrow-001": {
    options: {
      stageLabels: ["起步", "成长", "成熟", "跃迁"],
      progressLabel: "能力逐级演进",
      colors: { primary: "B20000" },
    },
    expected: {
      "stage-labels": { text: ["起步", "跃迁"] },
      "progress-label": { text: "能力逐级演进" },
      colors: { fill: "#B20000" },
    },
  },
  "process-four-stage-loop-001": {
    options: {
      stageLabels: ["感知", "分析", "决策", "执行"],
      nodeDetails: ["捕捉信号", "形成判断", "选择动作", "精准触达"],
      colors: { primary: "B30000" },
    },
    expected: {
      "stage-labels": { text: ["感知", "执行"] },
      "node-details": { text: ["捕捉信号", "精准触达"] },
      colors: { fill: "#B30000" },
    },
  },
  "process-result-strip-001": {
    options: {
      resultLabels: ["覆盖", "响应", "转化"],
      resultValues: ["85%", "72%", "36%"],
      colors: { primary: "B40000" },
    },
    expected: {
      "result-labels": { text: ["覆盖", "转化"] },
      "result-values": { text: ["85%", "36%"] },
      colors: { fill: "#B40000" },
    },
  },
  "process-dual-loop-001": {
    options: {
      upperNodes: ["感知", "分析", "决策", "执行"],
      lowerNodes: ["反馈", "学习", "优化", "复盘"],
      loopLabels: ["经营闭环", "能力闭环"],
      colors: { primary: "B50000" },
    },
    expected: {
      "upper-nodes": { text: ["感知", "执行"] },
      "lower-nodes": { text: ["反馈", "复盘"] },
      "loop-labels": { text: ["经营闭环", "能力闭环"] },
      colors: { fill: "#B50000" },
    },
  },
  "process-loop-node-ring-001": {
    options: {
      nodeLabels: ["规划", "执行", "评估", "改进"],
      centerLabel: "持续运营",
      colors: { primary: "B60000" },
    },
    expected: {
      "node-labels": { text: ["规划", "改进"] },
      "center-label": { text: "持续运营" },
      colors: { fill: "#B60000" },
    },
  },
};

const DATA_RENDERER_OPTION_CASES = {
  "data-kpi-row-001": {
    options: {
      metrics: ["新增客户", "活跃客户", "触达次数", "转化客户"],
      values: [1201, 2302, 3403, 4504],
      units: ["户", "户", "次", "户"],
      comparisonBasis: "合同口径：上年同期",
    },
    markers: ["新增客户", "4504", "合同口径：上年同期"],
  },
  "data-year-over-year-001": {
    options: {
      categories: ["客户规模", "访问次数", "业务转化"],
      currentValues: [5101, 6202, 7303],
      comparisonValues: [4101, 5202, 6303],
      units: ["户", "次", "户"],
    },
    markers: ["客户规模", "5101", "4101", "单位：户 / 次 / 户"],
  },
  "data-ranking-table-001": {
    options: {
      rankLabels: ["甲", "乙", "丙", "丁", "戊"],
      names: ["区域一", "区域二", "区域三", "区域四", "区域五"],
      values: [8101, 8202, 8303, 8404, 8505],
      units: ["户", "户", "户", "户", "户"],
    },
    markers: ["甲", "区域五", "8505 户"],
  },
  "data-person-score-card-001": {
    options: {
      imageSlot: { alt: "合同人物图片占位符", prompt: "替换为通用人物图片" },
      name: "示例员工",
      role: "客户经营岗位",
      metrics: [
        { label: "服务客户", value: 9101, unit: "户" },
        { label: "触达次数", value: 9202, unit: "次" },
        { label: "转化客户", value: 9303, unit: "户" },
      ],
    },
    markers: ["合同人物图片占位符", "示例员工", "客户经营岗位", "9303"],
  },
  "data-dual-stacked-bar-001": {
    options: {
      categories: ["第一阶段", "第二阶段", "第三阶段"],
      series: ["基础目标", "进阶目标"],
      values: [[1011, 1022, 1033], [2011, 2022, 2033]],
      units: ["人", "人", "人"],
    },
    markers: ["第一阶段", "基础目标", "2033", "单位：人"],
  },
  "data-three-year-target-001": {
    options: {
      years: ["甲年", "乙年", "丙年"],
      targetValues: [3011, 3022, 3033],
      units: ["人", "人", "人"],
      annotations: ["完成基础覆盖", "扩大骨干规模", "形成持续梯队"],
    },
    markers: ["甲年", "3033", "形成持续梯队", "单位：人"],
  },
  "data-ranking-chart-split-001": {
    options: {
      rankData: [
        { name: "团队一", value: 4011 },
        { name: "团队二", value: 4022 },
        { name: "团队三", value: 4033 },
        { name: "团队四", value: 4044 },
        { name: "团队五", value: 4055 },
      ],
      chartData: [5011, 5022, 5033, 5044, 5055],
      categories: ["区域一", "区域二", "区域三", "区域四", "区域五"],
      units: ["户", "户", "户", "户", "户"],
    },
    markers: ["团队一", "4055 户", "区域五", "5055"],
  },
  "data-grouped-bar-001": {
    options: {
      categories: ["区域一", "区域二", "区域三"],
      series: ["本期", "对比期"],
      values: [[168, 234, 292], [117, 133, 114]],
      units: ["户", "户", "户"],
    },
    markers: ["区域一", "本期", "292", "对比期", "114", "单位：户"],
  },
  "data-detail-table-001": {
    options: {
      columns: ["区域", "使用次数", "新增客户", "转化率"],
      rows: ["区域一", "区域二", "区域三", "区域四", "区域五"],
      values: [
        [6101, 7101, 11],
        [6202, 7202, 12],
        [6303, 7303, 13],
        [6404, 7404, 14],
        [6505, 7505, 15],
      ],
      units: ["次", "户", "%"],
    },
    markers: ["使用次数", "区域五", "6505 次", "15 %"],
  },
  "data-dual-trend-001": {
    options: {
      categories: ["一月", "二月", "三月", "四月", "五月", "六月"],
      series: ["产品使用", "业务结果"],
      values: [[1101, 1102, 1103, 1104, 1105, 1106], [2101, 2102, 2103, 2104, 2105, 2106]],
      units: ["次", "次", "次", "次", "次", "次"],
    },
    markers: ["一月", "六月", "产品使用", "1106", "业务结果", "2106", "单位：次"],
  },
};

async function loadArtifactTool() {
  const { loadArtifactTool: loadResolvedArtifactTool } = await import("../scripts/resolve_artifact_tool.mjs");
  return loadResolvedArtifactTool();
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
    if (element.text && element.kind !== "table") {
      assert.equal(element.resolvedTextStyle?.typeface, TOKENS.typeface, `${element.name} must use the approved typeface`);
      const lines = element.textLayout?.lines ?? [];
      assert.equal(lines.length, element.textLayout?.lineCount, `${element.name} must expose every rendered line`);
      const fontSize = element.resolvedFontSize ?? element.resolvedTextStyle?.fontSize;
      const insets = element.resolvedTextStyle?.insets ?? {};
      const availableWidth = width - (insets.left ?? 0) - (insets.right ?? 0);
      const availableHeight = height - (insets.top ?? 0) - (insets.bottom ?? 0);
      const renderedHeight = lines.length * fontSize * 1.05;
      assert.ok(renderedHeight <= availableHeight + 1, `${element.name} rendered lines overflow vertically`);
      for (const line of lines) {
        const estimatedWidth = [...line.text].reduce(
          (sum, character) => sum + fontSize * (/\p{Script=Han}/u.test(character) ? 1 : /\s/u.test(character) ? 0.33 : 0.58),
          0,
        );
        assert.ok(estimatedWidth <= availableWidth * 1.08 + 1, `${element.name} rendered line overflows horizontally`);
      }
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

test("all twelve renderers map every hyphenated manifest field to a tested camelCase option", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => ARCHITECTURE_AND_BASE_IDS.has(record.component_id));
  assert.equal(Object.keys(RENDERER_OPTION_CASES).length, 12);

  for (const record of records) {
    const testCase = RENDERER_OPTION_CASES[record.component_id];
    assert.ok(testCase, `missing option contract case for ${record.component_id}`);
    assert.deepEqual(Object.keys(testCase.expected).sort(), [...record.replaceable_fields].sort());
    for (const field of record.replaceable_fields) {
      const optionKey = MANIFEST_FIELD_OPTION_KEYS[field];
      assert.ok(optionKey, `manifest field ${field} has no explicit camelCase mapping`);
      assert.ok(Object.hasOwn(testCase.options, optionKey), `${record.component_id}.${field} must set options.${optionKey}`);
    }

    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    const result = module[record.target_export](slide, testCase.options);
    assert.equal(result.componentId, record.component_id);
    const layout = JSON.parse(await (await slide.export({ format: "layout" })).text());
    assertBoundsInsideSlide(layout, record.component_id);
    const visibleText = layout.elements.map((element) => element.text ?? "").join("|");
    for (const [field, expectation] of Object.entries(testCase.expected)) {
      for (const textValue of [expectation.text].flat().filter(Boolean)) {
        assert.ok(visibleText.includes(textValue), `${record.component_id}.${field} ignored ${textValue}`);
      }
      if (expectation.fill) {
        assert.ok(layout.elements.some((element) => element.fillColor === expectation.fill), `${record.component_id}.${field} ignored ${expectation.fill}`);
      }
      if (expectation.name) {
        assert.ok(result.objectNames.some((name) => name.includes(expectation.name)), `${record.component_id}.${field} ignored ${expectation.name}`);
      }
    }
  }
});

test("process renderers reject invalid stage counts and unsafe one-line headings", async () => {
  const { Presentation } = await loadArtifactTool();
  const {
    renderFourStageCards,
    renderProgressArrow,
  } = await import("../components/evolution/four-stage.mjs");
  const {
    renderFourStageLoop,
    renderResultStrip,
  } = await import("../components/evolution/operating-loop.mjs");
  const {
    renderDualLoop,
    renderLoopNodeRing,
  } = await import("../components/evolution/dual-loop.mjs");
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = () => presentation.slides.add();

  function assertRejectsCounts(renderer, optionKey, validItems, invalidCounts, exactCount) {
    for (const count of invalidCounts) {
      assert.throws(
        () => renderer(slide(), { [optionKey]: validItems.slice(0, count) }),
        new RegExp(`exactly ${exactCount}`),
        `${renderer.name} must reject ${optionKey} length ${count}`,
      );
    }
  }

  const fiveStages = ["一", "二", "三", "四", "五"];
  assertRejectsCounts(renderFourStageCards, "stageTitles", fiveStages, [2, 3, 5], 4);
  assertRejectsCounts(
    renderFourStageCards,
    "stageDescriptions",
    ["说明一", "说明二", "说明三", "说明四", "说明五"],
    [3, 5],
    4,
  );
  assertRejectsCounts(
    renderFourStageCards,
    "stageIcons",
    ["一", "二", "三", "四", "五"],
    [3, 5],
    4,
  );
  assertRejectsCounts(renderProgressArrow, "stageLabels", fiveStages, [2, 3, 5], 4);
  assertRejectsCounts(renderFourStageLoop, "stageLabels", fiveStages, [2, 3, 5], 4);
  assertRejectsCounts(
    renderFourStageLoop,
    "nodeDetails",
    ["详情一", "详情二", "详情三", "详情四", "详情五"],
    [3, 5],
    4,
  );
  assertRejectsCounts(renderLoopNodeRing, "nodeLabels", fiveStages, [2, 3, 5], 4);

  const validUpper = ["感知", "分析", "决策", "执行"];
  const validLower = ["反馈", "学习", "优化", "复盘"];
  for (const count of [3, 5]) {
    assert.throws(
      () => renderDualLoop(slide(), {
        upperNodes: [...validUpper, "协同"].slice(0, count),
        lowerNodes: validLower,
      }),
      /upper.*exactly 4/,
    );
    assert.throws(
      () => renderDualLoop(slide(), {
        upperNodes: validUpper,
        lowerNodes: [...validLower, "沉淀"].slice(0, count),
      }),
      /lower.*exactly 4/,
    );
  }
  for (const count of [1, 3]) {
    assert.throws(
      () => renderDualLoop(slide(), {
        upperNodes: validUpper,
        lowerNodes: validLower,
        loopLabels: ["经营闭环", "能力闭环", "协同闭环"].slice(0, count),
      }),
      /loopLabels.*exactly 2/,
    );
  }

  const resultLabels = ["覆盖", "响应", "转化", "沉淀"];
  const resultValues = ["85%", "72%", "36%", "24%"];
  for (const count of [2, 4]) {
    assert.throws(
      () => renderResultStrip(slide(), {
        resultLabels: resultLabels.slice(0, count),
        resultValues: resultValues.slice(0, 3),
      }),
      /resultLabels.*exactly 3/,
    );
    assert.throws(
      () => renderResultStrip(slide(), {
        resultLabels: resultLabels.slice(0, 3),
        resultValues: resultValues.slice(0, count),
      }),
      /resultValues.*exactly 3/,
    );
  }

  assert.throws(
    () => renderFourStageCards(slide(), {
      stageTitles: ["这是一段明显无法在阶段标题框中保持单行显示的超长标题", "二", "三", "四"],
    }),
    /single line/,
  );
  assert.throws(
    () => renderFourStageCards(slide(), {
      stageTitles: ["一", "二", "三", "四"],
      titleFontSize: TOKENS.fontSizes.minimum - 1,
    }),
    /minimum font size/,
  );
  assert.throws(
    () => renderFourStageCards(slide(), {
      stageIcons: ["这是一段无法作为单行图标显示的超长文字", "察", "策", "优"],
    }),
    /single line/,
  );
  assert.throws(
    () => renderLoopNodeRing(slide(), {
      centerLabel: "这是一段无法在环形中心保持单行显示的超长文字内容",
    }),
    /single line/,
  );

  const result = renderDualLoop(slide(), {
    upper: validUpper,
    lower: validLower,
  });
  assert.equal(result.objectNames.filter((name) => name.includes(":node:")).length, 8);
});

test("six process and evolution manifest renderers create native previews with safe layout", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => PROCESS_AND_EVOLUTION_IDS.has(record.component_id));
  assert.equal(records.length, 6);

  const qaDir = path.resolve("work/qa/process-components");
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
    assert.equal(new Set(result.objectNames).size, result.objectNames.length);
    assert.ok(result.objectNames.every((name) => name.startsWith(`component:${record.component_id}:`)));

    const png = await presentation.export({ slide, format: "png", scale: 1 });
    await writeFile(path.join(qaDir, `${record.component_id}.png`), new Uint8Array(await png.arrayBuffer()));
    const layoutText = await (await slide.export({ format: "layout" })).text();
    await writeFile(path.join(qaDir, `${record.component_id}.layout.json`), layoutText, "utf8");
    const layout = JSON.parse(layoutText);
    assertBoundsInsideSlide(layout, record.component_id);
    assert.deepEqual(
      layout.elements.map((element) => element.name).sort(),
      [...result.objectNames].sort(),
      `${record.component_id} must name and return every native object`,
    );

    const connectors = layout.elements.filter((element) => element.name.includes(":connector:"));
    const nodes = layout.elements.filter((element) => element.name.includes(":node:"));
    if (connectors.length && nodes.length) {
      assert.ok(
        Math.max(...connectors.map((element) => element.order)) < Math.min(...nodes.map((element) => element.order)),
        `${record.component_id} connectors must be authored before nodes`,
      );
    }
    const singleLineLabels = layout.elements.filter(
      (element) => element.text && !/:(description|detail)$/u.test(element.name),
    );
    for (const label of singleLineLabels) {
      assert.equal(label.textLayout?.lineCount, 1, `${label.name} must remain on one line`);
      assert.ok(label.resolvedFontSize >= TOKENS.fontSizes.minimum, `${label.name} fell below the minimum font size`);
    }
  }
});

test("process manifest fields have real hyphen-to-camelCase renderer contracts", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => PROCESS_AND_EVOLUTION_IDS.has(record.component_id));
  assert.equal(Object.keys(PROCESS_RENDERER_OPTION_CASES).length, 6);

  for (const record of records) {
    const testCase = PROCESS_RENDERER_OPTION_CASES[record.component_id];
    assert.ok(testCase, `missing process option contract case for ${record.component_id}`);
    assert.deepEqual(Object.keys(testCase.expected).sort(), [...record.replaceable_fields].sort());
    for (const field of record.replaceable_fields) {
      const optionKey = MANIFEST_FIELD_OPTION_KEYS[field];
      assert.ok(optionKey, `manifest field ${field} has no explicit camelCase mapping`);
      assert.ok(Object.hasOwn(testCase.options, optionKey), `${record.component_id}.${field} must set options.${optionKey}`);
    }

    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    const result = module[record.target_export](slide, testCase.options);
    assert.equal(result.componentId, record.component_id);
    const layout = JSON.parse(await (await slide.export({ format: "layout" })).text());
    assertBoundsInsideSlide(layout, record.component_id);
    const visibleText = layout.elements.map((element) => element.text ?? "").join("|");
    for (const [field, expectation] of Object.entries(testCase.expected)) {
      for (const textValue of [expectation.text].flat().filter(Boolean)) {
        assert.ok(visibleText.includes(textValue), `${record.component_id}.${field} ignored ${textValue}`);
      }
      if (expectation.fill) {
        assert.ok(layout.elements.some((element) => element.fillColor === expectation.fill), `${record.component_id}.${field} ignored ${expectation.fill}`);
      }
    }
  }
});

function pngDimensions(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

test("ten data manifest renderers create editable native previews at full slide size", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => DATA_AND_OPERATING_IDS.has(record.component_id));
  assert.equal(records.length, 10);

  const nativeKinds = {
    "data-year-over-year-001": ["chart"],
    "data-ranking-table-001": ["table"],
    "data-person-score-card-001": ["image"],
    "data-dual-stacked-bar-001": ["chart"],
    "data-three-year-target-001": ["chart"],
    "data-ranking-chart-split-001": ["table", "chart"],
    "data-grouped-bar-001": ["chart"],
    "data-detail-table-001": ["table"],
    "data-dual-trend-001": ["chart"],
  };
  const qaDir = path.resolve("work/qa/data-components");
  await mkdir(qaDir, { recursive: true });

  for (const record of records) {
    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    assert.equal(typeof module[record.target_export], "function", `${record.target_module}#${record.target_export}`);
    const testCase = DATA_RENDERER_OPTION_CASES[record.component_id];
    assert.ok(testCase, `missing data fixture for ${record.component_id}`);

    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    slide.background.fill = "#FFFFFF";
    const result = module[record.target_export](slide, testCase.options);
    assert.equal(result.componentId, record.component_id);
    assert.ok(result.objectNames.length >= 2);
    assert.equal(new Set(result.objectNames).size, result.objectNames.length);
    assert.ok(result.objectNames.every((name) => name.startsWith(`component:${record.component_id}:`)));
    if (record.component_id === "data-grouped-bar-001") assert.equal(result.seriesCount, 2);

    const png = await presentation.export({ slide, format: "png", scale: 1 });
    const pngBytes = new Uint8Array(await png.arrayBuffer());
    assert.deepEqual(pngDimensions(pngBytes), TOKENS.slide, `${record.component_id} must render at 1280x720`);
    await writeFile(path.join(qaDir, `${record.component_id}.png`), pngBytes);

    const layoutText = await (await slide.export({ format: "layout" })).text();
    await writeFile(path.join(qaDir, `${record.component_id}.layout.json`), layoutText, "utf8");
    const layout = JSON.parse(layoutText);
    assertBoundsInsideSlide(layout, record.component_id);
    assert.deepEqual(
      layout.elements.map((element) => element.name).sort(),
      [...result.objectNames].sort(),
      `${record.component_id} must name and return every native object`,
    );
    for (const kind of nativeKinds[record.component_id] ?? []) {
      assert.ok(layout.elements.some((element) => element.kind === kind), `${record.component_id} needs a native ${kind}`);
    }
    for (const tableElement of layout.elements.filter((element) => element.kind === "table")) {
      const table = presentation.resolve(tableElement.aid);
      for (let row = 0; row < tableElement.rows; row += 1) {
        for (let column = 0; column < tableElement.cols; column += 1) {
          assert.equal(
            table.getCell(row, column).text.typeface,
            TOKENS.typeface,
            `${record.component_id} table cell ${row}:${column} must use the approved typeface`,
          );
        }
      }
    }
    assert.ok(
      layout.elements.filter((element) => element.text && element.kind !== "table")
        .every((element) => element.resolvedTextStyle?.typeface === TOKENS.typeface),
      `${record.component_id} shape text must use the approved typeface`,
    );
    const serialized = JSON.stringify({ proto: presentation.toProto(), layout });
    assert.doesNotMatch(serialized, /南京银行|徐小锋|数据消费驱动业务增长/u);
    assert.ok(
      layout.elements.filter((element) => element.kind === "image").every((element) => element.isPlaceholder === true),
      `${record.component_id} must not embed a screenshot or portrait`,
    );
  }
});

test("data manifest fields have real hyphen-to-camelCase renderer contracts", async () => {
  const { Presentation } = await loadArtifactTool();
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => DATA_AND_OPERATING_IDS.has(record.component_id));
  assert.equal(Object.keys(DATA_RENDERER_OPTION_CASES).length, 10);

  for (const record of records) {
    const testCase = DATA_RENDERER_OPTION_CASES[record.component_id];
    assert.ok(testCase, `missing data option contract case for ${record.component_id}`);
    for (const field of record.replaceable_fields) {
      const optionKey = MANIFEST_FIELD_OPTION_KEYS[field];
      assert.ok(optionKey, `manifest field ${field} has no explicit camelCase mapping`);
      assert.ok(Object.hasOwn(testCase.options, optionKey), `${record.component_id}.${field} must set options.${optionKey}`);
    }

    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    module[record.target_export](slide, testCase.options);
    const serialized = JSON.stringify({
      proto: presentation.toProto(),
      layout: JSON.parse(await (await slide.export({ format: "layout" })).text()),
    });
    for (const marker of testCase.markers) {
      assert.ok(serialized.includes(String(marker)), `${record.component_id} ignored ${marker}`);
    }
  }
});

test("grouped bar accepts the approved two-series alias and preserves the comparison basis", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderGroupedBar } = await import("../components/data/ranking-comparison.mjs");
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = presentation.slides.add();
  const example = {
    categories: ["区域一", "区域二", "区域三"],
    current: [168, 234, 292],
    comparison: [117, 133, 114],
    units: ["户", "户", "户"],
    comparisonBasis: "对比口径：上年同期",
  };
  const result = renderGroupedBar(slide, example);
  assert.equal(result.componentId, "data-grouped-bar-001");
  assert.equal(result.seriesCount, 2);
  const serialized = JSON.stringify(presentation.toProto());
  assert.ok(serialized.includes("292"));
  assert.ok(serialized.includes("114"));
  assert.ok(serialized.includes("对比口径：上年同期"));
});

test("data renderers reject empty, short, long, mismatched, and non-numeric arrays", async () => {
  const { Presentation } = await loadArtifactTool();
  const modules = {
    ...(await import("../components/data/performance-scorecard.mjs")),
    ...(await import("../components/data/target-charts.mjs")),
    ...(await import("../components/data/ranking-comparison.mjs")),
    ...(await import("../components/data/detail-trend.mjs")),
  };
  const manifest = await loadYamlFile("config/first-release.yaml");
  const records = manifest.components.filter((record) => DATA_AND_OPERATING_IDS.has(record.component_id));
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const nextSlide = () => presentation.slides.add();
  const primaryArray = {
    "data-kpi-row-001": "metrics",
    "data-year-over-year-001": "categories",
    "data-ranking-table-001": "rankLabels",
    "data-person-score-card-001": "metrics",
    "data-dual-stacked-bar-001": "categories",
    "data-three-year-target-001": "years",
    "data-ranking-chart-split-001": "rankData",
    "data-grouped-bar-001": "categories",
    "data-detail-table-001": "rows",
    "data-dual-trend-001": "categories",
  };

  for (const record of records) {
    const render = modules[record.target_export];
    const fixture = DATA_RENDERER_OPTION_CASES[record.component_id].options;
    const key = primaryArray[record.component_id];
    const valid = fixture[key];
    for (const invalid of [[], valid.slice(0, -1), [...valid, valid.at(-1)]]) {
      assert.throws(
        () => render(nextSlide(), { ...fixture, [key]: invalid }),
        /exactly|non-empty|length/i,
        `${record.component_id} must reject ${key} length ${invalid.length}`,
      );
    }
  }

  assert.throws(() => modules.renderKpiRow(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-kpi-row-001"].options,
    values: [1201, Number.NaN, 3403, 4504],
  }), /finite number/i);
  assert.throws(() => modules.renderYearOverYear(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-year-over-year-001"].options,
    comparisonValues: [4101, 5202],
  }), /exactly|length/i);
  assert.throws(() => modules.renderYearOverYear(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-year-over-year-001"].options,
    currentValues: [5101, Number.NaN, 7303],
  }), /finite number/i);
  assert.throws(() => modules.renderRankingTable(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-ranking-table-001"].options,
    values: [8101, 8202, "bad", 8404, 8505],
  }), /finite number/i);
  assert.throws(() => modules.renderRankingTable(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-ranking-table-001"].options,
    names: ["区域一", "区域二", "区域三", "区域四"],
  }), /exactly|length/i);
  assert.throws(() => modules.renderPersonScoreCard(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-person-score-card-001"].options,
    imageSlot: { alt: "不允许的人物", dataUrl: "data:image/png;base64,AA==" },
  }), /placeholder.*concrete|concrete.*image/i);
  assert.throws(() => modules.renderPersonScoreCard(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-person-score-card-001"].options,
    metrics: [
      { label: "服务客户", value: 1, unit: "户" },
      { label: "触达次数", value: Infinity, unit: "次" },
      { label: "转化客户", value: 3, unit: "户" },
    ],
  }), /finite number/i);
  assert.throws(() => modules.renderDualStackedBar(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-dual-stacked-bar-001"].options,
    values: [[1011, 1022, 1033], [2011, 2022]],
  }), /exactly|length/i);
  for (const series of [["基础目标"], ["基础目标", "进阶目标", "额外目标"]]) {
    assert.throws(() => modules.renderDualStackedBar(nextSlide(), {
      ...DATA_RENDERER_OPTION_CASES["data-dual-stacked-bar-001"].options,
      series,
    }), /exactly|length/i);
  }
  assert.throws(() => modules.renderDualStackedBar(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-dual-stacked-bar-001"].options,
    values: [[1011, 1022, 1033], [2011, Number.NaN, 2033]],
  }), /finite number/i);
  assert.throws(() => modules.renderThreeYearTarget(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-three-year-target-001"].options,
    targetValues: [3011, "bad", 3033],
  }), /finite number/i);
  assert.throws(() => modules.renderThreeYearTarget(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-three-year-target-001"].options,
    annotations: ["完成基础覆盖", "扩大骨干规模"],
  }), /exactly|length/i);
  assert.throws(() => modules.renderRankingChartSplit(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-ranking-chart-split-001"].options,
    chartData: [5011, 5022, 5033, 5044],
  }), /exactly|length/i);
  assert.throws(() => modules.renderRankingChartSplit(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-ranking-chart-split-001"].options,
    rankData: [
      { name: "团队一", value: 4011 },
      { name: "团队二", value: 4022 },
      { name: "团队三", value: Number.NaN },
      { name: "团队四", value: 4044 },
      { name: "团队五", value: 4055 },
    ],
  }), /finite number/i);
  assert.throws(() => modules.renderGroupedBar(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-grouped-bar-001"].options,
    values: [[168, 234, 292], [117, Number.POSITIVE_INFINITY, 114]],
  }), /finite number/i);
  for (const series of [["本期"], ["本期", "对比期", "额外系列"]]) {
    assert.throws(() => modules.renderGroupedBar(nextSlide(), {
      ...DATA_RENDERER_OPTION_CASES["data-grouped-bar-001"].options,
      series,
    }), /exactly|length/i);
  }
  assert.throws(() => modules.renderDetailTable(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-detail-table-001"].options,
    values: [
      [6101, 7101, 11],
      [6202, 7202, 12],
      [6303, 7303],
      [6404, 7404, 14],
      [6505, 7505, 15],
    ],
  }), /row.*exactly|length/i);
  assert.throws(() => modules.renderDetailTable(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-detail-table-001"].options,
    values: [
      [6101, 7101, 11],
      [6202, 7202, 12],
      [6303, Number.NaN, 13],
      [6404, 7404, 14],
      [6505, 7505, 15],
    ],
  }), /finite number/i);
  assert.throws(() => modules.renderDualTrend(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-dual-trend-001"].options,
    values: [[1101, 1102, 1103, 1104, 1105, 1106], [2101, 2102, 2103, 2104, 2105]],
  }), /exactly|length/i);
  for (const series of [["产品使用"], ["产品使用", "业务结果", "额外系列"]]) {
    assert.throws(() => modules.renderDualTrend(nextSlide(), {
      ...DATA_RENDERER_OPTION_CASES["data-dual-trend-001"].options,
      series,
    }), /exactly|length/i);
  }
  assert.throws(() => modules.renderDualTrend(nextSlide(), {
    ...DATA_RENDERER_OPTION_CASES["data-dual-trend-001"].options,
    values: [[1101, 1102, 1103, 1104, 1105, 1106], [2101, 2102, "bad", 2104, 2105, 2106]],
  }), /finite number/i);
});

test("person score card uses an alt-text prompt slot and never embeds a portrait", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderPersonScoreCard } = await import("../components/data/performance-scorecard.mjs");
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = presentation.slides.add();
  renderPersonScoreCard(slide, DATA_RENDERER_OPTION_CASES["data-person-score-card-001"].options);
  const layout = JSON.parse(await (await slide.export({ format: "layout" })).text());
  const imageSlots = layout.elements.filter((element) => element.kind === "image");
  assert.equal(imageSlots.length, 1);
  assert.equal(imageSlots[0].name, "component:data-person-score-card-001:image-slot");
  assert.equal(imageSlots[0].alt, "合同人物图片占位符");
  assert.equal(imageSlots[0].isPlaceholder, true);
  assert.equal(imageSlots[0].asset?.prompt, "替换为通用人物图片");
  assert.equal(imageSlots[0].asset?.dataUrl, undefined);
  assert.equal(imageSlots[0].asset?.blob, undefined);
  assert.equal(imageSlots[0].asset?.uri, undefined);
});

test("artifact-tool resolver loads the bundled module without ignored work directories", async () => {
  const { resolveArtifactToolModule } = await import("../scripts/resolve_artifact_tool.mjs");
  const moduleUrl = await resolveArtifactToolModule({ workspaceHints: [] });
  assert.match(moduleUrl, /artifact-tool/);
  assert.ok(!moduleUrl.includes("/work/page-templates/"));
  const module = await import(moduleUrl);
  assert.equal(typeof module.Presentation?.create, "function");
});
