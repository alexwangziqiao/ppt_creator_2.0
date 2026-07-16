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
