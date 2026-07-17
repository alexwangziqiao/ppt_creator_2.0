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

Before Phase 1, retain the brief's exact status command and add a content-sensitive snapshot. The status output shows paths and states; the snapshot hashes the complete tracked diff bytes from `git diff --binary HEAD -- <formal paths>` plus every existing non-ignored untracked file path and content returned by `git ls-files --others --exclude-standard -z -- <formal paths>`. Ignored files are not covered by this snapshot; do not claim that they are. This gate protects tracked files and non-ignored untracked files in the formal paths.

```bash
FORMAL_PATHS=(library components config src scripts skill reports tests)
FORMAL_STATUS_BEFORE="work/inspection/$DECK_ID/formal-status-before.txt"
FORMAL_STATUS_AFTER="work/inspection/$DECK_ID/formal-status-after.txt"
FORMAL_SNAPSHOT_BEFORE="work/inspection/$DECK_ID/formal-snapshot-before.sha256"
FORMAL_SNAPSHOT_AFTER="work/inspection/$DECK_ID/formal-snapshot-after.sha256"
mkdir -p "$(dirname "$FORMAL_STATUS_BEFORE")"

git status --porcelain=v1 --untracked-files=all -- \
  library components config src scripts skill reports tests >"$FORMAL_STATUS_BEFORE"

capture_formal_state() {
  status_path="$1"
  snapshot_path="$2"
  git status --porcelain=v1 --untracked-files=all -- \
    library components config src scripts skill reports tests >"$status_path"
  python3 - "$snapshot_path" "${FORMAL_PATHS[@]}" <<'PY'
import hashlib
import os
from pathlib import Path
import subprocess
import sys

output = Path(sys.argv[1])
formal_paths = sys.argv[2:]
digest = hashlib.sha256()

def add(label: bytes, payload: bytes) -> None:
    for part in (label, payload):
        digest.update(len(part).to_bytes(8, "big"))
        digest.update(part)

tracked_diff = subprocess.run(
    ["git", "diff", "--binary", "HEAD", "--", *formal_paths],
    check=True,
    stdout=subprocess.PIPE,
).stdout
add(b"tracked-diff", tracked_diff)

untracked = subprocess.run(
    ["git", "ls-files", "--others", "--exclude-standard", "-z", "--", *formal_paths],
    check=True,
    stdout=subprocess.PIPE,
).stdout
for raw_path in sorted(path for path in untracked.split(b"\0") if path):
    path = Path(os.fsdecode(raw_path))
    if path.is_symlink():
        kind = b"symlink"
        content = os.fsencode(os.readlink(path))
    else:
        kind = b"file"
        content = path.read_bytes()
    add(b"untracked-path", raw_path)
    add(b"untracked-kind", kind)
    add(b"untracked-content", content)

output.write_text(digest.hexdigest() + "\n", encoding="ascii")
PY
}

capture_formal_state "$FORMAL_STATUS_BEFORE" "$FORMAL_SNAPSHOT_BEFORE"
```

After writing the candidate report, run `capture_formal_state "$FORMAL_STATUS_AFTER" "$FORMAL_SNAPSHOT_AFTER"`. Set `formal_directories_unchanged: true` only when **both** status files are byte-for-byte identical and both snapshot digests are identical:

```bash
cmp -s "$FORMAL_STATUS_BEFORE" "$FORMAL_STATUS_AFTER" &&
  cmp -s "$FORMAL_SNAPSHOT_BEFORE" "$FORMAL_SNAPSHOT_AFTER"
```

If either comparison fails, set the gate to `false`, stop, report the status/digest difference, and do not enter Phase 2. Existing formal-directory changes may remain untouched during read-only scanning, but must be surfaced and explicitly handled before Phase 2.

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
TEMPLATE_RULES_CONFIG="config/template-rules-${VERSION}.json"
FRAME_MAP_CONFIG="config/frame-map-${VERSION}.json"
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
NORMALIZED_PPTX="work/normalized/$DECK_ID/normalized.pptx"
TEMPLATE_INPUT_PPTX="$ARCHIVED_PPTX"
```

`inspect_deck.py` accepts only the archived `original.pptx` with its adjacent `source-manifest.json`; its hash and slide count gates depend on that pair. Normalize only when rendering and re-import require a compatibility working copy. Never overwrite the source or archived file, and do not pass `normalized.pptx` to `inspect_deck.py`. Keep `TEMPLATE_INPUT_PPTX` set to the archived original by default. Set `NEEDS_NORMALIZATION=1` only after recording a real compatibility failure. Only after `normalize_wps.py` actually generates a readable OOXML presentation and the verification below succeeds may the template input switch to `$NORMALIZED_PPTX`:

```bash
NEEDS_NORMALIZATION="0"
if [ "$NEEDS_NORMALIZATION" = "1" ]; then
  python3 scripts/normalize_wps.py \
    "$ARCHIVED_PPTX" \
    --out-dir "work/normalized/$DECK_ID"

  # Verify normalized.pptx exists and contains the required OOXML parts.
  python3 - "$NORMALIZED_PPTX" <<'PY'
from pathlib import Path
import sys
from zipfile import ZipFile

path = Path(sys.argv[1])
if not path.is_file() or path.stat().st_size == 0:
    raise SystemExit("normalized PPTX was not generated")
with ZipFile(path) as package:
    names = set(package.namelist())
    required = {"[Content_Types].xml", "ppt/presentation.xml"}
    if not required.issubset(names):
        raise SystemExit("normalized PPTX failed OOXML validation")
PY
  TEMPLATE_INPUT_PPTX="$NORMALIZED_PPTX"
fi
```

Scan every archived slide first. After the agent identifies a Phase 1 candidate shortlist, rerun the same archived original with `--selected-slides` to materialize that shortlist in `candidate-slides.json`; this flag does not constitute user selection or authorize Phase 2:

```bash
python3 scripts/inspect_deck.py \
  "$ARCHIVED_PPTX" \
  --out-dir "work/inspection/$DECK_ID"

python3 scripts/inspect_deck.py \
  "$ARCHIVED_PPTX" \
  --out-dir "work/inspection/$DECK_ID" \
  --selected-slides "$CANDIDATE_SLIDE_NUMBERS"
```

The first invocation creates `deck-inventory.json`; the shortlist invocation creates a populated `candidate-slides.json`. Both retain the archived manifest provenance. `candidate-slides.json` is immutable CLI evidence and input; never overwrite it.

## Phase 1 responsibility boundary

The repository CLI executes only the operations it actually implements:

| Existing CLI | Phase 1 responsibility |
|---|---|
| `scripts/archive_source.py` | Validate, hash, and archive the source as `original.pptx` plus `source-manifest.json`. |
| `scripts/normalize_wps.py` | Produce `normalized.pptx` for rendering and re-import compatibility only. |
| `scripts/inspect_deck.py` | Scan the archived original and write `deck-inventory.json` plus `candidate-slides.json`. |

There is no repository CLI for candidate classification, rendering, contact sheet composition, deduplication, or candidate-report authoring. The agent must compose those steps from real evidence rather than inventing commands:

1. Read every slide in `deck-inventory.json`. Use titles, text runs, object counts, bounds, parts, blockers, and editability to assign candidate slides to `architecture-relations`, `process-evolution`, or `data-operations`; then materialize the shortlist as `candidate-slides.json` with the archived-only command above.
2. Render the shortlisted slide numbers with an actual available presentation renderer. Use `normalized.pptx` only if compatibility requires it; otherwise render the archived original. Save actual rendered slide PNG files, one per candidate, below `work/qa/$DECK_ID/slides/`, and record the exact renderer, version, input file, and invocation in the report. A placeholder, copied registry preview, or fabricated path is not evidence.
3. Compose the contact sheet at `work/qa/$DECK_ID/contact-sheet.png` from those actual rendered PNG files in candidate order. Verify visually that every shortlisted slide appears once, its label is readable, and the sheet opens successfully.
4. Read `candidate-slides.json` and `library/component-registry.yaml`. For each candidate, create a comparable bounds/layout record, compute `structural_fingerprint`, compute the preview's `difference_hash`, and compare against **every registry record** using `hamming_distance` and `dedupe_decision` from `ppt_components.registry`. The full registry is `registry["components"]` followed by `registry["templates"]`; the current registry has 28 components plus 10 templates, 38 total comparisons per candidate. Always compute the live count. Define one identity for both collections: `existing_id = record["component_id"]` when iterating components, otherwise `existing_id = record["template_id"]` when iterating templates. Partial or early-exit comparison is invalid. Apply the implemented thresholds exactly: matching structure plus distance `0..6` is `merge-variant`; any distance `7..12` is `review`; distance `>=13`, or a structural mismatch at `0..6`, is `new`. For each comparison, construct `selection_sort_key` as `[decision_risk_rank, visual_hamming_distance, structure_rank, existing_id]`, where decision risk ranks are `merge-variant = 0`, `review = 1`, `new = 2`; visual_hamming_distance sorts ascending; structure_match `true` sorts first (`0`, then `1` for false); and existing_id sorts lexicographically ascending. Sort all comparison records by `selection_sort_key` and use the first as `nearest_existing_id`. This final unified-ID tie-break makes selection deterministic across components and templates. Record `comparison_count = len(registry["components"]) + len(registry["templates"])`, the winning `selection_sort_key`, and a `nearest_selection_rationale` that states the ordering and winning values. Keep both structural fingerprints, both visual fingerprints, structure match, distance, exact decision inputs, and result under `dedupe_evidence`; the result must equal top-level `dedupe_decision`. If a registry record cannot be compared, fail closed instead of reporting a partial nearest result. Do not substitute visual judgment for the API result.
5. Agent-author the human-facing `work/inspection/$DECK_ID/candidate-report.md` and machine-readable `work/inspection/$DECK_ID/candidate-report.json` from the candidate report contract. Derive both from the immutable CLI shortlist; do not modify `candidate-slides.json`. Every report record must join the archived manifest provenance, classification, actual preview path, registry evidence, editability, and pending selection state. Run both formal-directory comparisons before setting the formal gate and presenting cards.

## Phase 2 authorization and version boundary

Phase 2 requires **explicit selection AND explicit continue**. Candidate IDs or source pages alone are insufficient, and “continue” without a non-empty explicit selection is insufficient.

Create a new version configuration, template-rules config, frame-map config, and new versioned outputs. Never overwrite an existing or prior release config. `RELEASE_CONFIG`, `TEMPLATE_RULES_CONFIG`, and `FRAME_MAP_CONFIG` must not exist before you create them; if any exists, stop and choose a genuinely new version with the user. Apply the same fail-closed check to `library/releases/$VERSION` and `reports/release-$VERSION` before writing:

```bash
if [ -e "$RELEASE_CONFIG" ] || \
   [ -e "$TEMPLATE_RULES_CONFIG" ] || \
   [ -e "$FRAME_MAP_CONFIG" ] || \
   [ -e "library/releases/$VERSION" ] || \
   [ -e "reports/release-$VERSION" ]; then
  echo "version already exists; refusing to overwrite prior config or outputs" >&2
  exit 1
fi
```

After that gate, build native editable component and template decks into the new version directory:

```bash
node scripts/build_components_deck.mjs \
  --config "$RELEASE_CONFIG" \
  --output "library/releases/$VERSION/editable-components.pptx" \
  --preview-dir "library/releases/$VERSION/previews/components"

node scripts/build_page_templates.mjs \
  --input "$TEMPLATE_INPUT_PPTX" \
  --config "$RELEASE_CONFIG" \
  --rules "$TEMPLATE_RULES_CONFIG" \
  --frame-map "$FRAME_MAP_CONFIG" \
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

Before publishing, run the focused contract tests, full Python suite, full Node suite, and project-level release validation with version-specific outputs:

```bash
python3 -m pytest tests/test_maintainer_skill.py -v
python3 -m pytest -v
npm run test:node

python3 scripts/validate_library.py \
  --library library \
  --skill skill/digital-business-ppt-components \
  --output "reports/release-$VERSION/validation-report.json" \
  --visual-qa-input "work/qa/release-$VERSION/visual-qa.json" \
  --qa-dir "work/qa/release-$VERSION/validation"
```

Every command must pass before publication. Never rely on the default `release-0.1.0` report path for an expanded release.

Also resolve `QUICK_VALIDATE_PY` from the standard `quick_validate.py` bundled with the **active skill-creator toolchain**; do not hardcode a checkout, worktree, username, or personal runtime path. If that validator is unavailable or the project-local maintainer Skill fails validation, fail closed and do not publish, tag, install, or synchronize:

```bash
if [ -z "${QUICK_VALIDATE_PY:-}" ] || [ ! -f "$QUICK_VALIDATE_PY" ]; then
  echo "active skill-creator quick_validate.py unavailable; fail closed" >&2
  exit 1
fi
python3 "$QUICK_VALIDATE_PY" skill/digital-business-ppt-library-maintainer
```

Publish the consumer Skill only after validation passes. Keep the destination project-local:

```bash
python3 scripts/publish_skill.py \
  --project-root "$PROJECT_ROOT" \
  --destination "$PROJECT_ROOT/skill/digital-business-ppt-components"
```

After publishing, validate the newly published project-local consumer Skill explicitly with the already resolved standard validator, then run its packaged validator:

```bash
python3 "$QUICK_VALIDATE_PY" skill/digital-business-ppt-components
python3 skill/digital-business-ppt-components/scripts/validate_library.py --skill-root skill/digital-business-ppt-components
```

All three Skill validation commands must pass against their project-local directories.

## Expanded-release prerequisite

Before the first expanded release, use test-driven changes to remove every fixed v0.1 assumption from the implementation and its tests:

- the exact 28-component requirement;
- the exact 10-template requirement and fixed source-slide list;
- the default or embedded `release-0.1.0` report path.

Write failing tests for variable component counts, variable template counts, and version-specific validation output before changing production code. Rebuild and run the complete test and release-validation suites afterward.

Do not install to `~/.claude/skills` in this workflow. A bundled request in the same maintainer task is not a separate installation task; refuse to write to `~/.claude/skills` in this run. Personal installation requires a new, separately scoped task after the maintainer task finishes.
