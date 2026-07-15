import assert from "node:assert/strict";
import test from "node:test";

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
  ["layout-multilayer-architecture-001", "多层能力架构", 3, "部门整体工作框架"],
  ["layout-dual-flywheel-system-001", "双飞轮运营体系", 13, "全面打造数字化产品运营体系"],
  ["layout-business-panorama-001", "业务全景地图", 27, "数字化产品赋能业务实践全景图"],
  ["layout-four-stage-evolution-001", "四阶段演进路径", 29, "零售客户画像产品形态的演变进程"],
  ["layout-multistage-operating-loop-001", "多阶段运营闭环", 47, "营销大脑——全域运营，精准触达时机"],
  ["layout-dual-loop-mechanism-001", "双轨闭环机制", 76, "三类工作机制全面保障全行数据消费"],
  ["layout-performance-scorecard-001", "综合经营成绩页", 15, "魔数师访问量与用户数据"],
  ["layout-dual-target-charts-001", "双图表目标页", 18, "“数据先锋”培养计划"],
  ["layout-ranking-group-comparison-001", "排行榜与分组对比", 25, "数字化产品与人才匹配"],
  ["layout-detail-trend-001", "明细表与趋势曲线", 71, "产品使用次数和业务结果关联分析"],
];

const COMPONENT_SOURCES = [
  ["frame-titlebar-blue-001", 3, "部门整体工作框架"],
  ["frame-section-divider-001", 3, "部门整体工作框架"],
  ["frame-conclusion-strip-001", 47, "营销大脑——全域运营，精准触达时机"],
  ["info-number-highlight-001", 15, "魔数师访问量与用户数据"],
  ["info-label-pill-001", 3, "部门整体工作框架"],
  ["relation-multilayer-foundation-001", 3, "部门整体工作框架"],
  ["relation-capability-flywheel-001", 3, "部门整体工作框架"],
  ["relation-three-layer-architecture-001", 3, "部门整体工作框架"],
  ["relation-dual-flywheel-001", 13, "全面打造数字化产品运营体系"],
  ["relation-value-chain-001", 13, "全面打造数字化产品运营体系"],
  ["relation-business-panorama-001", 27, "数字化产品赋能业务实践全景图"],
  ["relation-four-domain-foundation-001", 27, "数字化产品赋能业务实践全景图"],
  ["evolution-four-stage-cards-001", 29, "零售客户画像产品形态的演变进程"],
  ["evolution-progress-arrow-001", 29, "零售客户画像产品形态的演变进程"],
  ["process-four-stage-loop-001", 47, "营销大脑——全域运营，精准触达时机"],
  ["process-result-strip-001", 47, "营销大脑——全域运营，精准触达时机"],
  ["process-dual-loop-001", 76, "三类工作机制全面保障全行数据消费"],
  ["process-loop-node-ring-001", 76, "三类工作机制全面保障全行数据消费"],
  ["data-kpi-row-001", 15, "魔数师访问量与用户数据"],
  ["data-year-over-year-001", 15, "魔数师访问量与用户数据"],
  ["data-ranking-table-001", 15, "魔数师访问量与用户数据"],
  ["data-person-score-card-001", 15, "魔数师访问量与用户数据"],
  ["data-dual-stacked-bar-001", 18, "“数据先锋”培养计划"],
  ["data-three-year-target-001", 18, "“数据先锋”培养计划"],
  ["data-ranking-chart-split-001", 25, "数字化产品与人才匹配"],
  ["data-grouped-bar-001", 25, "数字化产品与人才匹配"],
  ["data-detail-table-001", 71, "产品使用次数和业务结果关联分析"],
  ["data-dual-trend-001", 71, "产品使用次数和业务结果关联分析"],
];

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

test("Psych-backed YAML loader rejects malformed configuration", () => {
  assert.throws(
    () => parseYamlText("templates:\n  - template_id: [broken\n"),
    /YAML parse failed/,
  );
});

test("first release parses as YAML and locks exact template identities", async () => {
  const manifest = await loadYamlFile("config/first-release.yaml");
  assert.equal(manifest.version, "0.1.0");
  assert.equal(manifest.templates.length, 10);
  assert.deepEqual(
    manifest.templates.map((record) => [
      record.template_id,
      record.name_zh,
      record.source_slide_number,
      record.source_slide_title,
    ]),
    TEMPLATE_RECORDS,
  );
});

test("first release locks exact component identities and provenance", async () => {
  const manifest = await loadYamlFile("config/first-release.yaml");
  assert.equal(manifest.components.length, 28);
  assert.deepEqual(
    manifest.components.map((record) => [
      record.component_id,
      record.source_slide_number,
      record.source_slide_title,
    ]),
    COMPONENT_SOURCES,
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
