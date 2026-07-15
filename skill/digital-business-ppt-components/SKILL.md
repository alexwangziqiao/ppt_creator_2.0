---
name: digital-business-ppt-components
description: Use when selecting, adapting, or reusing editable Chinese digital-business PowerPoint components, architecture diagrams, process/evolution graphics, operating dashboards, charts, tables, or whole-page layouts from the packaged component library.
---

# Digital Business PPT Components

## Overview

Select a source-traceable native component or page layout, adapt it without reintroducing source branding or personal information, and verify the changed presentation visually and structurally.

## Required workflow

Copy and track this checklist:

```text
- [ ] Search the registry by intent and keywords
- [ ] Present full provenance before selection
- [ ] Choose component deck or page-template deck
- [ ] Preserve native editability during adaptation
- [ ] Remove source brand and person data
- [ ] Render and inspect every changed slide
- [ ] Verify overflow, external relationships, and provenance notes
```

### 1. Search by Chinese intent

Read `references/component-registry.yaml` completely before selecting. Search `name_zh`, `category`, `keywords`, `replaceable_fields`, and provenance fields using the user's Chinese intent.

Rank native components above page templates when the request mentions editable text, arrays, data groups, node counts, stage counts, charts, or tables. Use a page template first only when the user requests an entire page composition and its declared editability fits the task.

### 2. Present provenance before selection

Show each candidate in this exact shape before choosing it, and copy the
populated card into the user-facing response above any recommendation or output
link:

```text
名称｜ID｜资产与页码
来源 PPT 标题｜源文件名｜源页码｜源页标题
可编辑性｜可替换字段｜兼容性
```

Do not omit any of the four provenance fields. If a field is absent, stop and report the catalog defect.

Use this response card even when the request says “做一个” and you proceed
directly to creation. Provenance stored in speaker notes does not replace the
visible pre-selection card.

### 3. Select the correct asset

| Need | Asset | Rule |
|---|---|---|
| Editable component | `assets/editable-components.pptx` | Use `deck_slide_number` from the component record. |
| Whole-page reuse | `assets/page-templates.pptx` | Use `deck_slide_number` from the template record. |
| Browse visually | `assets/index.html` | Treat previews as selection aids, never as editable output. |
| Change counts or arrays | `assets/components/` | Import the record's parameterized module and renderer export. |

For mixed ranking/chart requests, compose native data components when a template uses an image slot for either region. Never trade editability for a visually similar screenshot.

### 4. Keep content native and editable

Use the parameterized renderer when node counts, stage counts, categories, series, or table rows change. Pass complete arrays with matching lengths and keep chart series, tables, and text as native PowerPoint objects.

Preserve the approved style in `references/style-tokens.json`. Do not flatten a component or changed slide to an image. If the available tool cannot preserve required native semantics, report the blocker and offer an unchanged native asset instead.

### 5. Debrand and remove person data

Remove visible source logos, bank names, source product names, employee/customer names, portraits, personal performance data, and person stories. Replace business values with clearly labeled example data. Keep optional logo or image slots bounded and empty unless the user supplies approved content.

For strict no-person requests, omit or redesign person-scorecard content as organization-level KPI cards; a neutral person/image placeholder still counts as person content for that request. Preserve source provenance only in speaker notes or metadata, not on the customer-visible slide.

Read `references/compatibility.md` before editing image slots or using a whole-page template.

### 6. Verify the result

Render every changed slide and inspect it at full-slide detail. Verify:

- no clipped, overlapping, or off-slide content;
- native text, table, chart, connector, and shape editability;
- no external relationships;
- no visible source brand or person data;
- all four provenance fields remain in speaker notes or metadata;
- the output reopens in the available presentation importer.

Run `python scripts/validate_library.py` to validate the packaged library itself. Validate the changed output separately with the available presentation render, overflow, relationship, and re-import tools.

## Known compatibility boundary

artifact-tool 2.8.22 does not preserve native PowerPoint `cNvPr descr` Alt Text. The neutral person slot instead carries an embedded SVG `<title>/<desc>`, a named picture, a visible native label, and registry `alt_text`. State this limitation accurately; never claim native PowerPoint Alt Text is preserved.

## Common mistakes

| Mistake | Correction |
|---|---|
| Selecting before showing the source | Present all four provenance fields first. |
| Choosing a screenshot-based template for editable data | Compose native data components or use a parameterized renderer. |
| Proposing array values without producing or inspecting the result | Render the changed native objects and inspect the artifact. |
| Treating neutral person slots as person-free | Remove or redesign them for strict no-person output. |
| Fixing compatibility by flattening | Report the blocker and preserve the native asset. |
