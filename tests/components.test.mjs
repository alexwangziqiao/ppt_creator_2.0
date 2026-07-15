import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  addArrow,
  addCard,
  addMetric,
  addPill,
  addTitleBar,
} from "../components/shared/primitives.mjs";
import { TOKENS } from "../components/shared/tokens.mjs";

const TEMPLATE_SLIDES = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71];

const COMPONENT_IDS = [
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
  "evolution-four-stage-cards-001",
  "evolution-progress-arrow-001",
  "process-four-stage-loop-001",
  "process-result-strip-001",
  "process-dual-loop-001",
  "process-loop-node-ring-001",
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
];

function recordsFor(text, section, nextSection = null) {
  const start = text.indexOf(`${section}:\n`);
  assert.notEqual(start, -1, `missing ${section} section`);
  const end = nextSection ? text.indexOf(`\n${nextSection}:\n`, start) : text.length;
  return text
    .slice(start, end === -1 ? text.length : end)
    .split(/^  - /m)
    .slice(1)
    .map((record) => `  - ${record}`);
}

function scalar(record, key) {
  const match = record.match(new RegExp(`^(?:  - |    )${key}:\\s*(.+)$`, "m"));
  assert.ok(match, `record is missing ${key}`);
  return match[1].replace(/^['"]|['"]$/g, "");
}

test("first release contains the exact ten templates and twenty-eight components", async () => {
  const text = await readFile("config/first-release.yaml", "utf8");
  const templates = recordsFor(text, "templates", "components");
  const components = recordsFor(text, "components");

  assert.equal(templates.length, 10);
  assert.deepEqual(
    templates.map((record) => Number(scalar(record, "source_slide_number"))),
    TEMPLATE_SLIDES,
  );
  assert.deepEqual(
    components.map((record) => scalar(record, "component_id")),
    COMPONENT_IDS,
  );
});

test("every release record contains authoring and provenance fields", async () => {
  const text = await readFile("config/first-release.yaml", "utf8");
  const records = [
    ...recordsFor(text, "templates", "components"),
    ...recordsFor(text, "components"),
  ];
  const requiredScalars = [
    "name_zh",
    "category",
    "source_deck_title",
    "source_filename",
    "source_file_hash",
    "import_batch",
    "source_slide_number",
    "source_slide_title",
    "recommended_item_count",
    "target_module",
    "target_export",
    "target_module_export",
  ];

  for (const record of records) {
    for (const key of requiredScalars) assert.ok(scalar(record, key));
    assert.match(record, /^    keywords:\n(?:      - .+\n)+/m);
    assert.match(record, /^    replaceable_fields:\n(?:      - .+\n)+/m);
    assert.match(scalar(record, "source_file_hash"), /^[a-f0-9]{64}$/);
  }
});

test("genericization policy is locked to the approved release rules", async () => {
  const text = await readFile("config/genericize-rules.yaml", "utf8");
  assert.equal(
    text,
    [
      "remove_text_patterns:",
      "  - 南京银行",
      "  - 徐小锋",
      "  - 数据消费驱动业务增长",
      "remove_top_right_brand_zone: true",
      "replace_portraits_with: image-slot",
      "replace_business_values_with: example-data",
      "optional_logo_slot: true",
      "",
    ].join("\n"),
  );
});

test("tokens expose the approved debranded design system", () => {
  assert.deepEqual(TOKENS.slide, { width: 1280, height: 720 });
  assert.equal(TOKENS.colors.primary, "006EFF");
  assert.equal(TOKENS.colors.secondary, "197ED9");
  assert.equal(TOKENS.colors.darkBlue, "0048BF");
  assert.equal(TOKENS.colors.accent, "ED7D31");
  assert.equal(TOKENS.colors.cyan, "00CCE2");
  assert.equal(TOKENS.colors.text, "2E2E38");
  assert.equal(TOKENS.colors.white, "FFFFFF");
  assert.equal(TOKENS.typeface, "微软雅黑");
  assert.ok(TOKENS.fontSizes.title >= 35);
  assert.ok(TOKENS.fontSizes.body >= 16);
  assert.ok(TOKENS.margins.left > 0);
  assert.ok(TOKENS.radii.medium > 0);
  assert.ok(TOKENS.lineWidths.regular > 0);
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
