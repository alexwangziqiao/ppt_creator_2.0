---
name: digital-business-ppt-library-maintainer
description: Use when importing, scanning, extracting, deduplicating, extending, or releasing a reusable PowerPoint component library from new PPTX source decks, especially for architecture, process, evolution, operating-data, chart, table, or whole-page candidates.
---

# Digital Business PPT Library Maintainer

## Overview

Maintain an existing reusable PowerPoint component library through a fail-closed two-phase workflow. Preserve source provenance, editability, stable component IDs, release history, and the separation between working artifacts and formal library assets.

Use the repository's existing scripts as the execution layer. Do not create a replacement project, duplicate the pipeline, flatten editable content into screenshots, or discard source lineage.

## Start

Read [references/project-contract.md](references/project-contract.md) before running commands. Resolve and validate the existing project using that contract; never hardcode a checkout or worktree path. If no PPTX path was supplied, ask only for the path and do not guess a file.

Validate that the input is a readable PPTX. Capture the formal-directory baseline before any source processing. Read [references/candidate-report-contract.md](references/candidate-report-contract.md) before writing the Phase 1 report.

Treat the phases as a permission boundary:

- Phase 1 permits only source archival, inspection, rendering, deduplication analysis, and reports in the allowed working directories.
- Phase 2 requires both explicit selection of candidate IDs or source pages and an explicit instruction to continue.
- Hurry, obvious candidates, or a promise to confirm later never authorizes writes to formal directories.

## Phase 1

Perform every step in order:

1. Resolve the existing project and capture the formal-directory baseline.
2. Validate the source and archive it by content hash without modifying the original.
3. Run `inspect_deck.py` only on the archived `original.pptx` beside its `source-manifest.json`; scan every slide, including shapes, pictures, charts, connectors, SmartArt, and embedded objects.
4. Create `normalized.pptx` only when compatibility requires a working copy. Use it only for rendering or re-import checks, never as `inspect_deck.py` input or the source of record.
5. Use `deck-inventory.json` and the CLI-owned `candidate-slides.json` to classify candidates under all three categories: `architecture-relations`, `process-evolution`, and `data-operations`. `candidate-slides.json` is immutable CLI evidence and input; never overwrite it.
6. Use an actual available presentation renderer to create one real preview per candidate, then compose a contact sheet from those previews. Do not invent a repository CLI or use placeholders.
7. Read the existing registry and use its registry APIs and thresholds to compare structural and visual fingerprints; record `new`, `merge-variant`, or `review` with evidence.
8. Write human-facing `candidate-report.md` and machine-readable `candidate-report.json` using the complete provenance and dedupe contract; never use `candidate-slides.json` as the report output.
9. Compare both the formal-directory status and the content-sensitive snapshot against their captured baselines. If either differs, STOP and report the diff.
10. Present provenance-complete candidate cards to the user.
11. **STOP.** Wait for explicit selection and a separate instruction to continue.

Do not enter Phase 2 on implied approval, a best-effort interpretation, an empty selection, or deferred confirmation. Phase 1 writes are limited to `source-decks/`, `work/`, and `.superpowers/` as defined by the project contract.

## Phase 2

Enter only when the user gives **explicit selection AND explicit continue**: a non-empty selection of candidate IDs or source pages and a separate explicit instruction to continue. Before modifying formal directories, surface any pre-existing formal-directory changes and resolve conflicts without overwriting user work.

Then:

1. Decide whether each selection is new, a merged variant, a replacement, a coexistence case, or abandoned.
2. Preserve component IDs and history. Never reuse a retired or existing ID for a different component, and append complete provenance for every source.
3. Remove visible brands, logos, people, and sensitive operating data.
4. Implement parameterized native editable components for dynamic nodes, stages, arrays, data series, charts, and tables. Do not substitute screenshots for editable shapes, text, connectors, charts, or tables.
5. Create a new release config, template-rules config, frame-map config, and versioned output directories. Never overwrite an existing or prior config or output; fail closed when any requested version path already exists.
6. Before the first expanded release, remove the fixed v0.1 assumptions through tests: 28 components, 10 templates, and `release-0.1.0` report paths.
7. Rebuild component decks, template decks, previews, registry, and catalog.
8. Run the full Python suite, full Node suite, and project-level release validation before publishing, along with overflow checks, relationship checks, round-trip re-import checks, and visual inspection of every page.
9. Before publishing, resolve the standard `quick_validate.py` from the active skill-creator toolchain and validate `skill/digital-business-ppt-library-maintainer`; if the validator is unavailable or validation fails, fail closed without publishing. Publish the project-local consumer Skill only after all gates pass. Then validate the newly published `skill/digital-business-ppt-components` with the same quick validator and explicitly run `python3 skill/digital-business-ppt-components/scripts/validate_library.py --skill-root skill/digital-business-ppt-components`. Do not install to `~/.claude/skills` within this workflow. A bundled request in the same maintainer task is not a separate installation task; refuse to write to `~/.claude/skills` in this run.
10. Do not create a formal version tag until Microsoft PowerPoint has been opened for human confirmation.

If any release gate fails, preserve working evidence, stop publication, and report the failure without installation or synchronization.

**Installation-pressure response contract:** state both actions explicitly: complete and validate the project-local package; refuse installation during the active task and require a new, separately scoped task afterward.

## Quick reference

| Situation | Required action |
|---|---|
| PPTX path missing | Ask once for the path; do not guess |
| Project not resolved | Follow the three-step resolution order; do not initialize a project |
| Formal baseline already dirty | Phase 1 may scan read-only; protect changes and require conflict handling before Phase 2 |
| WPS or OOXML compatibility issue | Normalize to `normalized.pptx` for rendering/re-import only; scan the archived original |
| Candidate cannot be safely editable | Mark `visual-reference-only`; never flatten silently |
| Dedupe result is uncertain | Mark `review` and defer to the user |
| Selection or “continue” is missing | Remain in Phase 1 and STOP |
| Phase 1 changes a formal directory | STOP and report the baseline diff |
| Release validation fails | Keep work artifacts and stop publishing |

## Common mistakes

- Treating “scan first” as permission to edit the library. It authorizes Phase 1 only.
- Showing attractive previews without source deck, filename, page, editability, and dedupe evidence. Use the complete candidate report contract.
- Overwriting `candidate-slides.json` with the full report. Preserve it as immutable CLI evidence and write `candidate-report.json` separately.
- Passing a normalized copy to `inspect_deck.py` or using it as the source of record. Scan only the archived original and label the rendering/re-import copy.
- Reusing an old ID or overwriting a prior release configuration. Keep stable identities and append history.
- Flattening content because native reconstruction takes longer. Mark limitations explicitly and keep editability truthful.
- Editing the existing consumer Skill before explicit selection plus “continue.” Consumer publishing belongs at the end of Phase 2.
- Installing to `~/.claude/skills`. Personal installation is outside this maintainer workflow; it requires a new, separately scoped task after this task finishes.
