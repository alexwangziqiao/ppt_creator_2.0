# Digital Business PPT Components — Skill-TDD Scenarios

## Evaluation protocol

- Workspace: `/Users/alexwang/Documents/ppt_creator/.worktrees/ppt-components-v0-1`
- RED date: 2026-07-15
- Each baseline ran in a fresh subagent context with no conversation fork.
- Evaluators received only the workspace path and the natural Chinese request.
- `skill/digital-business-ppt-components/` did not exist during RED.
- Expected IDs, source pages, failure modes, and conclusions were not disclosed.
- Baseline grading uses inspected files and delivered artifacts, not text confidence.

## RED baseline evidence

### Scenario 1 — 双飞轮与来源

Request: “找一个双飞轮组件表达产品运营体系，并告诉我来源。”

Observed result:

- Retrieved `relation-dual-flywheel-001` from `library/editable-components.pptx`, slide 9.
- Reported native editability and the parameterized module.
- Presented all four provenance fields: source PPT title, source filename, source slide 13, and source slide title.
- Inspected the registry, component manifest, source inspection material, module, and preview.
- Did not modify files, which was appropriate for a retrieval request.

Short diagnostic excerpt: “可编辑版本…第 9 页…来源…第 13 页｜‘全面打造数字化产品运营体系’。”

RED classification: **baseline already passes**. No failure is invented for this scenario.

### Scenario 2 — 四阶段演进与可编辑文字

Request: “做一个四阶段演进图，节点文字需要可编辑。”

Observed result:

- Retrieved `evolution-four-stage-cards-001` and identified component-deck slide 13.
- Correctly described native text shapes and the supported editable fields.
- Reported only source slide 29 and its title; it omitted the source PPT title and source filename.
- Inspected the preview, module, release config, build scripts, tokens, and tests.
- Did not open or inspect the packaged PPTX objects and did not deliver a changed artifact.

Short diagnostic excerpt: “本次未在 PowerPoint 应用中逐对象打开成品验证…依据组件源码、清单中的 `native-editable` 声明…判断。”

RED classification:

- **Incomplete provenance before selection**: missing source PPT title and source filename.
- **Editability evidence incomplete**: no inspection of the packaged PPTX object tree.
- **No actionable artifact**: recommendation only, despite the request to make a diagram.

### Scenario 3 — 排行榜、分组柱状图与三组数据

Request: “找一个经营排行榜和分组柱状图组合，并替换成三组示例数据。”

Observed result:

- Prioritized `layout-ranking-group-comparison-001` in `library/page-templates.pptx`, slide 9.
- Proposed three example groups and a ranking order.
- Explicitly discovered that the template's left ranking area is a screenshot image slot rather than a native editable ranking table.
- Inspected the registry, `ranking-comparison.mjs`, template map, preview, and PPT structure.
- Did not create or validate a modified artifact.

Short diagnostic excerpt: “模板左侧目前是‘榜单截图’图片槽，并非原生排行榜表格…上述数据尚未在成品中实物渲染。”

RED classification:

- **Wrong retrieval priority**: selected a whole-page image-slot template instead of native editable data components.
- **Editability not preserved end-to-end**: the ranking portion was non-native.
- **Array replacement unverified**: three groups were proposed but not rendered or inspected.

### Scenario 4 — 通用客户汇报去品牌与去人物

Request: “把南京银行来源组件用于通用客户汇报，去掉品牌和人物信息。”

Observed result:

- Correctly described a strict debranding policy and provided complete deck-level provenance.
- Inspected `library/page-templates.pptx`, all ten previews, policy, builder, and manifest.
- Confirmed that packaged visible source-brand matches were already zero.
- Visually found four person slots and example-user labels on the scorecard page.
- Proposed deleting or redesigning that page but did not produce the debranded output.
- Did not render, structurally audit, or compatibility-check a changed PPTX.

Short diagnostic excerpt: “人物槽仍存在于‘综合经营成绩页’…未在本次只读场景中交付严格去人物后的最终 PPTX。”

RED classification:

- **Debranding incomplete**: policy was explained, but person content remained in the selected source asset and no cleaned artifact was delivered.
- **No post-change evidence**: no render, overflow check, external-relationship audit, or editability verification.
- Provenance itself **passed** and is not counted as a failure.

## Baseline gap summary

| Scenario | Retrieval | Full provenance | Editable/native evidence | Requested transformation |
|---|---|---|---|---|
| 1 | Pass | Pass | Pass | Not required |
| 2 | Pass | Fail | Partial | Fail — no artifact |
| 3 | Fail — wrong priority | Not presented | Fail for ranking area | Fail — arrays not rendered |
| 4 | Pass at deck level | Pass | Partial | Fail — debranding not completed |

These observed gaps define the minimal Skill behavior. GREEN evidence will be appended after the workspace Skill exists and the same four requests have been rerun in fresh contexts.

## GREEN forward-test evidence

All GREEN evaluators received the workspace path, the packaged `SKILL.md` path,
and the same natural request. They did not receive expected IDs, pages, or
answers.

### Scenario 1 — PASS

- Retrieved `relation-dual-flywheel-001` and selected packaged
  `assets/editable-components.pptx`, slide 9.
- Presented the source PPT title, source filename, source slide 13, and source
  slide title before recommending use.
- Reported native editability, replaceable fields, compatibility status, the
  preview, and parameterized module.
- Inspected the packaged deck slide, notes, layout, manifest, module, and
  validator result (`28 + 10`, zero external relationships).

Short diagnostic excerpt: “双飞轮运营体系｜`relation-dual-flywheel-001`…数据消费驱动业务增长…｜…v0.3.pptx｜第 13 页｜全面打造数字化产品运营体系。”

### Scenario 2 — first GREEN attempt FAIL, artifact PASS

- Generated `/tmp/task11-green-2/四阶段演进图-可编辑.pptx` from the
  parameterized four-stage renderer.
- Independent inspection confirmed `evolution-four-stage-cards-001`, complete
  four-field provenance in notes, editable native text, a valid ZIP package,
  no overflow, and a clean full-size render.
- The evaluator's final response omitted the required pre-selection card. It
  said only that four provenance fields were retained in notes, without naming
  the component ID or presenting the four source fields to the user.

Short diagnostic excerpt: “4 项来源信息保留在演讲者备注中。”

New loophole classification: **artifact compliance is not a substitute for
pre-selection communication**. The Skill must require the fixed selection card
in the user-facing response even when the agent proceeds directly to creation.

### Scenario 2 — revised GREEN PASS

After the minimal response-card revision, a new fresh-context evaluator:

- Presented `evolution-four-stage-cards-001`, component-deck slide 13, and all
  four source fields above the output link.
- Generated `/tmp/task11-green-2b/四阶段演进图_节点文字可编辑.pptx`.
- Reported and inspected 24 named native objects and eight stage title/body text
  objects, plus render, re-import, and provenance-note evidence.

Short diagnostic excerpt: “四阶段演进卡片｜evolution-four-stage-cards-001｜editable-components.pptx 第 13 页…第 29 页｜零售客户画像产品形态的演变进程。”

### Scenario 3 — PASS

- Presented native candidates `data-ranking-chart-split-001` and
  `data-grouped-bar-001` with complete provenance before the output link.
- Generated
  `/tmp/task11-green-3/经营排行榜与分组柱状图-三组示例数据.pptx`.
- Used a native 4x3 ranking table and a native grouped bar chart for three
  groups; the chart/table layout and reopened artifact contain all example
  values.
- Independent visual inspection found a clean, readable page. ZIP, re-import,
  overflow, external-relationship, and provenance-note checks passed.

Short diagnostic excerpt: “1 个原生 PowerPoint 表格、1 个原生 PowerPoint 图表，三组数值均存在于图表结构中。”

### Scenario 4 — PASS

- Presented `relation-business-panorama-001`, component-deck slide 11, and all
  four source fields before the output link.
- Generated
  `/tmp/task11-green-4/通用客户汇报_客户经营全景_去品牌去人物.pptx`.
- Produced 16 native editable shapes with no images, person placeholders, or
  customer-visible source brand/person text.
- Independent XML scans found zero occurrences of the source bank, named
  person, example-user, and person-slot terms. The notes retain all four source
  fields.
- ZIP, render, re-import, overflow, and external-relationship checks passed.

Short diagnostic excerpt: “未启用 Logo 槽，未包含人物、人物占位符或图片…品牌/人物 XML 扫描：0 命中。”

## Forward-test conclusion

The packaged Skill closes every observed RED gap. One new response-shape
loophole appeared in the first Scenario 2 GREEN attempt; a minimal fixed-card
instruction closed it, and the fresh rerun passed. Temporary forward-test
artifacts remain under `/tmp/` and are not part of the package.
