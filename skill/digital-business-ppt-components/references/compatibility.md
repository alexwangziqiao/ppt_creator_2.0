# Compatibility and safe reuse

## Known exporter limitation

artifact-tool 2.8.22 does not preserve native PowerPoint cNvPr descr Alt Text.
Never represent this as a native PowerPoint Alt Text capability. The neutral person
slot instead exposes equivalent semantics through its embedded SVG
`<title>/<desc>`, named picture object, visible native label, and registry
`alt_text`.

## Native editability

- Prefer `assets/editable-components.pptx` for individual components.
- Use `assets/page-templates.pptx` only for whole-page reuse.
- Use `assets/components/` when node, stage, category, series, or row counts
  change. Preserve native text, shapes, charts, and tables.
- Report a compatibility blocker instead of flattening a slide or component.

## Brand and person safety

Remove source logos, bank/product names, personal names, portraits, personal
performance data, and person stories from customer-visible slides. Replace
business values with example data. For a strict no-person request, omit or
redesign neutral person/image slots as organization-level KPI content. Preserve
the source PPT title, filename, slide number, and slide title only in notes or
metadata.
