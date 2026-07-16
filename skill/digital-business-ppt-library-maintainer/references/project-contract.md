# Existing project and command contract

Use this contract to locate the existing component-library repository, protect formal assets during Phase 1, and call its current CLI entry points portably.

## Resolve the existing project

Resolve one project root in this order:

1. Starting at the current directory, examine each parent and accept the first directory containing every required marker below.
2. If no parent qualifies and `PPT_COMPONENT_LIBRARY_ROOT` is set, resolve that value and accept it only when every marker exists.
3. If neither method succeeds, stop and ask the user one question for the project root. Validate the answer against the same markers.

Required markers:

```text
scripts/archive_source.py
src/ppt_components/
library/component-registry.yaml
skill/digital-business-ppt-components/
```

Do not initialize a new project, choose a partial match, or write into the current directory when resolution fails. After resolution, use paths relative to the validated root:

```bash
cd "$PROJECT_ROOT"
```

## Phase 1 write boundary

Phase 1 may write only within:

```text
source-decks/
work/
.superpowers/
```

Phase 1 must not write within these formal directories:

```text
library/
components/
config/
src/
scripts/
skill/
reports/
tests/
```

Before Phase 1, capture the exact formal-directory baseline and retain its output for comparison:

```bash
git status --porcelain=v1 --untracked-files=all -- \
  library components config src scripts skill reports tests
```

Run the identical command after writing the candidate report. Compare the complete before and after outputs byte-for-byte. If they differ, stop, report the diff, and do not enter Phase 2. Existing formal-directory changes may remain untouched during read-only scanning, but must be surfaced and explicitly handled before Phase 2.

Hurry, apparently obvious candidates, or deferred confirmation never expands the Phase 1 write boundary.

## Portable command templates

Set portable variables from the validated project and the current import. Keep all values quoted.

```bash
PROJECT_ROOT="/validated/project/root"
SOURCE_PPTX="/absolute/path/to/source.pptx"
IMPORT_BATCH="YYYY-MM-DD"
DECK_ID="content-derived-deck-id"
VERSION="next-version"
RELEASE_CONFIG="config/release-${VERSION}.yaml"
cd "$PROJECT_ROOT"
```

Archive the original by content hash and reuse an existing identical archive:

```bash
MANIFEST_PATH="$(python3 scripts/archive_source.py "$SOURCE_PPTX" \
  --archive-root source-decks \
  --import-batch "$IMPORT_BATCH" \
  --deck-id "$DECK_ID")"
ARCHIVE_DIR="${MANIFEST_PATH%/*}"
ARCHIVED_PPTX="$ARCHIVE_DIR/original.pptx"
```

Normalize only when compatibility inspection requires a working copy. Never overwrite the source or archived file:

```bash
python3 scripts/normalize_wps.py \
  "$ARCHIVED_PPTX" \
  --out-dir "work/normalized/$DECK_ID"
```

Inspect the archived or normalized PPTX. Scan all slides first; only use `--selected-slides` after a user selection exists:

```bash
python3 scripts/inspect_deck.py \
  "$ARCHIVED_PPTX" \
  --out-dir "work/inspection/$DECK_ID"

python3 scripts/inspect_deck.py \
  "$ARCHIVED_PPTX" \
  --out-dir "work/inspection/$DECK_ID/selected" \
  --selected-slides "3,8"
```

After the Phase 2 gate, build native editable component and template decks into the new version directory:

```bash
node scripts/build_components_deck.mjs \
  --config "$RELEASE_CONFIG" \
  --output "library/releases/$VERSION/editable-components.pptx" \
  --preview-dir "library/releases/$VERSION/previews/components"

node scripts/build_page_templates.mjs \
  --input "work/normalized/$DECK_ID/source.pptx" \
  --config "$RELEASE_CONFIG" \
  --rules "config/template-rules-${VERSION}.json" \
  --frame-map "config/frame-map-${VERSION}.json" \
  --output "library/releases/$VERSION/page-templates.pptx" \
  --workspace "work/template-build/$VERSION" \
  --preview-dir "library/releases/$VERSION/previews/templates" \
  --qa-dir "work/qa/release-$VERSION"
```

Build the registry and HTML catalog for the selected version:

```bash
python3 scripts/build_catalog.py \
  --config "$RELEASE_CONFIG" \
  --library library \
  --version "$VERSION"
```

Publish the consumer Skill only after validation passes. Keep the destination project-local:

```bash
python3 scripts/publish_skill.py \
  --project-root "$PROJECT_ROOT" \
  --destination "$PROJECT_ROOT/skill/digital-business-ppt-components"
```

Run focused and full tests with a Python 3.11+ environment, followed by the Node suite:

```bash
python3 -m pytest tests/test_maintainer_skill.py -v
python3 -m pytest -v
npm run test:node
```

Run release validation with version-specific outputs; never rely on the default `release-0.1.0` path for an expanded release:

```bash
python3 scripts/validate_library.py \
  --library library \
  --skill skill/digital-business-ppt-components \
  --output "reports/release-$VERSION/validation-report.json" \
  --visual-qa-input "work/qa/release-$VERSION/visual-qa.json" \
  --qa-dir "work/qa/release-$VERSION/validation"
```

## Expanded-release prerequisite

Before the first expanded release, use test-driven changes to remove every fixed v0.1 assumption from the implementation and its tests:

- the exact 28-component requirement;
- the exact 10-template requirement and fixed source-slide list;
- the default or embedded `release-0.1.0` report path.

Write failing tests for variable component counts, variable template counts, and version-specific validation output before changing production code. Rebuild and run the complete test and release-validation suites afterward.

Do not install to ~/.claude/skills unless the user separately requests installation.
