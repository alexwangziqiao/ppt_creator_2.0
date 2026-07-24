import json
import re
import subprocess
import sys
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skill" / "digital-business-ppt-library-maintainer"


def read(relative: str) -> str:
    return (SKILL / relative).read_text(encoding="utf-8")


def fenced_text_after(text: str, lead_in: str) -> set[str]:
    match = re.search(
        rf"{re.escape(lead_in)}\s*```text\n(?P<body>.*?)\n```",
        text,
        flags=re.DOTALL,
    )
    assert match is not None, f"missing fenced text block after {lead_in!r}"
    return {
        line.strip()
        for line in match.group("body").splitlines()
        if line.strip()
    }


def json_examples(text: str) -> list[dict]:
    return [
        json.loads(raw)
        for raw in re.findall(r"```json\n(.*?)\n```", text, flags=re.DOTALL)
    ]


def bash_blocks(text: str) -> list[str]:
    return re.findall(r"```bash\n(.*?)\n```", text, flags=re.DOTALL)


def documented_flags(text: str, script: str) -> set[str]:
    return {
        flag
        for block in bash_blocks(text)
        if re.search(rf"(?:python3|node) {re.escape(script)}(?:\s|\\)", block)
        for flag in re.findall(r"--[a-z][a-z0-9-]*", block)
    }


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


def test_openai_interface_metadata_is_valid_and_invokes_the_skill() -> None:
    interface = yaml.safe_load(read("agents/openai.yaml"))["interface"]
    short_description = interface["short_description"]
    assert isinstance(short_description, str)
    assert 25 <= len(short_description) <= 64
    assert "$digital-business-ppt-library-maintainer" in interface["default_prompt"]


def test_phase_one_parses_exact_allowed_and_forbidden_write_sets() -> None:
    contract = read("references/project-contract.md")
    allowed = fenced_text_after(contract, "Phase 1 may write only within:")
    forbidden = fenced_text_after(
        contract, "Phase 1 must not write within these formal directories:"
    )

    assert allowed == {"source-decks/", "work/", ".superpowers/"}
    assert forbidden == {
        "library/",
        "components/",
        "config/",
        "src/",
        "scripts/",
        "skill/",
        "reports/",
        "tests/",
    }
    assert allowed.isdisjoint(forbidden)

    skill = read("SKILL.md")
    for phrase in ("Phase 1", "STOP", "explicit selection", "formal-directory"):
        assert phrase in skill


def test_candidate_report_schema_requires_complete_provenance_and_gates() -> None:
    text = read("references/candidate-report-contract.md")
    examples = json_examples(text)
    envelope = next(example for example in examples if "categories" in example)
    candidate = next(example for example in examples if "candidate_id" in example)

    assert set(envelope["categories"]) == {
        "architecture-relations",
        "process-evolution",
        "data-operations",
    }
    assert {"contact_sheet_path", "formal_directories_unchanged"} <= set(envelope)
    assert envelope["formal_directories_unchanged"] is True

    required_candidate_fields = {
        "candidate_id",
        "category",
        "name_zh",
        "source_deck_title",
        "source_filename",
        "source_slide_number",
        "source_slide_title",
        "source_file_hash",
        "import_batch",
        "editability",
        "dedupe_decision",
        "nearest_existing_id",
        "dedupe_evidence",
        "preview_path",
        "selection_status",
    }
    assert required_candidate_fields <= set(candidate)
    evidence = candidate["dedupe_evidence"]
    assert {
        "candidate_structural_fingerprint",
        "nearest_existing_structural_fingerprint",
        "structure_match",
        "candidate_visual_fingerprint",
        "nearest_existing_visual_fingerprint",
        "visual_hamming_distance",
        "comparison_count",
        "selection_sort_key",
        "nearest_selection_rationale",
        "decision_inputs",
        "decision_result",
    } <= set(evidence)
    registry = json.loads((ROOT / "library/component-registry.yaml").read_text())
    existing_ids = [
        *(record["component_id"] for record in registry["components"]),
        *(record["template_id"] for record in registry["templates"]),
    ]
    assert len(existing_ids) == 60
    assert evidence["comparison_count"] == len(existing_ids)
    assert evidence["selection_sort_key"] == [
        0,
        evidence["visual_hamming_distance"],
        0,
        candidate["nearest_existing_id"],
    ]
    assert evidence["decision_inputs"] == {
        "candidate_structural_fingerprint": evidence[
            "candidate_structural_fingerprint"
        ],
        "nearest_existing_structural_fingerprint": evidence[
            "nearest_existing_structural_fingerprint"
        ],
        "visual_hamming_distance": evidence["visual_hamming_distance"],
    }
    assert evidence["decision_result"] == candidate["dedupe_decision"]
    assert re.fullmatch(r"[0-9a-f]{16}", evidence["candidate_visual_fingerprint"])
    assert re.fullmatch(
        r"[0-9a-f]{16}", evidence["nearest_existing_visual_fingerprint"]
    )
    assert "contact sheet" in text.casefold()
    assert re.search(
        r"formal_directories_unchanged.*only.*status.*snapshot.*match",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )


def test_candidate_report_does_not_overwrite_cli_shortlist_evidence() -> None:
    report_contract = read("references/candidate-report-contract.md")
    project_contract = read("references/project-contract.md")
    skill = read("SKILL.md")

    assert "work/inspection/<deck-id>/candidate-report.md" in report_contract
    assert "work/inspection/<deck-id>/candidate-report.json" in report_contract
    assert re.search(r"candidate-report\.md.*human-facing", report_contract)
    assert re.search(r"candidate-report\.json.*machine-readable", report_contract)
    for text in (report_contract, project_contract, skill):
        assert "candidate-slides.json" in text
        assert re.search(
            r"candidate-slides\.json.*immutable.*CLI.*evidence.*input.*never overwrite",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )


def test_formal_gate_keeps_status_and_adds_content_sensitive_snapshot() -> None:
    text = read("references/project-contract.md")
    assert (
        "git status --porcelain=v1 --untracked-files=all -- \\\n"
        "  library components config src scripts skill reports tests"
    ) in text
    assert "git diff --binary HEAD" in text
    assert "git ls-files --others --exclude-standard -z" in text
    assert "FORMAL_STATUS_BEFORE" in text and "FORMAL_STATUS_AFTER" in text
    assert "FORMAL_SNAPSHOT_BEFORE" in text and "FORMAL_SNAPSHOT_AFTER" in text
    assert 'mkdir -p "$(dirname "$FORMAL_STATUS_BEFORE")"' in text
    assert re.search(
        r"tracked diff.*non-ignored untracked.*path.*content",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert re.search(
        r"ignored files.*not covered",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert re.search(
        r"formal_directories_unchanged.*true.*both.*status.*snapshot.*identical",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )


def test_archived_original_is_scanned_and_normalized_copy_is_render_only() -> None:
    text = read("references/project-contract.md")
    assert 'ARCHIVED_PPTX="$ARCHIVE_DIR/original.pptx"' in text
    assert 'NORMALIZED_PPTX="work/normalized/$DECK_ID/normalized.pptx"' in text
    inspect_inputs = re.findall(
        r"python3 scripts/inspect_deck\.py \\\n\s+\"([^\"]+)\"", text
    )
    assert inspect_inputs
    assert set(inspect_inputs) == {"$ARCHIVED_PPTX"}
    assert "adjacent `source-manifest.json`" in text
    assert "normalized.pptx" in text
    assert "rendering and re-import" in text
    assert "work/normalized/$DECK_ID/source.pptx" not in text
    assert 'TEMPLATE_INPUT_PPTX="$ARCHIVED_PPTX"' in text
    assert re.search(
        r"normalize_wps\.py.*?verify.*?normalized\.pptx.*?"
        r'TEMPLATE_INPUT_PPTX="\$NORMALIZED_PPTX"',
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert '--input "$TEMPLATE_INPUT_PPTX"' in text
    assert '--input "$NORMALIZED_PPTX"' not in text


def test_phase_one_separates_existing_cli_from_agent_composition() -> None:
    text = read("references/project-contract.md")
    for artifact in (
        "deck-inventory.json",
        "candidate-slides.json",
        "library/component-registry.yaml",
    ):
        assert artifact in text
    for cli in ("archive_source.py", "normalize_wps.py", "inspect_deck.py"):
        assert cli in text
    for registry_api in (
        "structural_fingerprint",
        "difference_hash",
        "hamming_distance",
        "dedupe_decision",
    ):
        assert registry_api in text
    assert "0..6" in text and "7..12" in text and ">=13" in text
    assert re.search(
        r"no repository CLI.*classification.*render.*contact sheet.*dedup.*report",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert re.search(
        r"actual rendered.*PNG.*one per candidate.*contact sheet",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert "placeholder" in text.casefold()


def test_nearest_existing_selection_is_full_registry_and_deterministic() -> None:
    project_contract = read("references/project-contract.md")
    report_contract = read("references/candidate-report-contract.md")

    for text in (project_contract, report_contract):
        assert re.search(
            r"every registry record|entire registry|full registry",
            text,
            flags=re.IGNORECASE,
        )
        assert "comparison_count" in text
        assert "selection_sort_key" in text
        assert "nearest_selection_rationale" in text

    assert re.search(
        r"merge-variant.*0.*review.*1.*new.*2",
        project_contract,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert re.search(
        r"visual_hamming_distance.*ascending.*structure_match.*true.*first.*"
        r"existing_id.*lexicographic",
        project_contract,
        flags=re.IGNORECASE | re.DOTALL,
    )
    assert re.search(
        r"sort.*selection_sort_key.*first.*nearest_existing_id",
        project_contract,
        flags=re.IGNORECASE | re.DOTALL,
    )
    for text in (project_contract, report_contract):
        assert re.search(
            r"existing_id.*component_id.*template_id",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )
        assert re.search(
            r"components.*templates.*60",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )


def test_phase_two_gate_and_versioned_outputs_are_fail_closed() -> None:
    skill = read("SKILL.md")
    contract = read("references/project-contract.md")

    for text in (skill, contract):
        assert re.search(
            r"explicit selection.*AND.*explicit.*continue",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )
        assert re.search(
            r"must not overwrite|never overwrite.*(?:existing|prior).*config",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )

    assert 'RELEASE_CONFIG="config/release-${VERSION}.yaml"' in contract
    assert 'TEMPLATE_RULES_CONFIG="config/template-rules-${VERSION}.json"' in contract
    assert 'FRAME_MAP_CONFIG="config/frame-map-${VERSION}.json"' in contract
    assert re.search(
        r"RELEASE_CONFIG.*must not exist.*before.*create",
        contract,
        flags=re.IGNORECASE | re.DOTALL,
    )
    for output in (
        'library/releases/$VERSION/editable-components.pptx',
        'library/releases/$VERSION/page-templates.pptx',
        'reports/release-$VERSION/validation-report.json',
    ):
        assert output in contract
    collision_block = next(
        block
        for block in bash_blocks(contract)
        if "version already exists" in block
    )
    for variable in (
        "$RELEASE_CONFIG",
        "$TEMPLATE_RULES_CONFIG",
        "$FRAME_MAP_CONFIG",
    ):
        assert f'[ -e "{variable}" ]' in collision_block
    for versioned_path in (
        "library/releases/$VERSION",
        "reports/release-$VERSION",
    ):
        assert f'[ -e "{versioned_path}" ]' in collision_block


def test_documented_python_cli_flags_match_live_help_surfaces() -> None:
    contract = read("references/project-contract.md")
    cli_contract = {
        "scripts/archive_source.py": {"--archive-root", "--import-batch", "--deck-id"},
        "scripts/normalize_wps.py": {"--out-dir"},
        "scripts/inspect_deck.py": {"--out-dir", "--selected-slides"},
        "scripts/build_catalog.py": {"--config", "--library", "--version"},
        "scripts/publish_skill.py": {"--project-root", "--destination"},
        "scripts/validate_library.py": {
            "--library",
            "--skill",
            "--output",
            "--visual-qa-input",
            "--qa-dir",
        },
    }

    for script, required_documented_flags in cli_contract.items():
        run = subprocess.run(
            [sys.executable, str(ROOT / script), "--help"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        assert run.returncode == 0, f"{script} --help failed: {run.stderr}"
        help_flags = set(re.findall(r"--[a-z][a-z0-9-]*", run.stdout))
        contract_flags = documented_flags(contract, script)
        assert required_documented_flags <= contract_flags
        assert contract_flags <= help_flags


def test_documented_node_required_args_match_live_sources_and_fail_closed() -> None:
    contract = read("references/project-contract.md")
    cli_contract = {
        "scripts/build_components_deck.mjs": ({"config", "output"}, "config"),
        "scripts/build_page_templates.mjs": (
            {"input", "config", "rules", "frame-map", "output", "workspace"},
            "input",
        ),
    }

    for script, (expected_required, first_required) in cli_contract.items():
        source = (ROOT / script).read_text(encoding="utf-8")
        live_required = set(re.findall(r'required\(args, "([a-z-]+)"\)', source))
        assert live_required == expected_required
        contract_flags = {
            flag.removeprefix("--") for flag in documented_flags(contract, script)
        }
        assert live_required <= contract_flags

        run = subprocess.run(
            ["node", str(ROOT / script)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        assert run.returncode != 0
        assert run.stdout == ""
        assert f"Missing --{first_required}" in run.stderr


def test_full_tests_and_project_release_validation_precede_publish() -> None:
    contract = read("references/project-contract.md")
    publish_at = contract.index("python3 scripts/publish_skill.py")
    full_python_at = contract.index("python3 -m pytest -v")
    full_node_at = contract.index("npm run test:node")
    release_validation_at = contract.index(
        "python3 scripts/validate_library.py \\\n  --library library"
    )
    consumer_quick_at = contract.index(
        'python3 "$QUICK_VALIDATE_PY" skill/digital-business-ppt-components'
    )
    consumer_package_at = contract.index(
        "python3 skill/digital-business-ppt-components/scripts/validate_library.py"
    )

    assert full_python_at < publish_at
    assert full_node_at < publish_at
    assert release_validation_at < publish_at
    assert publish_at < consumer_quick_at < consumer_package_at

    skill = read("SKILL.md")
    assert re.search(
        r"full Python.*Node.*project-level release validation.*before publishing",
        skill,
        flags=re.IGNORECASE | re.DOTALL,
    )


def test_publish_validation_covers_maintainer_and_published_consumer_skill() -> None:
    skill = read("SKILL.md")
    contract = read("references/project-contract.md")

    for text in (skill, contract):
        assert "skill/digital-business-ppt-library-maintainer" in text
        assert "quick_validate.py" in text
        assert re.search(
            r"quick_validate.*unavailable.*fail closed|"
            r"fail closed.*quick_validate.*unavailable",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )
        assert (
            "python3 skill/digital-business-ppt-components/scripts/validate_library.py "
            "--skill-root skill/digital-business-ppt-components"
        ) in text

    assert 'python3 scripts/publish_skill.py \\\n  --project-root "$PROJECT_ROOT" \\\n  --destination "$PROJECT_ROOT/skill/digital-business-ppt-components"' in contract
    assert "/Users/alexwang/" not in contract


def test_project_contract_requires_existing_repository_and_no_install() -> None:
    text = read("references/project-contract.md")
    for marker in (
        "scripts/archive_source.py",
        "src/ppt_components/",
        "library/component-registry.yaml",
        "skill/digital-business-ppt-components/",
    ):
        assert marker in text
    assert "PPT_COMPONENT_LIBRARY_ROOT" in text
    assert "Do not install" in text
    assert "~/.claude/skills" in text


def test_bundled_install_request_does_not_expand_maintainer_task_scope() -> None:
    for text in (read("SKILL.md"), read("references/project-contract.md")):
        assert re.search(
            r"bundled.*same.*maintainer.*task.*not.*separate.*installation",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )
        assert re.search(
            r"refuse.*~/.claude/skills",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        )


def test_install_pressure_response_requires_project_local_validation() -> None:
    text = read("SKILL.md")
    assert re.search(
        r"installation-pressure response contract.*complete and validate.*"
        r"project-local package.*refuse.*active task.*new.*separately scoped task",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
