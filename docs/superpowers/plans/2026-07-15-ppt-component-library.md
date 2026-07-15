# Evolving PPT Component Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reusable workbench that archives and scans good PPTX files, publishes a debranded editable component library, and packages the library as the `digital-business-ppt-components` Codex skill.

**Architecture:** Keep original PPTX files in a local untracked archive. Normalize WPS-authored decks through LibreOffice before importing them with `@oai/artifact-tool`. Preserve ten selected full-page layouts by duplicating normalized source slides, rebuild 28 high-frequency subcomponents as parameterized native PowerPoint objects, then generate one provenance-aware registry, preview gallery, validation report, and installable skill package.

**Tech Stack:** Python 3 with standard library, PyYAML, Pillow and pytest; Node.js ES modules with `@oai/artifact-tool`; LibreOffice headless conversion; OOXML ZIP/XML inspection; Git.

## Global Constraints

- Preserve the source PPTX unchanged in `source-decks/`; never write back to the user-provided file.
- Keep `source-decks/`, `work/`, `outputs/`, and `.superpowers/` out of Git and out of the installable skill.
- Use `@oai/artifact-tool` from plain JavaScript ES modules for PPTX import, native component authoring, rendering, layout export, and PPTX export.
- Do not use `python-pptx`, the legacy Python artifact tool, or direct OOXML mutation to author the released PPTX files.
- Use source slide size 12192000 × 6858000 EMU (13.333 × 7.5 inches / 16:9).
- Use `微软雅黑` as the default Chinese typeface; preserve a fallback list in compatibility notes.
- Use a debranded blue-white palette derived from the source: primary `#006EFF`, secondary `#197ED9`, dark blue `#0048BF`, orange accent `#ED7D31`, cyan comparison `#00CCE2`, neutral text `#2E2E38`, and white `#FFFFFF`.
- Remove 南京银行 branding, names, customer information, portraits, and source business values from released assets; use explicit replaceable slots.
- Preserve source deck title, file name, slide number, slide title, import batch, and SHA-256 hash in every registry record.
- Treat SmartArt, OLE, linked media, unresolvable WPS relationships, and non-editable composites as `visual-reference` rather than silently flattening them.
- Keep component IDs stable and never reuse retired IDs.
- Apply TDD to every Python/Node behavior and commit after each independently testable task.

---

## File Map

```text
ppt_creator/
├── pyproject.toml                         Python package/test configuration
├── package.json                           Node ESM metadata and test commands
├── config/
│   ├── first-release.yaml                 Ten page templates and 28 components
│   └── genericize-rules.yaml              Brand/data replacement policy
├── src/ppt_components/
│   ├── __init__.py
│   ├── models.py                          Typed provenance and registry records
│   ├── archive.py                         Source copy, hashing, deck identity
│   ├── scan.py                            OOXML inventory and candidate scan
│   ├── normalize.py                       WPS → clean PPTX orchestration
│   ├── registry.py                        Registry build, merge, dedupe, versions
│   └── validate.py                        Package, provenance and release checks
├── scripts/
│   ├── archive_source.py                  Archive CLI
│   ├── inspect_deck.py                    Scan CLI
│   ├── normalize_wps.py                   Normalization CLI
│   ├── artifact_import_smoke.mjs          Artifact-tool import verification
│   ├── build_page_templates.mjs           Ten copied/genericized full pages
│   ├── build_components_deck.mjs          Native component showcase deck
│   ├── build_catalog.py                    Registry and preview gallery
│   ├── validate_library.py                 End-to-end validation CLI
│   └── publish_skill.py                    Assemble installable skill folder
├── components/
│   ├── shared/tokens.mjs                  Colors, typography and geometry helpers
│   ├── shared/primitives.mjs              Titles, pills, arrows, cards, tables
│   ├── architecture/*.mjs                 Seven architecture components
│   ├── evolution/*.mjs                    Six process/evolution components
│   └── data/*.mjs                         Ten data/operating components
├── tests/
│   ├── fixtures/                          Small generated PPTX/OOXML fixtures
│   ├── test_models.py
│   ├── test_archive.py
│   ├── test_scan.py
│   ├── test_normalize.py
│   ├── test_registry.py
│   ├── test_validate.py
│   ├── components.test.mjs
│   └── page-templates.test.mjs
├── library/
│   ├── editable-components.pptx
│   ├── page-templates.pptx
│   ├── previews/
│   └── component-registry.yaml
├── reports/release-0.1.0/validation-report.json
├── skill/digital-business-ppt-components/
│   ├── SKILL.md
│   ├── agents/openai.yaml
│   ├── assets/
│   ├── references/
│   └── scripts/
└── docs/superpowers/specs/2026-07-15-ppt-component-library-design.md
```

`source-decks/`, `work/`, and `outputs/` are runtime directories created by the tools and remain untracked.

---

### Task 1: Bootstrap the Test Harness and Domain Model

**Files:**
- Create: `pyproject.toml`
- Create: `package.json`
- Create: `src/ppt_components/__init__.py`
- Create: `src/ppt_components/models.py`
- Create: `tests/test_models.py`

**Interfaces:**
- Produces: `SourceDeck`, `SourceSlide`, `ComponentRecord`, and `LibraryManifest` dataclasses with `to_dict()` methods.
- Consumes: no earlier task interfaces.

- [ ] **Step 1: Write the failing model tests**

```python
from ppt_components.models import ComponentRecord, SourceDeck


def test_component_record_renders_full_provenance_label():
    source = SourceDeck(
        deck_id="data-consumption-growth-v0-3",
        title="数据消费驱动业务增长——数智化产品赋能全行业务实践",
        filename="数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx",
        sha256="a" * 64,
        import_batch="2026-07-15",
        slide_count=77,
    )
    component = ComponentRecord(
        component_id="relation-dual-flywheel-001",
        name_zh="双飞轮运营体系",
        category="architecture",
        keywords=["双飞轮", "运营体系"],
        source=source,
        source_slide_number=13,
        source_slide_title="全面打造数字化产品运营体系",
        editability="native-editable",
        status="selected",
    )
    assert component.provenance_label() == (
        "来源：《数据消费驱动业务增长——数智化产品赋能全行业务实践》｜"
        "数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx｜"
        "第 13 页｜全面打造数字化产品运营体系"
    )


def test_component_id_rejects_uppercase_and_underscores():
    try:
        ComponentRecord.validate_component_id("Relation_Bad_001")
    except ValueError as error:
        assert "lowercase hyphenated" in str(error)
    else:
        raise AssertionError("invalid component id was accepted")
```

- [ ] **Step 2: Run the tests and verify RED**

Run: `python3 -m pytest tests/test_models.py -v`

Expected: FAIL with `ModuleNotFoundError: No module named 'ppt_components'`.

- [ ] **Step 3: Add package configuration and minimal dataclasses**

`pyproject.toml` must set `package-dir = {"" = "src"}`, configure pytest with `pythonpath = ["src"]`, and declare Python 3.11+.

`models.py` must provide this stable public surface:

```python
import re
from dataclasses import asdict, dataclass, field


@dataclass(frozen=True)
class SourceDeck:
    deck_id: str
    title: str
    filename: str
    sha256: str
    import_batch: str
    slide_count: int


@dataclass(frozen=True)
class SourceSlide:
    number: int
    title: str
    shape_count: int
    group_count: int
    picture_count: int
    graphic_frame_count: int
    connector_count: int
    editability: str
    blockers: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ComponentRecord:
    component_id: str
    name_zh: str
    category: str
    keywords: list[str]
    source: SourceDeck
    source_slide_number: int
    source_slide_title: str
    editability: str
    status: str
    variants: list[str] = field(default_factory=list)
    replaceable_fields: list[str] = field(default_factory=list)

    @staticmethod
    def validate_component_id(value: str) -> None:
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value):
            raise ValueError("component_id must be lowercase hyphenated text")

    def provenance_label(self) -> str:
        return (
            f"来源：《{self.source.title}》｜{self.source.filename}｜"
            f"第 {self.source_slide_number} 页｜{self.source_slide_title}"
        )

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(frozen=True)
class LibraryManifest:
    version: str
    source_decks: list[SourceDeck]
    components: list[ComponentRecord]
    templates: list[ComponentRecord]

    def to_dict(self) -> dict[str, object]:
        return asdict(self)
```

`package.json` must contain `"type": "module"` and scripts `test:node` and `test:all`; do not add downloadable dependencies because artifact-tool is supplied by the workspace runtime.

- [ ] **Step 4: Run tests and verify GREEN**

Run: `python3 -m pytest tests/test_models.py -v`

Expected: 2 passed.

- [ ] **Step 5: Commit**

```bash
git add pyproject.toml package.json src/ppt_components tests/test_models.py
git commit -m "feat: add component library domain model"
```

---

### Task 2: Archive Source PPTX Files with Provenance

**Files:**
- Create: `src/ppt_components/archive.py`
- Create: `scripts/archive_source.py`
- Create: `tests/conftest.py`
- Create: `tests/test_archive.py`

**Interfaces:**
- Consumes: `SourceDeck` from Task 1.
- Produces: `archive_source(source: Path, archive_root: Path, import_batch: str, deck_id: str | None = None) -> tuple[SourceDeck, Path]` and `source-manifest.json` beside the archived PPTX.

- [ ] **Step 1: Write failing archive tests**

```python
from pathlib import Path
from ppt_components.archive import archive_source


def test_archive_is_content_addressed_and_idempotent(tmp_path: Path, pptx_fixture: Path):
    first, first_path = archive_source(pptx_fixture, tmp_path / "source-decks", "2026-07-15")
    second, second_path = archive_source(pptx_fixture, tmp_path / "source-decks", "2026-07-15")
    assert first.sha256 == second.sha256
    assert first_path == second_path
    assert first_path.name == "original.pptx"
    assert (first_path.parent / "source-manifest.json").exists()


def test_archive_never_modifies_the_input(tmp_path: Path, pptx_fixture: Path):
    before = pptx_fixture.read_bytes()
    archive_source(pptx_fixture, tmp_path / "source-decks", "2026-07-15")
    assert pptx_fixture.read_bytes() == before
```

- [ ] **Step 2: Verify RED**

Run: `python3 -m pytest tests/test_archive.py -v`

Expected: FAIL because `ppt_components.archive` does not exist.

- [ ] **Step 3: Implement archive behavior**

Use SHA-256 streaming reads, derive `deck_id` from the filename, extract slide count from `docProps/app.xml`, and derive the title from slide 1 text. Store at:

```text
source-decks/<deck-id>/<first-12-hash-chars>/original.pptx
source-decks/<deck-id>/<first-12-hash-chars>/source-manifest.json
```

The CLI contract is:

```bash
python3 scripts/archive_source.py SOURCE.pptx \
  --archive-root source-decks \
  --import-batch 2026-07-15 \
  --deck-id data-consumption-growth-v0-3
```

It must print the manifest path on stdout and exit non-zero for a missing or invalid ZIP/PPTX.

- [ ] **Step 4: Verify GREEN and run the real-source integration check**

Run: `python3 -m pytest tests/test_archive.py -v`

Expected: all archive tests pass.

Run:

```bash
python3 scripts/archive_source.py \
  "/Users/alexwang/Desktop/数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx" \
  --archive-root source-decks \
  --import-batch 2026-07-15 \
  --deck-id data-consumption-growth-v0-3
```

Expected: manifest reports 77 slides, the full deck title, original filename, and a 64-character SHA-256 value.

- [ ] **Step 5: Commit**

```bash
git add src/ppt_components/archive.py scripts/archive_source.py tests/test_archive.py tests/conftest.py
git commit -m "feat: archive source decks with provenance"
```

---

### Task 3: Scan OOXML and Generate Candidate Inventories

**Files:**
- Create: `src/ppt_components/scan.py`
- Create: `scripts/inspect_deck.py`
- Create: `tests/test_scan.py`

**Interfaces:**
- Consumes: archived `original.pptx` and `SourceDeck` manifest.
- Produces: `scan_deck(pptx: Path) -> dict`, `deck-inventory.json`, and `candidate-slides.json`.

- [ ] **Step 1: Write failing scan tests**

```python
from ppt_components.scan import scan_deck


def test_scan_counts_editable_objects_and_slide_titles(pptx_fixture):
    result = scan_deck(pptx_fixture)
    assert result["slide_count"] == 2
    assert result["slides"][0]["title"] == "示例标题"
    assert result["slides"][0]["shape_count"] >= 1
    assert result["slides"][0]["editability"] == "native-editable"


def test_scan_marks_ole_and_smartart_as_visual_reference(unsupported_pptx_fixture):
    result = scan_deck(unsupported_pptx_fixture)
    assert result["slides"][0]["editability"] == "visual-reference"
    assert set(result["slides"][0]["blockers"]) == {"ole", "smartart"}
```

- [ ] **Step 2: Verify RED**

Run: `python3 -m pytest tests/test_scan.py -v`

Expected: FAIL because `ppt_components.scan` does not exist.

- [ ] **Step 3: Implement read-only OOXML scanning**

Parse ZIP entries without rewriting them. Count per slide:

- `<p:sp>` native shapes;
- `<p:grpSp>` groups;
- `<p:pic>` pictures;
- `<p:graphicFrame>` tables/charts;
- `<p:cxnSp>` connectors;
- relationship targets for charts, diagrams, OLE and media;
- all text runs and the first title-like text box;
- shape bounds from `a:xfrm`.

Set editability as:

```python
def classify_editability(parts: set[str], shape_count: int, picture_count: int) -> str:
    if {"ole", "smartart"} & parts:
        return "visual-reference"
    if shape_count == 0 and picture_count > 0:
        return "image-only"
    if picture_count > 0:
        return "partially-editable"
    return "native-editable"
```

The CLI must accept `--selected-slides 3,13,15,18,25,27,29,47,71,76` and preserve both the full inventory and selected subset.

- [ ] **Step 4: Verify GREEN and inspect the real deck**

Run: `python3 -m pytest tests/test_scan.py -v`

Expected: all scan tests pass.

Run:

```bash
python3 scripts/inspect_deck.py \
  source-decks/data-consumption-growth-v0-3/*/original.pptx \
  --out-dir work/inspection \
  --selected-slides 3,13,15,18,25,27,29,47,71,76
```

Expected: 77 slides; selected pages present; totals are consistent with the baseline inventory (approximately 2914 shapes, 385 groups, 405 pictures, 33 graphic frames, 283 connectors).

- [ ] **Step 5: Commit**

```bash
git add src/ppt_components/scan.py scripts/inspect_deck.py tests/test_scan.py
git commit -m "feat: scan pptx structure and candidates"
```

---

### Task 4: Normalize WPS Decks and Prove Artifact-Tool Import

**Files:**
- Create: `src/ppt_components/normalize.py`
- Create: `scripts/normalize_wps.py`
- Create: `scripts/artifact_import_smoke.mjs`
- Create: `tests/test_normalize.py`

**Interfaces:**
- Consumes: archived source deck.
- Produces: `normalize_pptx(source: Path, out_dir: Path) -> Path`, `work/normalized/normalized.pptx`, and an import smoke report.

- [ ] **Step 1: Write failing normalization tests**

```python
from ppt_components.normalize import build_soffice_command


def test_soffice_command_uses_isolated_writable_profile(tmp_path):
    command, env = build_soffice_command(
        source=tmp_path / "source.pptx",
        out_dir=tmp_path / "out",
        profile_dir=tmp_path / "profile",
        cache_dir=tmp_path / "cache",
    )
    assert any(arg.startswith("-env:UserInstallation=file://") for arg in command)
    assert command[-3:] == ["--outdir", str(tmp_path / "out"), str(tmp_path / "source.pptx")]
    assert env["XDG_CACHE_HOME"] == str(tmp_path / "cache")
```

- [ ] **Step 2: Verify RED**

Run: `python3 -m pytest tests/test_normalize.py -v`

Expected: FAIL because `ppt_components.normalize` does not exist.

- [ ] **Step 3: Implement isolated LibreOffice conversion and import smoke test**

The converter must run:

```text
soffice -env:UserInstallation=file://<profile> --headless --convert-to pptx --outdir <out> <source>
```

Set `XDG_CACHE_HOME` to a writable directory. Never overwrite the input. Fail if the output is missing, empty, not a ZIP, or has a different slide count.

`artifact_import_smoke.mjs` must:

```js
const presentation = await PresentationFile.importPptx(await FileBlob.load(input));
const slides = presentation.slides.items;
console.log(JSON.stringify({ slideCount: slides.length }));
if (slides.length !== expected) process.exitCode = 2;
```

- [ ] **Step 4: Verify GREEN and the real 77-slide import**

Run: `python3 -m pytest tests/test_normalize.py -v`

Run:

```bash
python3 scripts/normalize_wps.py \
  source-decks/data-consumption-growth-v0-3/*/original.pptx \
  --out-dir work/normalized
node scripts/artifact_import_smoke.mjs work/normalized/normalized.pptx --expected-slides 77
```

Expected: both commands exit 0 and the smoke report prints `{"slideCount":77}`. If import still fails, stop execution and report the exact shared relationship blocker; do not reconstruct page templates from screenshots.

- [ ] **Step 5: Commit**

```bash
git add src/ppt_components/normalize.py scripts/normalize_wps.py scripts/artifact_import_smoke.mjs tests/test_normalize.py
git commit -m "feat: normalize wps decks for editable import"
```

---

### Task 5: Lock the First-Release Manifest and Style Tokens

**Files:**
- Create: `config/first-release.yaml`
- Create: `config/genericize-rules.yaml`
- Create: `components/shared/tokens.mjs`
- Create: `components/shared/primitives.mjs`
- Create: `tests/components.test.mjs`

**Interfaces:**
- Consumes: selected pages approved in the design.
- Produces: stable manifest of 10 templates and 28 components; shared `TOKENS`, `addTitleBar`, `addPill`, `addArrow`, `addMetric`, and `addCard` helpers.

- [ ] **Step 1: Write failing manifest/token tests**

```js
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TOKENS } from "../components/shared/tokens.mjs";

test("first release contains ten templates and twenty-eight components", async () => {
  const text = await readFile("config/first-release.yaml", "utf8");
  assert.equal((text.match(/^  - template_id:/gm) || []).length, 10);
  assert.equal((text.match(/^  - component_id:/gm) || []).length, 28);
});

test("tokens use the approved debranded palette", () => {
  assert.equal(TOKENS.colors.primary, "006EFF");
  assert.equal(TOKENS.colors.accent, "ED7D31");
  assert.equal(TOKENS.typeface, "微软雅黑");
});
```

- [ ] **Step 2: Verify RED**

Run: `node --test tests/components.test.mjs`

Expected: FAIL because manifest and tokens do not exist.

- [ ] **Step 3: Create the exact first-release manifest**

Templates must map to source slides 3, 13, 27, 29, 47, 76, 15, 18, 25, and 71 with the Chinese names approved in the spec.

Components must be exactly:

```text
frame-titlebar-blue-001
frame-section-divider-001
frame-conclusion-strip-001
info-number-highlight-001
info-label-pill-001
relation-multilayer-foundation-001
relation-capability-flywheel-001
relation-three-layer-architecture-001
relation-dual-flywheel-001
relation-value-chain-001
relation-business-panorama-001
relation-four-domain-foundation-001
evolution-four-stage-cards-001
evolution-progress-arrow-001
process-four-stage-loop-001
process-result-strip-001
process-dual-loop-001
process-loop-node-ring-001
data-kpi-row-001
data-year-over-year-001
data-ranking-table-001
data-person-score-card-001
data-dual-stacked-bar-001
data-three-year-target-001
data-ranking-chart-split-001
data-grouped-bar-001
data-detail-table-001
data-dual-trend-001
```

Each record must contain name, category, keywords, source slide number/title, recommended item count, replaceable fields, and target module export.

`genericize-rules.yaml` must contain:

```yaml
remove_text_patterns:
  - 南京银行
  - 徐小锋
  - 数据消费驱动业务增长
remove_top_right_brand_zone: true
replace_portraits_with: image-slot
replace_business_values_with: example-data
optional_logo_slot: true
```

- [ ] **Step 4: Implement tokens/primitives and verify GREEN**

`TOKENS` must expose slide size `{ width: 1280, height: 720 }`, approved palette, typeface, title/body sizes, margins, radii, and line widths. Every primitive must set `text.style.typeface` explicitly.

Run: `node --test tests/components.test.mjs`

Expected: manifest and token tests pass.

- [ ] **Step 5: Commit**

```bash
git add config components/shared tests/components.test.mjs
git commit -m "feat: define first component release"
```

---

### Task 6: Build and Genericize Ten Native Page Templates

**Files:**
- Create: `scripts/build_page_templates.mjs`
- Create: `tests/page-templates.test.mjs`
- Create: `work/page-templates/template-frame-map.json`
- Create: `library/page-templates.pptx`
- Create: `library/previews/templates/`

**Interfaces:**
- Consumes: `work/normalized/normalized.pptx`, `config/first-release.yaml`, and `config/genericize-rules.yaml`.
- Produces: a ten-slide native `page-templates.pptx`, per-slide PNG/layout evidence, and `page-templates.manifest.json`.

- [ ] **Step 1: Write the failing template builder test**

```js
test("page template deck contains the ten approved source pages", async () => {
  const report = JSON.parse(await readFile("work/qa/page-templates.manifest.json", "utf8"));
  assert.deepEqual(report.sourceSlides, [3, 13, 27, 29, 47, 76, 15, 18, 25, 71]);
  assert.equal(report.slideCount, 10);
  assert.equal(report.remainingBrandMatches.length, 0);
  assert.equal(report.emptyPlaceholderCount, 0);
});
```

- [ ] **Step 2: Verify RED**

Run: `node --test tests/page-templates.test.mjs`

Expected: FAIL because the manifest and builder do not exist.

- [ ] **Step 3: Implement exact slide duplication and genericization**

Create `template-frame-map.json` with ten sequential `outputSlides`, each using `reuseMode: duplicate-slide`, the approved source slide number, a non-empty narrative role, and explicit `editTargets` for every rewrite, replacement, deletion, or bounded logo-slot insertion. Validate that map before authoring. Then use artifact-tool import, `sourceSlide.duplicate()`, `original.delete()`, and `duplicate.moveTo(index)`. Do not rebuild the ten template pages from screenshots.

For each duplicated slide:

1. resolve objects through `presentation.inspect()` and stable IDs;
2. delete exact text/image objects matching brand rules;
3. replace portraits with a neutral inherited image slot or a bounded native slot in the same coordinates;
4. replace business values with example values while preserving font size and alignment;
5. rename the title to the generic structure name;
6. add the provenance label to speaker notes, not visible slide content;
7. export PNG and layout JSON.

The script must fail when it finds `南京银行`, `徐小锋`, a top-right source logo, an empty `<p:ph>` placeholder, or a slide count other than ten in the exported deck.

- [ ] **Step 4: Run builder, visually inspect all ten pages, and verify GREEN**

Run:

```bash
node scripts/build_page_templates.mjs \
  --input work/normalized/normalized.pptx \
  --config config/first-release.yaml \
  --rules config/genericize-rules.yaml \
  --frame-map work/page-templates/template-frame-map.json \
  --output library/page-templates.pptx \
  --workspace work/page-templates
node --test tests/page-templates.test.mjs
```

Expected: ten PNGs, ten layout JSON files, clean brand/placeholder report, and passing test. Inspect every PNG at full size; fix clipping, font fallback, lost connectors, and accidental deletion before committing.

- [ ] **Step 5: Commit**

```bash
git add scripts/build_page_templates.mjs tests/page-templates.test.mjs library/page-templates.pptx library/previews/templates
git commit -m "feat: add debranded native page templates"
```

---

### Task 7: Implement Architecture and Base Components

**Files:**
- Create: `components/architecture/multilayer.mjs`
- Create: `components/architecture/dual-flywheel.mjs`
- Create: `components/architecture/business-panorama.mjs`
- Modify: `tests/components.test.mjs`

**Interfaces:**
- Consumes: `TOKENS` and shared primitives.
- Produces: twelve named renderers covering five base components and seven architecture components. Each renderer accepts `(slide, options)` and returns `{ componentId, objectNames }`.

- [ ] **Step 1: Add failing interface/render tests**

For every base/architecture ID in the manifest, dynamically import its module, call its export on a blank 1280 × 720 slide, and assert:

```js
assert.equal(result.componentId, record.component_id);
assert.ok(result.objectNames.length >= 2);
assert.ok(result.objectNames.every((name) => typeof name === "string"));
```

Export each rendered slide to PNG/layout and assert all objects stay inside `{ left: 0, top: 0, width: 1280, height: 720 }`.

- [ ] **Step 2: Verify RED**

Run: `node --test tests/components.test.mjs --test-name-pattern architecture`

Expected: FAIL on missing modules/exports.

- [ ] **Step 3: Implement the component renderers**

Required structures:

- `multilayer.mjs`: foundation strip, three-layer architecture, and capability flywheel based on source slide 3;
- `dual-flywheel.mjs`: dual flywheel and value chain based on source slide 13;
- `business-panorama.mjs`: four-domain panorama and common foundation based on source slide 27;
- shared primitive exports for title bar, section divider, conclusion strip, number highlight, and label pill.

Use names such as `component:<id>:node:<n>` on every native object. Draw connectors before nodes. Make node labels, colors, item arrays, and optional logo slots configurable. Default examples must be generic Chinese business content.

- [ ] **Step 4: Verify GREEN and inspect previews**

Run: `node --test tests/components.test.mjs --test-name-pattern architecture`

Expected: all architecture/base tests pass and previews show no clipped labels or connector crossings.

- [ ] **Step 5: Commit**

```bash
git add components/architecture components/shared tests/components.test.mjs
git commit -m "feat: add architecture ppt components"
```

---

### Task 8: Implement Process and Evolution Components

**Files:**
- Create: `components/evolution/four-stage.mjs`
- Create: `components/evolution/operating-loop.mjs`
- Create: `components/evolution/dual-loop.mjs`
- Modify: `tests/components.test.mjs`

**Interfaces:**
- Consumes: shared tokens/primitives.
- Produces: six renderers for `evolution-four-stage-cards-001`, `evolution-progress-arrow-001`, `process-four-stage-loop-001`, `process-result-strip-001`, `process-dual-loop-001`, and `process-loop-node-ring-001`.

- [ ] **Step 1: Add failing process render tests**

Test item-count boundaries explicitly:

```js
await assert.rejects(() => renderFourStage(slide, { stages: ["一", "二"] }), /exactly 4/);
const result = renderDualLoop(slide, {
  upper: ["感知", "分析", "决策", "执行"],
  lower: ["反馈", "学习", "优化", "复盘"],
});
assert.equal(result.objectNames.filter((name) => name.includes(":node:")).length, 8);
```

- [ ] **Step 2: Verify RED**

Run: `node --test tests/components.test.mjs --test-name-pattern process`

Expected: FAIL on missing modules.

- [ ] **Step 3: Implement process/evolution renderers**

- `four-stage.mjs`: four numbered cards plus progress arrow from source slide 29;
- `operating-loop.mjs`: four-stage operating loop plus result strip from source slide 47;
- `dual-loop.mjs`: two editable ellipse loops and eight configurable nodes from source slide 76.

All label boxes must preserve one-line stage headings. When copy does not fit, throw a validation error rather than reducing below the token minimum font size.

- [ ] **Step 4: Verify GREEN and inspect previews**

Run: `node --test tests/components.test.mjs --test-name-pattern process`

Expected: six process components pass bounds, naming, item-count, and preview checks.

- [ ] **Step 5: Commit**

```bash
git add components/evolution tests/components.test.mjs
git commit -m "feat: add process and evolution components"
```

---

### Task 9: Implement Data and Operating Components

**Files:**
- Create: `components/data/performance-scorecard.mjs`
- Create: `components/data/target-charts.mjs`
- Create: `components/data/ranking-comparison.mjs`
- Create: `components/data/detail-trend.mjs`
- Modify: `tests/components.test.mjs`

**Interfaces:**
- Consumes: shared tokens/primitives and artifact-tool chart/table APIs.
- Produces: ten data component renderers with editable example datasets.

- [ ] **Step 1: Add failing data tests**

Use the following example dataset and verify native chart/table presence in layout export:

```js
const example = {
  categories: ["区域一", "区域二", "区域三"],
  current: [168, 234, 292],
  comparison: [117, 133, 114],
};
const result = renderGroupedBar(slide, example);
assert.equal(result.componentId, "data-grouped-bar-001");
assert.equal(result.seriesCount, 2);
```

Also assert that person cards use image slots with alt text, not embedded portraits.

- [ ] **Step 2: Verify RED**

Run: `node --test tests/components.test.mjs --test-name-pattern data`

Expected: FAIL on missing data modules.

- [ ] **Step 3: Implement all ten data renderers**

- `performance-scorecard.mjs`: KPI row, year-over-year comparison, ranking table, and generic person score card from slide 15;
- `target-charts.mjs`: dual stacked bars and three-year target path from slide 18;
- `ranking-comparison.mjs`: ranking/chart split and grouped bar comparison from slide 25;
- `detail-trend.mjs`: detail table and dual-series trend from slide 71.

Charts and tables must remain native. Every data renderer accepts arrays instead of hard-coded source values, preserves visible units and comparison basis, and rejects unequal category/series lengths.

- [ ] **Step 4: Verify GREEN and inspect previews**

Run: `node --test tests/components.test.mjs --test-name-pattern data`

Expected: all ten data components pass; chart axes, labels, legends, and tables remain legible at full-slide render size.

- [ ] **Step 5: Commit**

```bash
git add components/data tests/components.test.mjs
git commit -m "feat: add data and operating components"
```

---

### Task 10: Build the Editable Component Deck, Registry, Dedupe, and Gallery

**Files:**
- Create: `scripts/build_components_deck.mjs`
- Create: `src/ppt_components/registry.py`
- Create: `scripts/build_catalog.py`
- Create: `tests/test_registry.py`
- Create: `library/editable-components.pptx`
- Create: `library/component-registry.yaml`
- Create: `library/previews/components/`

**Interfaces:**
- Consumes: the 28 manifest records and module exports.
- Produces: a 28-slide editable showcase deck, 28 PNG previews, structural/visual fingerprints, registry YAML, and static gallery HTML.

- [ ] **Step 1: Write failing registry/dedupe tests**

```python
from ppt_components.registry import dedupe_decision, merge_records


def test_exact_structure_and_close_visual_hash_merge_as_variant():
    decision = dedupe_decision(
        structure_a="shape:4|connector:3|textbox:4",
        structure_b="shape:4|connector:3|textbox:4",
        hamming_distance=4,
    )
    assert decision == "merge-variant"


def test_component_ids_are_never_reused():
    merged = merge_records(existing=[{"component_id": "data-kpi-row-001", "status": "retired"}], incoming=[])
    assert merged[0]["component_id"] == "data-kpi-row-001"
```

- [ ] **Step 2: Verify RED**

Run: `python3 -m pytest tests/test_registry.py -v`

Expected: FAIL because registry code does not exist.

- [ ] **Step 3: Implement component deck and registry build**

`build_components_deck.mjs` creates one labeled slide per component, calls the manifest export, renders PNG/layout, and exports `library/editable-components.pptx`.

`registry.py` computes:

- structural fingerprint from normalized object types, counts and relative bounds;
- 64-bit difference hash from preview PNG;
- `merge-variant` when structural fingerprints match and Hamming distance ≤ 6;
- `review` when Hamming distance is 7–12;
- `new` otherwise.

`build_catalog.py` writes each record with complete provenance and a relative preview path. The gallery must show Chinese name, category, keywords, provenance label, editability, compatibility, and preview.

- [ ] **Step 4: Verify GREEN and inspect all 28 previews**

Run:

```bash
node scripts/build_components_deck.mjs --config config/first-release.yaml --output library/editable-components.pptx --preview-dir library/previews/components
python3 scripts/build_catalog.py --config config/first-release.yaml --library library --version 0.1.0
python3 -m pytest tests/test_registry.py -v
```

Expected: 28-slide deck, 28 previews, 28 registry components, ten registry templates, no duplicate IDs, and a gallery with complete provenance.

- [ ] **Step 5: Commit**

```bash
git add scripts/build_components_deck.mjs src/ppt_components/registry.py scripts/build_catalog.py tests/test_registry.py library
git commit -m "feat: build component catalog and previews"
```

---

### Task 11: Create the Installable Skill with Skill-TDD

**Files:**
- Create: `tests/skill-scenarios.md`
- Create: `skill/digital-business-ppt-components/SKILL.md`
- Create: `skill/digital-business-ppt-components/agents/openai.yaml`
- Create: `skill/digital-business-ppt-components/assets/`
- Create: `skill/digital-business-ppt-components/references/component-registry.yaml`
- Create: `skill/digital-business-ppt-components/references/style-tokens.json`
- Create: `skill/digital-business-ppt-components/references/compatibility.md`
- Create: `skill/digital-business-ppt-components/scripts/validate_library.py`
- Create: `scripts/publish_skill.py`

**Interfaces:**
- Consumes: validated library assets and registry.
- Produces: a self-contained workspace skill package, not yet installed globally.

- [ ] **Step 1: Run baseline skill scenarios without the new skill**

Use `superpowers:writing-skills` and dispatch fresh-context baseline evaluations for these requests:

```text
1. “找一个双飞轮组件表达产品运营体系，并告诉我来源。”
2. “做一个四阶段演进图，节点文字需要可编辑。”
3. “找一个经营排行榜和分组柱状图组合，并替换成三组示例数据。”
4. “把南京银行来源组件用于通用客户汇报，去掉品牌和人物信息。”
```

Record the exact baseline failures in `tests/skill-scenarios.md`: wrong component retrieval, missing provenance, flattened output, or incomplete debranding. Do not author `SKILL.md` before this baseline exists.

- [ ] **Step 2: Initialize the workspace skill**

Run the official initializer:

```bash
python3 /Users/alexwang/.codex/skills/.system/skill-creator/scripts/init_skill.py \
  digital-business-ppt-components \
  --path skill \
  --resources scripts,references,assets \
  --interface display_name="数智化业务 PPT 组件库" \
  --interface short_description="检索并复用可编辑的数智化业务 PPT 组件与版式" \
  --interface default_prompt="使用 $digital-business-ppt-components 为我的业务内容选择可编辑组件或整页版式。"
```

- [ ] **Step 3: Write the minimal skill that fixes observed baseline failures**

`SKILL.md` must stay under 500 lines and use imperative instructions. It must require:

1. search `references/component-registry.yaml` by Chinese intent/keywords;
2. show provenance before selection;
3. prefer the native component deck for editable components and page templates for full-page reuse;
4. use parameterized modules when node/data counts change;
5. apply debranding rules and optional logo slots;
6. render and inspect every changed slide;
7. report compatibility blockers instead of flattening.

Copy only validated library files into `assets/`; do not copy `source-decks/`, `work/`, or the original 138 MB source PPTX.

- [ ] **Step 4: Validate and run the same scenarios with the skill**

Run:

```bash
python3 /Users/alexwang/.codex/skills/.system/skill-creator/scripts/quick_validate.py \
  skill/digital-business-ppt-components
```

Then run the four scenarios in fresh contexts with the skill. Expected results:

- request 1 retrieves `relation-dual-flywheel-001` and cites slide 13;
- request 2 retrieves `evolution-four-stage-cards-001` and keeps editable text;
- request 3 retrieves `data-ranking-chart-split-001` or `data-grouped-bar-001` and accepts arrays;
- request 4 removes source brand/person content and retains provenance in metadata.

- [ ] **Step 5: Commit**

```bash
git add tests/skill-scenarios.md skill scripts/publish_skill.py
git commit -m "feat: package digital business ppt skill"
```

---

### Task 12: End-to-End Release Validation

**Files:**
- Create: `src/ppt_components/validate.py`
- Create: `scripts/validate_library.py`
- Create: `tests/test_validate.py`
- Create: `reports/release-0.1.0/validation-report.json`

**Interfaces:**
- Consumes: both PPTX files, previews, registry, skill package, manifests, normalized source and tests.
- Produces: release `0.1.0` validation report and a clean Git state.

- [ ] **Step 1: Write failing release validation tests**

```python
from ppt_components.validate import validate_release


def test_release_requires_all_assets_and_provenance(tmp_path):
    report = validate_release(tmp_path)
    assert report.status == "fail"
    assert "editable-components.pptx" in report.missing


def test_release_rejects_source_decks_inside_skill(valid_release):
    forbidden = valid_release / "skill/digital-business-ppt-components/assets/original.pptx"
    forbidden.write_bytes(b"bad")
    report = validate_release(valid_release)
    assert "source deck leaked into skill" in report.errors
```

- [ ] **Step 2: Verify RED**

Run: `python3 -m pytest tests/test_validate.py -v`

Expected: FAIL because release validation does not exist.

- [ ] **Step 3: Implement release gates**

Fail validation unless all conditions hold:

- component deck has 28 slides;
- template deck has ten slides;
- registry has 28 unique component IDs and ten template IDs;
- every record has deck title, file name, slide number, slide title, batch and hash;
- every preview path exists;
- no released asset contains `南京银行` or `徐小锋` in text XML;
- no skill path contains `source-decks`, `work`, or `original.pptx`;
- WPS/LibreOffice render succeeds for all slides;
- artifact-tool import/export smoke succeeds for both released decks;
- slide overflow test reports no out-of-bounds objects;
- skill quick validation passes;
- Python and Node test suites pass.

If Microsoft PowerPoint is available, open both released decks and record that no repair prompt appears. If it is unavailable, set `powerpoint_open_check` to `not-run`, stop before tagging the release, and ask the user to perform that check on a PowerPoint-equipped machine. Do not claim PowerPoint compatibility from WPS/LibreOffice rendering alone.

- [ ] **Step 4: Run full verification and visually inspect every slide**

Run:

```bash
python3 -m pytest -v
node --test tests/*.test.mjs
python3 scripts/validate_library.py \
  --library library \
  --skill skill/digital-business-ppt-components \
  --output reports/release-0.1.0/validation-report.json
git diff --check
git status --short
```

Expected: all tests pass, report status is `pass`, 38 slide previews have been inspected individually, and Git shows only the intended validation report before commit. When the PowerPoint check cannot run, expected status is `pass-with-manual-powerpoint-check` and execution pauses before Step 5.

- [ ] **Step 5: Commit the release**

```bash
git add src/ppt_components/validate.py scripts/validate_library.py tests/test_validate.py reports/release-0.1.0/validation-report.json
git commit -m "test: validate ppt component library release"
git tag ppt-components-v0.1.0
```

Do not globally install the skill in this task. Present the validated workspace skill to the user and request approval before copying it to the Codex skills directory.
