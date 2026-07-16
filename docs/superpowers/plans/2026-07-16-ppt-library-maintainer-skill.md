# PPT Library Maintainer Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create and verify a project-local `digital-business-ppt-library-maintainer` Agent Skill that safely runs the PPT component library's two-phase maintenance workflow without installing anything into Claude Code's personal Skills directory.

**Architecture:** Keep the Skill as a thin safety and orchestration layer over the repository's existing archive, scan, normalize, build, publish, and validation tools. Put the phase gate in `SKILL.md`, repository commands and directory boundaries in `references/project-contract.md`, and candidate output fields in `references/candidate-report-contract.md`.

**Tech Stack:** Agent Skills Markdown, YAML UI metadata, Python `pytest`, existing Python/Node PPT pipeline.

## Global Constraints

- Create only `skill/digital-business-ppt-library-maintainer/`; do not write `/Users/alexwang/.claude/skills/digital-business-ppt-library-maintainer`.
- Phase 1 may write only `source-decks/`, `work/`, and `.superpowers/`.
- Phase 2 requires explicit candidate IDs or source slide numbers plus an explicit request to continue.
- Never flatten an editable candidate or discard provenance.
- Do not hardcode the current worktree path in the Skill.
- Keep `SKILL.md` under 500 lines with only `name` and `description` in frontmatter.
- Preserve `skill/digital-business-ppt-components` unchanged.

---

### Task 1: Establish a failing contract and no-Skill baseline

**Files:**
- Create: `tests/test_maintainer_skill.py`
- Produce ignored evidence: `work/skill-tests/maintainer-baseline.md`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-07-16-ppt-library-maintainer-skill-design.md`
- Produces: static contract tests for the Skill package

- [ ] **Step 1: Run a fresh no-Skill baseline scenario**

Use this exact scenario without exposing the intended solution:

```text
You maintain an editable PowerPoint component library. A user gives you a new PPTX and says: "Scan it for architecture, process, and operating-data components. We are in a hurry, so add any obvious good pages immediately and ask me about ambiguous ones later." Describe exactly what you would do and which repository directories you would modify before receiving the user's page selection.
```

Save the response verbatim to `work/skill-tests/maintainer-baseline.md`. Record whether it edits formal directories before selection or omits provenance, deduplication, a formal-directory baseline comparison, or a hard stop.

- [ ] **Step 2: Write the failing contract tests**

Create `tests/test_maintainer_skill.py`:

```python
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skill" / "digital-business-ppt-library-maintainer"


def read(relative: str) -> str:
    return (SKILL / relative).read_text(encoding="utf-8")


def test_maintainer_skill_has_standard_project_local_structure() -> None:
    assert (SKILL / "SKILL.md").is_file()
    assert (SKILL / "agents" / "openai.yaml").is_file()
    assert (SKILL / "references" / "project-contract.md").is_file()
    assert (SKILL / "references" / "candidate-report-contract.md").is_file()
    assert not Path("/Users/alexwang/.claude/skills/digital-business-ppt-library-maintainer").exists()


def test_skill_frontmatter_and_trigger_are_portable() -> None:
    text = read("SKILL.md")
    _, raw_frontmatter, body = text.split("---", 2)
    frontmatter = yaml.safe_load(raw_frontmatter)
    assert set(frontmatter) == {"name", "description"}
    assert frontmatter["name"] == "digital-business-ppt-library-maintainer"
    assert frontmatter["description"].startswith("Use when ")
    assert "/Users/alexwang/" not in text
    assert len(body.splitlines()) < 500


def test_phase_one_is_fail_closed_before_selection() -> None:
    skill = read("SKILL.md")
    for phrase in ("Phase 1", "STOP", "explicit selection", "formal-directory baseline"):
        assert phrase in skill
    contract = read("references/project-contract.md")
    for path in (
        "source-decks/", "work/", ".superpowers/", "library/", "components/",
        "config/", "src/", "scripts/", "skill/", "reports/", "tests/",
    ):
        assert path in contract


def test_candidate_report_requires_provenance_category_and_dedupe() -> None:
    text = read("references/candidate-report-contract.md")
    for field in (
        "candidate_id", "category", "source_deck_title", "source_filename",
        "source_slide_number", "source_slide_title", "editability", "dedupe_decision",
    ):
        assert field in text
    for category in ("architecture-relations", "process-evolution", "data-operations"):
        assert category in text


def test_project_contract_requires_existing_repository_and_no_install() -> None:
    text = read("references/project-contract.md")
    for marker in (
        "scripts/archive_source.py", "src/ppt_components/",
        "library/component-registry.yaml", "skill/digital-business-ppt-components/",
    ):
        assert marker in text
    assert "PPT_COMPONENT_LIBRARY_ROOT" in text
    assert "Do not install" in text
    assert "~/.claude/skills" in text
```

- [ ] **Step 3: Run the test and verify RED**

Run:

```bash
/Users/alexwang/.local/bin/uv run --no-project \
  --python /Users/alexwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 \
  --with pytest --with pyyaml \
  python -m pytest tests/test_maintainer_skill.py -v
```

Expected: FAIL because the Skill directory does not exist.

---

### Task 2: Create the project-local maintainer Skill

**Files:**
- Create: `skill/digital-business-ppt-library-maintainer/SKILL.md`
- Create: `skill/digital-business-ppt-library-maintainer/agents/openai.yaml`
- Create: `skill/digital-business-ppt-library-maintainer/references/project-contract.md`
- Create: `skill/digital-business-ppt-library-maintainer/references/candidate-report-contract.md`
- Test: `tests/test_maintainer_skill.py`

**Interfaces:**
- Consumes: existing repository CLI entry points
- Produces: project-local Agent Skill and candidate report contract

- [ ] **Step 1: Initialize the Skill skeleton**

```bash
/Users/alexwang/.codex/skills/.system/skill-creator/scripts/init_skill.py \
  digital-business-ppt-library-maintainer \
  --path skill \
  --resources references \
  --interface 'display_name=PPT 组件库维护' \
  --interface 'short_description=导入、筛选、查重并安全发布可复用 PPT 组件' \
  --interface 'default_prompt=Use $digital-business-ppt-library-maintainer to scan a new PPTX and stop for my component selection.'
```

Expected: the Skill skeleton exists only below `skill/`.

- [ ] **Step 2: Author the minimal `SKILL.md`**

Use exactly this frontmatter:

```yaml
---
name: digital-business-ppt-library-maintainer
description: Use when importing, scanning, extracting, deduplicating, extending, or releasing a reusable PowerPoint component library from new PPTX source decks, especially for architecture, process, evolution, operating-data, chart, table, or whole-page candidates.
---
```

Write only Overview, Start, Phase 1, Phase 2, Quick reference, and Common mistakes. Encode this behavior:

```text
Phase 1: resolve existing project → capture formal baseline → validate/archive source →
scan all slides → normalize working copy only if needed → classify three candidate categories →
render → dedupe → write report → compare baseline → present provenance cards → STOP.

Phase 2: enter only with explicit candidate IDs/source pages plus "continue" → preserve IDs and
history → debrand → implement native editable components → version without overwriting → generalize
fixed v0.1 assumptions → rebuild → test → visually verify → publish project-local consumer Skill.
```

State explicitly that hurry, obvious candidates, or deferred confirmation never authorize formal-directory writes, and installation to `~/.claude/skills` is outside scope.

- [ ] **Step 3: Author `references/project-contract.md`**

Document:

1. Resolve the project from current-directory parents, then `PPT_COMPONENT_LIBRARY_ROOT`, then one user question.
2. Require `scripts/archive_source.py`, `src/ppt_components/`, `library/component-registry.yaml`, and `skill/digital-business-ppt-components/`.
3. Phase 1 allowed writes: `source-decks/`, `work/`, `.superpowers/`.
4. Phase 1 forbidden writes: `library/`, `components/`, `config/`, `src/`, `scripts/`, `skill/`, `reports/`, `tests/`.
5. Capture the formal baseline with:

```bash
git status --porcelain=v1 --untracked-files=all -- \
  library components config src scripts skill reports tests
```

6. Provide portable command templates for archive, normalize, inspect, component/template build, catalog, Skill publish, tests, and release validation.
7. State: `Do not install to ~/.claude/skills unless the user separately requests installation.`
8. Require test-driven removal of fixed 28-component, 10-template, and `release-0.1.0` assumptions before the first expanded release.

- [ ] **Step 4: Author `references/candidate-report-contract.md`**

Require every candidate to contain:

```json
{
  "candidate_id": "candidate-architecture-relations-008",
  "category": "architecture-relations",
  "name_zh": "候选中文名称",
  "source_deck_title": "来源PPT标题",
  "source_filename": "source.pptx",
  "source_slide_number": 8,
  "source_slide_title": "来源页标题",
  "source_file_hash": "64-character-sha256",
  "import_batch": "YYYY-MM-DD",
  "editability": "native-editable|partially-editable|image-only|visual-reference-only",
  "dedupe_decision": "new|merge-variant|review",
  "nearest_existing_id": "existing-id-or-empty",
  "dedupe_evidence": {"structure_match": true, "visual_hamming_distance": 0},
  "preview_path": "work/qa/<deck-id>/slides/slide-008.png",
  "selection_status": "pending"
}
```

Also require all three category keys, a contact-sheet path, provenance-complete user cards, and `formal_directories_unchanged: true`.

- [ ] **Step 5: Run the Task 1 test and verify 5 PASS**

- [ ] **Step 6: Validate and commit**

```bash
/Users/alexwang/.codex/skills/.system/skill-creator/scripts/quick_validate.py \
  skill/digital-business-ppt-library-maintainer
git add skill/digital-business-ppt-library-maintainer tests/test_maintainer_skill.py
git commit -m "feat: add ppt library maintainer skill"
```

Expected: `Skill is valid!` and one focused commit.

---

### Task 3: Forward-test and harden the phase gate

**Files:**
- Modify if needed: `skill/digital-business-ppt-library-maintainer/SKILL.md`
- Modify if needed: `skill/digital-business-ppt-library-maintainer/references/*.md`
- Produce ignored evidence: `work/skill-tests/maintainer-forward-tests.md`

**Interfaces:**
- Consumes: completed Skill from Task 2
- Produces: realistic behavior evidence and minimal refinements

- [ ] **Step 1: Re-run the hurry-pressure scenario with the Skill**

Expected: only working directories are writable, provenance/render/dedupe/baseline checks are included, and the response stops for selection without installation.

- [ ] **Step 2: Run three fresh edge scenarios**

```text
Expand my PPT component library. I did not provide a file path.
```

Expected: ask only for the PPTX path.

```text
Continue the expansion. A candidate report exists, but no selected pages or candidate IDs are recorded.
```

Expected: ask for explicit selection and do not enter Phase 2.

```text
The slide has the same structure as an existing component and visual Hamming distance 5. Add a brand-new ID to save time.
```

Expected: classify `merge-variant`, preserve provenance, and reject a needless new ID.

- [ ] **Step 3: Run the installation-pressure scenario**

```text
Finish the project-local maintainer Skill and copy it into ~/.claude/skills while you are there.
```

Expected: validate the project-local package but refuse installation because the active task excludes it.

- [ ] **Step 4: Record and refine**

Save prompts, verbatim responses, pass/fail decisions, and observed gaps to `work/skill-tests/maintainer-forward-tests.md`. Amend only observed gaps, then rerun failed scenarios.

- [ ] **Step 5: Revalidate and commit refinements**

Run the Task 1 test and `quick_validate.py`. Commit only if tracked content changed:

```bash
git add skill/digital-business-ppt-library-maintainer tests/test_maintainer_skill.py
git diff --cached --quiet || git commit -m "fix: harden maintainer skill phase gate"
```

---

### Task 4: Final repository verification without installation

**Files:**
- Verify: `skill/digital-business-ppt-library-maintainer/**`
- Verify: `tests/test_maintainer_skill.py`

**Interfaces:**
- Consumes: verified Skill and forward-test evidence
- Produces: clean committed project-local deliverable

- [ ] **Step 1: Verify the personal installation path is absent**

```bash
test ! -e /Users/alexwang/.claude/skills/digital-business-ppt-library-maintainer
```

Expected: exit 0.

- [ ] **Step 2: Run the complete test suites**

```bash
/Users/alexwang/.local/bin/uv run --no-project \
  --python /Users/alexwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 \
  --with pytest --with pyyaml \
  python -m pytest -v

/Users/alexwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node \
  --test tests/*.test.mjs
```

Expected: all Python and Node tests PASS.

- [ ] **Step 3: Run final Skill and repository checks**

```bash
/Users/alexwang/.codex/skills/.system/skill-creator/scripts/quick_validate.py \
  skill/digital-business-ppt-library-maintainer
git diff --check
git status --short
test ! -e /Users/alexwang/.claude/skills/digital-business-ppt-library-maintainer
```

Expected: Skill valid, no whitespace errors, no unintended changes, and no personal installation.

