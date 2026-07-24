import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { TOKENS } from "../components/shared/tokens.mjs";
import { loadYamlFile } from "./helpers/yaml.mjs";

const execFile = promisify(execFileCallback);

const NEW_COMPONENT_RECORDS = [
  ["relation-three-orientation-cards-001", "同业经营导向三卡对比", "architecture", "components/architecture/orientation-cards.mjs", "renderThreeOrientationCards", 11, "同业研究：经营导向"],
  ["relation-wealth-formula-tree-001", "财富管理财务模型公式分解", "architecture", "components/architecture/formula-tree.mjs", "renderWealthFormulaTree", 13, "财富管理业务：财务模型"],
  ["relation-wealth-factor-cards-001", "财富管理增收创利因子卡片", "architecture", "components/architecture/factor-cards.mjs", "renderWealthFactorCards", 14, "财富管理业务：增收创利因子"],
  ["relation-loan-formula-tree-001", "零售贷款财务模型公式分解", "architecture", "components/architecture/formula-tree.mjs", "renderLoanFormulaTree", 15, "零售贷款业务：财务模型"],
  ["relation-loan-factor-cards-001", "零售贷款增收创利因子卡片", "architecture", "components/architecture/factor-cards.mjs", "renderLoanFactorCards", 16, "零售贷款业务：增收创利因子"],
  ["relation-customer-centric-orbit-001", "以客户为中心精细化运营关系图", "architecture", "components/architecture/customer-orbit.mjs", "renderCustomerCentricOrbit", 17, "零售业务发展核心要义：以客户为中心的精细化运营"],
  ["relation-org-design-blueprint-001", "组织三定设计架构图", "architecture", "components/architecture/org-design.mjs", "renderOrgDesignBlueprint", 40, "3、组织改革：分行三定设计（不含南分）"],
  ["relation-triple-triad-framework-001", "3+3+3标准化体系框架", "architecture", "components/architecture/triad-framework.mjs", "renderTripleTriadFramework", 42, "5、经营导向：推进标准化（1/3）"],
  ["relation-scenario-matrix-001", "场景金融分类矩阵", "architecture", "components/architecture/scenario-matrix.mjs", "renderScenarioMatrix", 46, "6、场景金融"],
  ["evolution-revenue-to-profit-001", "增收向创利转型演进图", "process-evolution", "components/evolution/revenue-to-profit.mjs", "renderRevenueToProfit", 12, "行内导向：增收向创利转型"],
  ["process-strategy-path-001", "发展思路战略路径图", "process-evolution", "components/process/strategy-path.mjs", "renderStrategyPath", 37, "1、发展思路"],
  ["process-four-capability-cards-001", "队伍建设四化能力卡片", "process-evolution", "components/process/capability-cards.mjs", "renderFourCapabilityCards", 41, "4、队伍建设"],
  ["process-strategy-stack-001", "个人养老金融策略架构", "process-evolution", "components/process/strategy-stack.mjs", "renderStrategyStack", 48, "7、个人养老金融（2/2）"],
  ["data-revenue-trend-panel-001", "零售营收发展趋势数据页", "data-operations", "components/data/trend-panels.mjs", "renderRevenueTrendPanel", 3, "营收创利：零售营收发展趋势"],
  ["data-profit-waterfall-001", "零售利润瀑布分解对比图", "data-operations", "components/data/profit-waterfall.mjs", "renderProfitWaterfall", 4, "营收创利：零售利润发展趋势"],
  ["data-wealth-trend-benchmark-001", "财富管理趋势与同业对标图", "data-operations", "components/data/trend-benchmark.mjs", "renderWealthTrendBenchmark", 5, "财富管理：发展趋势及同业对标"],
  ["data-loan-trend-benchmark-001", "零售贷款趋势与同业对标图", "data-operations", "components/data/trend-benchmark.mjs", "renderLoanTrendBenchmark", 6, "零售贷款：发展趋势及同业对标"],
  ["data-customer-kpi-panel-001", "零售客户核心指标KPI面板", "data-operations", "components/data/customer-kpi.mjs", "renderCustomerKpiPanel", 7, "客户基础：零售客户核心经营指标"],
  ["data-assessment-ranking-table-001", "分行考核完成情况排名表", "data-operations", "components/data/ranking-tables.mjs", "renderAssessmentRankingTable", 8, "2025年分行零售条线考核完成情况"],
  ["data-campaign-ranking-table-001", "旺季营销综合完成排名表", "data-operations", "components/data/ranking-tables.mjs", "renderCampaignRankingTable", 9, "2026年旺季营销综合完成情况"],
  ["data-branch-analysis-panel-001", "分行经营分析版式（表格+图表+点评）", "data-operations", "components/data/branch-analysis.mjs", "renderBranchAnalysisPanel", 19, "南京分行：经营分析"],
  ["data-pension-metrics-panel-001", "个人养老金融数据页", "data-operations", "components/data/pension-metrics.mjs", "renderPensionMetricsPanel", 47, "7、个人养老金融（1/2）"],
];

const NEW_SOURCE_DECK_TITLE = "总行零售金融部2026年4月";
const NEW_SOURCE_FILENAME = "2026年旺季零售金融板块经营点评与下阶段工作部署.pptx";
const NEW_SOURCE_HASH = "3831b318e9ef8dd9ef8189b059eab3de8e6cbfd8e6cb883efaad62a1da909ed0";
const NEW_IMPORT_BATCH = "2026-07-20";
const PARTIALLY_EDITABLE_IDS = new Set([
  "relation-scenario-matrix-001",
  "data-profit-waterfall-001",
]);
const FORBIDDEN_VISIBLE_TEXT = /南京银行|总行零售金融部|南京|徐小锋|鑫星榜|魔数师|代发锦囊|叶淑臣|韩轩|勇瑜峥|江丽妮/u;

function lockedRecord(record) {
  return [
    record.component_id,
    record.name_zh,
    record.category,
    record.target_module,
    record.target_export,
    record.target_module_export,
    record.source_slide_number,
    record.source_slide_title,
  ];
}

function expectedLockedRecord([id, name, category, targetModule, targetExport, slideNumber, slideTitle]) {
  return [
    id,
    name,
    category,
    targetModule,
    targetExport,
    `${targetModule}#${targetExport}`,
    slideNumber,
    slideTitle,
  ];
}

async function loadArtifactTool() {
  const { loadArtifactTool: loadResolvedArtifactTool } = await import("../scripts/resolve_artifact_tool.mjs");
  return loadResolvedArtifactTool();
}

async function zipEntries(pptxPath) {
  const { stdout } = await execFile("unzip", ["-Z1", pptxPath], { maxBuffer: 10 * 1024 * 1024 });
  return stdout.trim().split(/\r?\n/u).filter(Boolean);
}

async function readZipEntry(pptxPath, entry) {
  const { stdout } = await execFile("unzip", ["-p", pptxPath, entry], {
    encoding: "buffer",
    maxBuffer: 50 * 1024 * 1024,
  });
  return Buffer.from(stdout);
}

async function exportPresentationPptx(presentation, outputPath) {
  const { PresentationFile } = await loadArtifactTool();
  const pptx = await PresentationFile.exportPptx(presentation);
  await pptx.save(outputPath);
  return outputPath;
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

test("0.2.0 configuration files use portable JSON syntax within YAML 1.2", async () => {
  for (const file of ["config/release-0.2.0.yaml", "config/template-rules-0.2.0.json", "config/frame-map-0.2.0.json"]) {
    const text = await readFile(file, "utf8");
    assert.doesNotThrow(() => JSON.parse(text), `${file} must be valid JSON syntax`);
  }
});

test("0.2.0 genericization policy parses as the exact approved rule object", async () => {
  const rules = await loadYamlFile("config/template-rules-0.2.0.json");
  assert.deepEqual(rules, {
    remove_text_patterns: ["南京银行", "总行零售金融部", "徐小锋", "数据消费驱动业务增长"],
    remove_top_right_brand_zone: true,
    replace_portraits_with: "image-slot",
    replace_business_values_with: "example-data",
    optional_logo_slot: true,
  });
});

test("0.2.0 frame map carries the ten 0.1.0 templates forward with an explicit note", async () => {
  const frameMap = await loadYamlFile("config/frame-map-0.2.0.json");
  assert.equal(frameMap.version, "0.2.0");
  assert.match(frameMap.carry_forward, /carried forward unchanged/u);
  assert.match(frameMap.carry_forward, /not archived/u);
  assert.match(frameMap.carry_forward, /not rebuilt/u);
});

test("0.2.0 release carries the 0.1.0 baseline byte-identical and adds exactly 22 new components", async () => {
  const first = await loadYamlFile("config/first-release.yaml");
  const manifest = await loadYamlFile("config/release-0.2.0.yaml");
  assert.equal(manifest.version, "0.2.0");
  assert.equal(manifest.source_deck_id, "2026-peak-season-retail-finance-review");
  assert.equal(manifest.templates.length, 10);
  assert.equal(manifest.components.length, 50);

  assert.deepEqual(manifest.templates, first.templates);
  const carried = manifest.components.filter((record) => record.introduced_in === "0.1.0");
  assert.equal(carried.length, 28);
  assert.deepEqual(carried, first.components);

  const added = manifest.components.filter((record) => record.introduced_in === "0.2.0");
  assert.equal(added.length, 22);
  assert.deepEqual(
    added.map((record) => lockedRecord(record)),
    NEW_COMPONENT_RECORDS.map(expectedLockedRecord),
  );

  const allIds = [...manifest.templates.map((record) => record.template_id), ...manifest.components.map((record) => record.component_id)];
  assert.equal(new Set(allIds).size, allIds.length);
});

test("every 0.2.0 new component locks provenance, status, and editability semantics", async () => {
  const manifest = await loadYamlFile("config/release-0.2.0.yaml");
  const added = manifest.components.filter((record) => record.introduced_in === "0.2.0");
  assert.equal(added.length, 22);
  for (const record of added) {
    assert.equal(record.source_deck_title, NEW_SOURCE_DECK_TITLE, record.component_id);
    assert.equal(record.source_filename, NEW_SOURCE_FILENAME, record.component_id);
    assert.equal(record.source_file_hash, NEW_SOURCE_HASH, record.component_id);
    assert.equal(record.import_batch, NEW_IMPORT_BATCH, record.component_id);
    assert.equal(record.status, "selected", record.component_id);
    assert.equal(record.compatibility, "pending-validation", record.component_id);
    assert.equal(record.preview_path, `library/previews/components/${record.component_id}.png`, record.component_id);
    assert.equal(
      record.editability,
      PARTIALLY_EDITABLE_IDS.has(record.component_id) ? "partially-editable" : "native-editable",
      record.component_id,
    );
    assert.ok(Array.isArray(record.keywords) && record.keywords.length > 0, record.component_id);
    assert.ok(Array.isArray(record.replaceable_fields) && record.replaceable_fields.length > 0, record.component_id);
    assert.ok(Number.isInteger(record.recommended_item_count) && record.recommended_item_count > 0, record.component_id);
    assert.equal(record.target_module_export, `${record.target_module}#${record.target_export}`, record.component_id);
    assert.match(record.target_module, /^components\/[a-z-]+\/[a-z-]+\.mjs$/u, record.component_id);
  }
  assert.deepEqual(
    added.filter((record) => record.editability === "partially-editable").map((record) => record.component_id).sort(),
    [...PARTIALLY_EDITABLE_IDS].sort(),
  );
});

const NEW_FIELD_OPTION_KEYS = Object.freeze({
  title: "title",
  "card-titles": "cardTitles",
  "card-descriptions": "cardDescriptions",
  "badge-values": "badgeValues",
  "formula-root": "formulaRoot",
  "formula-nodes": "formulaNodes",
  "factor-labels": "factorLabels",
  "factor-titles": "factorTitles",
  "factor-descriptions": "factorDescriptions",
  "factor-values": "factorValues",
  "center-label": "centerLabel",
  "orbit-labels": "orbitLabels",
  "orbit-descriptions": "orbitDescriptions",
  "pillar-titles": "pillarTitles",
  "pillar-items": "pillarItems",
  "summary-copy": "summaryCopy",
  "tier-titles": "tierTitles",
  "group-titles": "groupTitles",
  "item-labels": "itemLabels",
  "axis-labels": "axisLabels",
  "cell-titles": "cellTitles",
  "cell-descriptions": "cellDescriptions",
  images: "imageSlots",
  "stage-titles": "stageTitles",
  "stage-descriptions": "stageDescriptions",
  "trend-labels": "trendLabels",
  "path-stages": "pathStages",
  "milestone-labels": "milestoneLabels",
  "card-tags": "cardTags",
  "layer-titles": "layerTitles",
  "layer-items": "layerItems",
  "chart-series": "chartSeries",
  "chart-categories": "categories",
  "benchmark-values": "benchmarkValues",
  "kpi-labels": "kpiLabels",
  "kpi-values": "values",
  "kpi-deltas": "kpiDeltas",
  "table-headers": "tableHeaders",
  "table-rows": "tableRows",
  values: "values",
  "completion-rates": "completionRates",
  "waterfall-steps": "waterfallSteps",
  "comparison-values": "comparisonValues",
  "metric-labels": "metricLabels",
  "metric-values": "values",
  "commentary-copy": "commentaryCopy",
});

const V2_RENDERER_OPTION_CASES = {
  "relation-three-orientation-cards-001": {
    options: {
      title: "合同导向甲",
      cardTitles: ["导甲", "导乙", "导丙"],
      cardDescriptions: ["导说甲", "导说乙", "导说丙"],
      badgeValues: ["徽甲", "徽乙", "徽丙"],
    },
    fieldMarkers: { title: "合同导向甲", "card-titles": "导甲", "card-descriptions": "导说甲", "badge-values": "徽甲" },
  },
  "relation-wealth-formula-tree-001": {
    options: {
      title: "合同模型甲",
      formulaRoot: "根甲9X",
      formulaNodes: ["点甲", "点乙", "点丙"],
      factorLabels: ["因甲", "因乙", "因丙"],
    },
    fieldMarkers: { title: "合同模型甲", "formula-root": "根甲9X", "formula-nodes": "点甲", "factor-labels": "因甲" },
  },
  "relation-wealth-factor-cards-001": {
    options: {
      title: "合同因子甲",
      factorTitles: ["因标甲", "因标乙", "因标丙", "因标丁", "因标戊", "因标己"],
      factorDescriptions: ["因说甲", "因说乙", "因说丙", "因说丁", "因说戊", "因说己"],
      factorValues: ["值甲9X", "值乙9X", "值丙9X", "值丁9X", "值戊9X", "值己9X"],
    },
    fieldMarkers: { title: "合同因子甲", "factor-titles": "因标甲", "factor-descriptions": "因说甲", "factor-values": "值甲9X" },
  },
  "relation-loan-formula-tree-001": {
    options: {
      title: "合同模型乙",
      formulaRoot: "根乙9X",
      formulaNodes: ["贷点甲", "贷点乙", "贷点丙"],
      factorLabels: ["贷因甲", "贷因乙", "贷因丙"],
    },
    fieldMarkers: { title: "合同模型乙", "formula-root": "根乙9X", "formula-nodes": "贷点甲", "factor-labels": "贷因甲" },
  },
  "relation-loan-factor-cards-001": {
    options: {
      title: "合同因子乙",
      factorTitles: ["贷标甲", "贷标乙", "贷标丙", "贷标丁", "贷标戊", "贷标己"],
      factorDescriptions: ["贷说甲", "贷说乙", "贷说丙", "贷说丁", "贷说戊", "贷说己"],
      factorValues: ["贷值甲9X", "贷值乙9X", "贷值丙9X", "贷值丁9X", "贷值戊9X", "贷值己9X"],
    },
    fieldMarkers: { title: "合同因子乙", "factor-titles": "贷标甲", "factor-descriptions": "贷说甲", "factor-values": "贷值甲9X" },
  },
  "relation-customer-centric-orbit-001": {
    options: {
      title: "合同轨道甲",
      centerLabel: "心甲",
      orbitLabels: ["轨甲", "轨乙", "轨丙", "轨丁", "轨戊", "轨己"],
      orbitDescriptions: ["轨说甲", "轨说乙", "轨说丙", "轨说丁", "轨说戊", "轨说己"],
    },
    fieldMarkers: { title: "合同轨道甲", "center-label": "心甲", "orbit-labels": "轨甲", "orbit-descriptions": "轨说甲" },
  },
  "relation-org-design-blueprint-001": {
    options: {
      title: "合同架构甲",
      pillarTitles: ["柱甲", "柱乙", "柱丙", "柱丁", "柱戊"],
      pillarItems: [["事甲一", "事甲二"], ["事乙一", "事乙二"], ["事丙一", "事丙二"], ["事丁一", "事丁二"], ["事戊一", "事戊二"]],
      summaryCopy: "合同底座甲9X",
    },
    fieldMarkers: { title: "合同架构甲", "pillar-titles": "柱甲", "pillar-items": "事甲一", "summary-copy": "合同底座甲9X" },
  },
  "relation-triple-triad-framework-001": {
    options: {
      title: "合同框架甲",
      tierTitles: ["层甲", "层乙", "层丙"],
      groupTitles: ["组甲", "组乙", "组丙"],
      itemLabels: ["项甲", "项乙", "项丙", "项丁", "项戊", "项己", "项庚", "项辛", "项壬"],
    },
    fieldMarkers: { title: "合同框架甲", "tier-titles": "层甲", "group-titles": "组甲", "item-labels": "项壬" },
  },
  "relation-scenario-matrix-001": {
    options: {
      title: "合同矩阵甲",
      axisLabels: ["频甲", "频乙", "众甲", "众乙"],
      cellTitles: ["格甲", "格乙", "格丙", "格丁", "格戊"],
      cellDescriptions: ["格说甲", "格说乙", "格说丙", "格说丁", "格说戊"],
      imageSlots: [
        { alt: "槽甲9X", prompt: "换槽甲9X" },
        { alt: "槽乙9X", prompt: "换槽乙9X" },
        { alt: "槽丙9X", prompt: "换槽丙9X" },
        { alt: "槽丁9X", prompt: "换槽丁9X" },
        { alt: "槽戊9X", prompt: "换槽戊9X" },
      ],
    },
    fieldMarkers: { title: "合同矩阵甲", "axis-labels": "频甲", "cell-titles": "格甲", "cell-descriptions": "格说甲", images: "槽甲9X" },
  },
  "evolution-revenue-to-profit-001": {
    options: {
      title: "合同转型甲",
      stageTitles: ["合甲", "合乙", "合丙", "合丁"],
      stageDescriptions: ["转说甲", "转说乙", "转说丙", "转说丁"],
      trendLabels: ["趋甲", "趋乙", "趋丙", "趋丁"],
    },
    fieldMarkers: { title: "合同转型甲", "stage-titles": "合甲", "stage-descriptions": "转说甲", "trend-labels": "趋甲" },
  },
  "process-strategy-path-001": {
    options: {
      title: "合同路径甲",
      pathStages: ["路甲", "路乙", "路丙", "路丁", "路戊"],
      stageDescriptions: ["路说甲", "路说乙", "路说丙", "路说丁", "路说戊"],
      milestoneLabels: ["合同甲", "合同乙", "合同丙", "合同丁", "合同戊"],
    },
    fieldMarkers: { title: "合同路径甲", "path-stages": "路甲", "stage-descriptions": "路说甲", "milestone-labels": "合同甲" },
  },
  "process-four-capability-cards-001": {
    options: {
      title: "合同能力甲",
      cardTitles: ["能力甲", "能力乙", "能力丙", "能力丁"],
      cardDescriptions: ["能说甲", "能说乙", "能说丙", "能说丁"],
      cardTags: ["标甲", "标乙", "标丙", "标丁"],
    },
    fieldMarkers: { title: "合同能力甲", "card-titles": "能力甲", "card-descriptions": "能说甲", "card-tags": "标甲" },
  },
  "process-strategy-stack-001": {
    options: {
      title: "合同策略甲",
      layerTitles: ["层甲", "层乙", "层丙", "层丁"],
      layerItems: [["项甲一", "项甲二"], ["项乙一", "项乙二"], ["项丙一", "项丙二"], ["项丁一", "项丁二"]],
      summaryCopy: "合同总结甲9X",
    },
    fieldMarkers: { title: "合同策略甲", "layer-titles": "层甲", "layer-items": "项甲一", "summary-copy": "合同总结甲9X" },
  },
  "data-revenue-trend-panel-001": {
    options: {
      title: "合同营收甲",
      chartSeries: ["列甲9X", "列乙9X"],
      categories: ["类甲9X", "类乙9X", "类丙9X", "类丁9X"],
      summaryCopy: "合同口径甲9X",
    },
    fieldMarkers: { title: "合同营收甲", "chart-series": "列甲9X", "chart-categories": "类甲9X", "summary-copy": "合同口径甲9X" },
  },
  "data-profit-waterfall-001": {
    options: {
      title: "合同瀑布甲",
      waterfallSteps: ["步甲", "步乙", "步丙", "步丁", "步戊", "步己"],
      comparisonValues: ["比甲9X", "比乙9X", "比丙9X", "比丁9X", "比戊9X", "比己9X"],
      imageSlots: [
        { alt: "瀑槽甲9X", prompt: "换瀑槽甲9X" },
        { alt: "瀑槽乙9X", prompt: "换瀑槽乙9X" },
      ],
    },
    fieldMarkers: { title: "合同瀑布甲", "waterfall-steps": "步甲", "comparison-values": "比甲9X", images: "瀑槽甲9X" },
  },
  "data-wealth-trend-benchmark-001": {
    options: {
      title: "合同对标甲",
      chartSeries: ["对列甲9X", "对列乙9X"],
      benchmarkValues: ["基甲9X", "基乙9X", "基丙9X"],
      summaryCopy: "合同对标口径甲9X",
    },
    fieldMarkers: { title: "合同对标甲", "chart-series": "对列甲9X", "benchmark-values": "基甲9X", "summary-copy": "合同对标口径甲9X" },
  },
  "data-loan-trend-benchmark-001": {
    options: {
      title: "合同对标乙",
      chartSeries: ["贷列甲9X", "贷列乙9X"],
      benchmarkValues: ["贷基甲9X", "贷基乙9X", "贷基丙9X"],
      summaryCopy: "合同对标口径乙9X",
    },
    fieldMarkers: { title: "合同对标乙", "chart-series": "贷列甲9X", "benchmark-values": "贷基甲9X", "summary-copy": "合同对标口径乙9X" },
  },
  "data-customer-kpi-panel-001": {
    options: {
      title: "合同指标甲",
      kpiLabels: ["指合同甲", "指合同乙", "指合同丙", "指合同丁", "指合同戊", "指合同己"],
      values: [91101, 91202, 91303, 91404, 91505, 91606],
      kpiDeltas: ["+9.1%", "+9.2%", "+9.3%", "+9.4%", "+9.5%", "+9.6%"],
    },
    fieldMarkers: { title: "合同指标甲", "kpi-labels": "指合同甲", "kpi-values": "91101", "kpi-deltas": "+9.1%" },
  },
  "data-assessment-ranking-table-001": {
    options: {
      title: "合同排名甲",
      tableHeaders: ["列合同甲", "列合同乙", "列合同丙", "列合同丁"],
      tableRows: ["行合同甲", "行合同乙", "行合同丙", "行合同丁", "行合同戊", "行合同己", "行合同庚", "行合同辛"],
      values: [92101, 92202, 92303, 92404, 92505, 92606, 92707, 92808],
      completionRates: ["率甲9X", "率乙9X", "率丙9X", "率丁9X", "率戊9X", "率己9X", "率庚9X", "率辛9X"],
    },
    fieldMarkers: { title: "合同排名甲", "table-headers": "列合同甲", "table-rows": "行合同甲", values: "92101", "completion-rates": "率甲9X" },
  },
  "data-campaign-ranking-table-001": {
    options: {
      title: "合同排名乙",
      tableHeaders: ["营列甲", "营列乙", "营列丙", "营列丁"],
      tableRows: ["营行甲", "营行乙", "营行丙", "营行丁", "营行戊", "营行己", "营行庚", "营行辛"],
      values: [93101, 93202, 93303, 93404, 93505, 93606, 93707, 93808],
      completionRates: ["营率甲9X", "营率乙9X", "营率丙9X", "营率丁9X", "营率戊9X", "营率己9X", "营率庚9X", "营率辛9X"],
    },
    fieldMarkers: { title: "合同排名乙", "table-headers": "营列甲", "table-rows": "营行甲", values: "93101", "completion-rates": "营率甲9X" },
  },
  "data-branch-analysis-panel-001": {
    options: {
      title: "合同分析甲",
      tableHeaders: ["板合同甲", "板合同乙", "板合同丙", "板合同丁"],
      tableRows: ["析行甲", "析行乙", "析行丙", "析行丁"],
      chartSeries: ["析列甲9X", "析列乙9X"],
      commentaryCopy: "合同点评甲9X",
    },
    fieldMarkers: { title: "合同分析甲", "table-headers": "板合同甲", "table-rows": "析行甲", "chart-series": "析列甲9X", "commentary-copy": "合同点评甲9X" },
  },
  "data-pension-metrics-panel-001": {
    options: {
      title: "合同养老甲",
      metricLabels: ["养标甲", "养标乙", "养标丙", "养标丁"],
      values: [94101, 94202, 94303, 94404],
      chartSeries: ["养列甲9X", "养列乙9X"],
    },
    fieldMarkers: { title: "合同养老甲", "metric-labels": "养标甲", "metric-values": "94101", "chart-series": "养列甲9X" },
  },
};

const NATIVE_KINDS = {
  "relation-scenario-matrix-001": ["image"],
  "data-revenue-trend-panel-001": ["chart"],
  "data-profit-waterfall-001": ["image"],
  "data-wealth-trend-benchmark-001": ["chart", "table"],
  "data-loan-trend-benchmark-001": ["chart", "table"],
  "data-assessment-ranking-table-001": ["table"],
  "data-campaign-ranking-table-001": ["table"],
  "data-branch-analysis-panel-001": ["table", "chart"],
  "data-pension-metrics-panel-001": ["chart"],
};

async function loadNewRecords() {
  const manifest = await loadYamlFile("config/release-0.2.0.yaml");
  const records = manifest.components.filter((record) => record.introduced_in === "0.2.0");
  assert.equal(records.length, 22);
  return records;
}

test("all 22 new manifest renderers create named native objects inside a blank 1280x720 slide", async () => {
  const { Presentation } = await loadArtifactTool();
  const records = await loadNewRecords();

  const qaDir = path.resolve("work/qa/release-0.2.0-components");
  await mkdir(qaDir, { recursive: true });
  for (const record of records) {
    const module = await import(pathToFileURL(path.resolve(record.target_module)).href);
    assert.equal(typeof module[record.target_export], "function", `${record.target_module}#${record.target_export}`);

    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    const slide = presentation.slides.add();
    slide.background.fill = "#FFFFFF";
    const result = module[record.target_export](slide, {});
    assert.equal(result.componentId, record.component_id);
    assert.ok(result.objectNames.length >= 2, record.component_id);
    assert.equal(new Set(result.objectNames).size, result.objectNames.length, record.component_id);
    assert.ok(result.objectNames.every((name) => name.startsWith(`component:${record.component_id}:`)), record.component_id);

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
    for (const kind of NATIVE_KINDS[record.component_id] ?? []) {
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
    const serialized = JSON.stringify({ proto: presentation.toProto(), layout });
    assert.doesNotMatch(serialized, FORBIDDEN_VISIBLE_TEXT, record.component_id);
    assert.ok(
      layout.elements.filter((element) => element.kind === "image")
        .every((element) => element.name.includes(":image-slot") && element.isPlaceholder !== true),
      `${record.component_id} may only embed the fixed neutral image-slot asset`,
    );
  }
});

test("all 22 new manifest fields map to tested camelCase options with visible markers", async () => {
  const { Presentation } = await loadArtifactTool();
  const records = await loadNewRecords();
  assert.equal(Object.keys(V2_RENDERER_OPTION_CASES).length, 22);

  for (const record of records) {
    const testCase = V2_RENDERER_OPTION_CASES[record.component_id];
    assert.ok(testCase, `missing option contract case for ${record.component_id}`);
    assert.deepEqual(
      Object.keys(testCase.fieldMarkers).sort(),
      [...record.replaceable_fields].sort(),
      `${record.component_id} needs one non-default marker per manifest field`,
    );
    for (const field of record.replaceable_fields) {
      const optionKey = NEW_FIELD_OPTION_KEYS[field];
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
    const serialized = JSON.stringify({ proto: presentation.toProto(), layout });
    for (const [field, marker] of Object.entries(testCase.fieldMarkers)) {
      assert.ok(serialized.includes(String(marker)), `${record.component_id}.${field} ignored ${marker}`);
    }
    assert.doesNotMatch(serialized, FORBIDDEN_VISIBLE_TEXT, record.component_id);
  }
});

test("new process renderers reject invalid counts, unsafe one-line headings, and tiny fonts", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderRevenueToProfit } = await import("../components/evolution/revenue-to-profit.mjs");
  const { renderStrategyPath } = await import("../components/process/strategy-path.mjs");
  const { renderFourCapabilityCards } = await import("../components/process/capability-cards.mjs");
  const { renderStrategyStack } = await import("../components/process/strategy-stack.mjs");
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = () => presentation.slides.add();

  const four = ["一", "二", "三", "四"];
  const five = ["一", "二", "三", "四", "五"];
  for (const count of [3, 5]) {
    assert.throws(() => renderRevenueToProfit(slide(), { stageTitles: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderRevenueToProfit(slide(), { stageDescriptions: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderRevenueToProfit(slide(), { trendLabels: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderFourCapabilityCards(slide(), { cardTitles: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderFourCapabilityCards(slide(), { cardDescriptions: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderFourCapabilityCards(slide(), { cardTags: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderStrategyStack(slide(), { layerTitles: five.slice(0, count) }), /exactly 4/);
    assert.throws(() => renderStrategyStack(slide(), { layerItems: [["甲"], ["乙"], ["丙"], ["丁"], ["戊"]].slice(0, count) }), /exactly 4/);
  }
  for (const count of [4, 6]) {
    assert.throws(() => renderStrategyPath(slide(), { pathStages: [...five, "六"].slice(0, count) }), /exactly 5/);
    assert.throws(() => renderStrategyPath(slide(), { stageDescriptions: [...five, "六"].slice(0, count) }), /exactly 5/);
    assert.throws(() => renderStrategyPath(slide(), { milestoneLabels: [...five, "六"].slice(0, count) }), /exactly 5/);
  }

  assert.throws(
    () => renderRevenueToProfit(slide(), { stageTitles: ["这是一段明显无法在阶段标题框中保持单行显示的超长标题", ...four.slice(1)] }),
    /single line/,
  );
  assert.throws(
    () => renderRevenueToProfit(slide(), { titleFontSize: TOKENS.fontSizes.minimum - 1 }),
    /minimum font size/,
  );
  assert.throws(
    () => renderStrategyPath(slide(), { milestoneLabels: ["这是一段无法放入里程碑徽章的超长文字", "二", "三", "四", "五"] }),
    /single line/,
  );
  assert.throws(
    () => renderFourCapabilityCards(slide(), { cardTags: ["这是一段无法放入标签的超长文字", "乙", "丙", "丁"] }),
    /single line/,
  );

  const result = renderRevenueToProfit(slide(), {});
  assert.equal(result.objectNames.filter((name) => name.includes(":node:")).length > 0, true);
  assert.ok(result.objectNames.some((name) => name.includes(":connector:")));
});

test("new data renderers reject wrong counts, non-finite numbers, and concrete image sources", async () => {
  const { Presentation } = await loadArtifactTool();
  const modules = {
    ...(await import("../components/data/trend-panels.mjs")),
    ...(await import("../components/data/profit-waterfall.mjs")),
    ...(await import("../components/data/trend-benchmark.mjs")),
    ...(await import("../components/data/customer-kpi.mjs")),
    ...(await import("../components/data/ranking-tables.mjs")),
    ...(await import("../components/data/branch-analysis.mjs")),
    ...(await import("../components/data/pension-metrics.mjs")),
    ...(await import("../components/architecture/scenario-matrix.mjs")),
  };
  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const slide = () => presentation.slides.add();
  const fixture = (id) => V2_RENDERER_OPTION_CASES[id].options;

  assert.throws(() => modules.renderRevenueTrendPanel(slide(), { ...fixture("data-revenue-trend-panel-001"), categories: ["类甲9X"] }), /exactly 4/);
  assert.throws(() => modules.renderRevenueTrendPanel(slide(), { ...fixture("data-revenue-trend-panel-001"), chartSeries: ["列甲9X"] }), /exactly 2/);
  assert.throws(() => modules.renderRevenueTrendPanel(slide(), { ...fixture("data-revenue-trend-panel-001"), values: [[1, 2, 3, 4], [5, 6, 7, Number.NaN]] }), /finite number/);

  for (const id of ["data-wealth-trend-benchmark-001", "data-loan-trend-benchmark-001"]) {
    const render = id.endsWith("benchmark-001") && id.includes("wealth") ? modules.renderWealthTrendBenchmark : modules.renderLoanTrendBenchmark;
    assert.throws(() => render(slide(), { ...fixture(id), benchmarkValues: ["基甲9X"] }), /exactly 3/);
    assert.throws(() => render(slide(), { ...fixture(id), chartSeries: ["对列甲9X"] }), /exactly 2/);
    assert.throws(() => render(slide(), { ...fixture(id), values: [[1, 2, 3, 4], [5, 6, 7, Number.POSITIVE_INFINITY]] }), /finite number/);
  }

  assert.throws(() => modules.renderCustomerKpiPanel(slide(), { ...fixture("data-customer-kpi-panel-001"), kpiLabels: ["指合同甲"] }), /exactly 6/);
  assert.throws(() => modules.renderCustomerKpiPanel(slide(), { ...fixture("data-customer-kpi-panel-001"), values: [91101, 91202, 91303, 91404, 91505, "bad"] }), /finite number/);
  assert.throws(() => modules.renderCustomerKpiPanel(slide(), { ...fixture("data-customer-kpi-panel-001"), kpiDeltas: ["+9.1%"] }), /exactly 6/);

  for (const [id, render] of [
    ["data-assessment-ranking-table-001", modules.renderAssessmentRankingTable],
    ["data-campaign-ranking-table-001", modules.renderCampaignRankingTable],
  ]) {
    assert.throws(() => render(slide(), { ...fixture(id), tableRows: fixture(id).tableRows.slice(0, 7) }), /exactly 8/);
    assert.throws(() => render(slide(), { ...fixture(id), tableHeaders: fixture(id).tableHeaders.slice(0, 3) }), /exactly 4/);
    assert.throws(() => render(slide(), { ...fixture(id), values: [92101, 92202, 92303, 92404, 92505, 92606, 92707, Number.NaN] }), /finite number/);
    assert.throws(() => render(slide(), { ...fixture(id), completionRates: fixture(id).completionRates.slice(0, 7) }), /exactly 8/);
  }

  assert.throws(() => modules.renderBranchAnalysisPanel(slide(), { ...fixture("data-branch-analysis-panel-001"), tableRows: ["析行甲"] }), /exactly 4/);
  assert.throws(() => modules.renderBranchAnalysisPanel(slide(), { ...fixture("data-branch-analysis-panel-001"), values: [[1, 2, 3], [4, 5, Number.NaN], [7, 8, 9], [10, 11, 12]] }), /finite number/);
  assert.throws(() => modules.renderBranchAnalysisPanel(slide(), { ...fixture("data-branch-analysis-panel-001"), chartValues: [[1, 2, 3, 4], [5, 6, 7]] }), /exactly 4/);

  assert.throws(() => modules.renderPensionMetricsPanel(slide(), { ...fixture("data-pension-metrics-panel-001"), metricLabels: ["养标甲"] }), /exactly 4/);
  assert.throws(() => modules.renderPensionMetricsPanel(slide(), { ...fixture("data-pension-metrics-panel-001"), values: [94101, Number.NaN, 94303, 94404] }), /finite number/);
  assert.throws(() => modules.renderPensionMetricsPanel(slide(), { ...fixture("data-pension-metrics-panel-001"), chartValues: [[1, 2, 3, 4], [5, 6, 7, Number.NaN]] }), /finite number/);

  assert.throws(() => modules.renderProfitWaterfall(slide(), { ...fixture("data-profit-waterfall-001"), waterfallSteps: ["步甲"] }), /exactly 6/);
  assert.throws(() => modules.renderProfitWaterfall(slide(), { ...fixture("data-profit-waterfall-001"), values: [1, 2, 3, 4, 5, Number.NaN] }), /finite number/);
  assert.throws(() => modules.renderProfitWaterfall(slide(), { ...fixture("data-profit-waterfall-001"), comparisonValues: ["比甲9X"] }), /exactly 6/);
  assert.throws(
    () => modules.renderProfitWaterfall(slide(), { ...fixture("data-profit-waterfall-001"), imageSlots: [{ alt: "槽甲", prompt: "换槽甲" }] }),
    /imageSlots must contain exactly 2 items/,
  );
  assert.throws(
    () => modules.renderProfitWaterfall(slide(), {
      ...fixture("data-profit-waterfall-001"),
      imageSlots: [
        { alt: "槽甲", prompt: "换槽甲", dataUrl: "data:image/png;base64,AA==" },
        { alt: "槽乙", prompt: "换槽乙" },
      ],
    }),
    /placeholder.*concrete|concrete.*image/i,
  );

  assert.throws(() => modules.renderScenarioMatrix(slide(), { ...fixture("relation-scenario-matrix-001"), axisLabels: ["频甲"] }), /exactly 4/);
  assert.throws(() => modules.renderScenarioMatrix(slide(), { ...fixture("relation-scenario-matrix-001"), cellTitles: ["格甲"] }), /exactly 5/);
  assert.throws(
    () => modules.renderScenarioMatrix(slide(), { ...fixture("relation-scenario-matrix-001"), imageSlots: fixture("relation-scenario-matrix-001").imageSlots.slice(0, 4) }),
    /imageSlots must contain exactly 5 items/,
  );
  assert.throws(
    () => modules.renderScenarioMatrix(slide(), {
      ...fixture("relation-scenario-matrix-001"),
      imageSlots: [
        { alt: "槽甲", prompt: "换槽甲", uri: "https://example.invalid/x.png" },
        { alt: "槽乙", prompt: "换槽乙" },
        { alt: "槽丙", prompt: "换槽丙" },
        { alt: "槽丁", prompt: "换槽丁" },
        { alt: "槽戊", prompt: "换槽戊" },
      ],
    }),
    /placeholder.*concrete|concrete.*image/i,
  );
});

test("partially-editable components expose only metadata-backed neutral image slots", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderScenarioMatrix } = await import("../components/architecture/scenario-matrix.mjs");
  const { renderProfitWaterfall } = await import("../components/data/profit-waterfall.mjs");

  const presentation = Presentation.create({ slideSize: TOKENS.slide });
  const matrixSlide = presentation.slides.add();
  renderScenarioMatrix(matrixSlide, V2_RENDERER_OPTION_CASES["relation-scenario-matrix-001"].options);
  const matrixLayout = JSON.parse(await (await matrixSlide.export({ format: "layout" })).text());
  const matrixImages = matrixLayout.elements.filter((element) => element.kind === "image");
  assert.equal(matrixImages.length, 5);
  for (const [index, image] of matrixImages.entries()) {
    assert.equal(image.name, `component:relation-scenario-matrix-001:image-slot:${index + 1}`);
    assert.equal(image.alt, `槽${"甲乙丙丁戊"[index]}9X`);
    assert.notEqual(image.isPlaceholder, true);
    assert.equal(image.asset?.dataUrl, undefined);
    assert.equal(image.asset?.blob, undefined);
    assert.equal(image.asset?.uri, undefined);
  }

  const waterfallSlide = presentation.slides.add();
  renderProfitWaterfall(waterfallSlide, V2_RENDERER_OPTION_CASES["data-profit-waterfall-001"].options);
  const waterfallLayout = JSON.parse(await (await waterfallSlide.export({ format: "layout" })).text());
  const waterfallImages = waterfallLayout.elements.filter((element) => element.kind === "image");
  assert.equal(waterfallImages.length, 2);
  for (const [index, image] of waterfallImages.entries()) {
    assert.equal(image.name, `component:data-profit-waterfall-001:image-slot:${index + 1}`);
    assert.equal(image.alt, `瀑槽${"甲乙"[index]}9X`);
    assert.notEqual(image.isPlaceholder, true);
    assert.equal(image.asset?.dataUrl, undefined);
    assert.equal(image.asset?.blob, undefined);
    assert.equal(image.asset?.uri, undefined);
  }
});

test("scenario matrix neutral slots survive direct artifact-tool PPTX export without external references", async () => {
  const { FileBlob, Presentation, PresentationFile } = await loadArtifactTool();
  const { renderScenarioMatrix } = await import("../components/architecture/scenario-matrix.mjs");
  const temp = await mkdtemp(path.join(os.tmpdir(), "ppt-v2-slot-"));
  try {
    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    renderScenarioMatrix(presentation.slides.add(), V2_RENDERER_OPTION_CASES["relation-scenario-matrix-001"].options);
    const raw = path.join(temp, "raw.pptx");
    await exportPresentationPptx(presentation, raw);

    const entries = await zipEntries(raw);
    const media = entries.filter((entry) => entry.startsWith("ppt/media/"));
    assert.ok(media.length >= 1, "the neutral image slots need packaged media");
    const slideXml = (await readZipEntry(raw, "ppt/slides/slide1.xml")).toString("utf8");
    const relsXml = (await readZipEntry(raw, "ppt/slides/_rels/slide1.xml.rels")).toString("utf8");
    assert.match(slideXml, /<p:pic>/u);
    assert.match(slideXml, /component:relation-scenario-matrix-001:image-slot:1/u);
    assert.match(relsXml, /relationships\/image/u);
    assert.doesNotMatch(relsXml, /Target="https?:\/\//u);
    const svgEntry = media.find((entry) => entry.endsWith(".svg"));
    assert.ok(svgEntry, "the fixed neutral slot must retain its editable-safe SVG source");
    const svg = (await readZipEntry(raw, svgEntry)).toString("utf8");
    assert.match(svg, /<svg\b/u);
    assert.match(svg, /图片槽/u);
    assert.doesNotMatch(svg, /(?:href|xlink:href)="https?:\/\//u);
    const imported = await PresentationFile.importPptx(await FileBlob.load(raw));
    assert.equal(imported.slides.items.length, 1);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("new data chart axes legends and labels persist the approved chart text style in PPTX XML", async () => {
  const { Presentation } = await loadArtifactTool();
  const { renderWealthTrendBenchmark } = await import("../components/data/trend-benchmark.mjs");
  const temp = await mkdtemp(path.join(os.tmpdir(), "ppt-v2-chart-font-"));
  try {
    const presentation = Presentation.create({ slideSize: TOKENS.slide });
    renderWealthTrendBenchmark(presentation.slides.add(), V2_RENDERER_OPTION_CASES["data-wealth-trend-benchmark-001"].options);
    const output = path.join(temp, "chart-font.pptx");
    await exportPresentationPptx(presentation, output);
    const chartEntry = (await zipEntries(output)).find((entry) => /\/charts\/chart\d+\.xml$/u.test(entry));
    assert.ok(chartEntry, "native chart XML must exist");
    const chartXml = (await readZipEntry(output, chartEntry)).toString("utf8");
    const textRuns = chartXml.match(/<a:defRPr\b[\s\S]*?<\/a:defRPr>/gu) ?? [];
    assert.ok(textRuns.length >= 4, "data labels, category axis, value axis, and legend need text properties");
    for (const run of textRuns) {
      const size = Number(/<a:defRPr\b[^>]*\bsz="(\d+)"/u.exec(run)?.[1]);
      assert.ok(size >= 1600, `chart text must remain at least 16pt in PPTX XML, received ${size / 100}pt`);
      assert.match(run, /<a:latin typeface="Arial"\s*\/>/u);
      assert.match(run, /<a:ea typeface="Arial"\s*\/>/u);
      assert.match(run, /<a:cs typeface="Arial"\s*\/>/u);
      assert.doesNotMatch(run, /typeface="微软雅黑"/u);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
