from __future__ import annotations

import shutil
import subprocess
import sys
import json
from zipfile import ZIP_DEFLATED, ZipFile
from pathlib import Path

import pytest


PROJECT_ROOT = Path(__file__).resolve().parents[1]


def _validate_release(*args, **kwargs):
    from ppt_components.validate import validate_release

    return validate_release(*args, **kwargs)


@pytest.fixture
def valid_release(tmp_path: Path) -> Path:
    root = tmp_path / "release"
    shutil.copytree(PROJECT_ROOT / "library", root / "library")
    shutil.copytree(PROJECT_ROOT / "components", root / "components")
    shutil.copytree(
        PROJECT_ROOT / "skill" / "digital-business-ppt-components",
        root / "skill" / "digital-business-ppt-components",
    )
    return root


def _passing_evidence(root: Path) -> dict:
    visual_qa = []
    render_root = root / "qa" / "libreoffice"
    for deck, count in (("editable-components.pptx", 28), ("page-templates.pptx", 10)):
        for slide_number in range(1, count + 1):
            rendered = render_root / deck.removesuffix(".pptx") / f"slide-{slide_number}.png"
            rendered.parent.mkdir(parents=True, exist_ok=True)
            rendered.write_bytes(b"\x89PNG\r\n\x1a\n")
            visual_qa.append(
                {
                    "deck": deck,
                    "slide_number": slide_number,
                    "status": "pass",
                    "rendered_path": rendered.relative_to(root).as_posix(),
                    "checked_conditions": [
                        "clipping",
                        "overlap",
                        "font-fallback",
                        "connectors",
                        "chart-table-content",
                        "source-brand-person-text",
                        "legibility",
                    ],
                }
            )
    return {
        "artifact_tool": {
            "status": "pass",
            "command": "artifact import/export smoke",
            "imports": {"editable-components.pptx": 28, "page-templates.pptx": 10},
            "export_import_cycle": "pass",
        },
        "libreoffice": {
            "status": "pass",
            "command": "soffice render",
            "rendered_slides": 38,
        },
        "visual_qa": visual_qa,
        "overflow": {
            "status": "pass",
            "command": "slides_test.py both decks",
            "decks": {
                "editable-components.pptx": "pass",
                "page-templates.pptx": "pass",
            },
        },
        "skill_quick_validate": {"status": "pass", "command": "quick_validate.py"},
        "skill_packaged_validator": {"status": "pass", "command": "validate_library.py"},
        "python_tests": {"status": "pass", "command": "pytest", "passed": 1},
        "node_tests": {"status": "pass", "command": "node --test", "passed": 1},
        "git_diff_check": {"status": "pass", "command": "git diff --check"},
        "release_tag": {"status": "pass", "exists": False, "command": "git tag --list"},
    }


def _read_registry(root: Path, *, packaged: bool = False) -> tuple[Path, dict]:
    path = (
        root / "skill" / "digital-business-ppt-components" / "references" / "component-registry.yaml"
        if packaged
        else root / "library" / "component-registry.yaml"
    )
    return path, json.loads(path.read_text(encoding="utf-8"))


def _write_registry(path: Path, registry: dict) -> None:
    path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _rewrite_pptx(path: Path, transform) -> None:
    replacement = path.with_suffix(".replacement.pptx")
    with ZipFile(path) as source, ZipFile(replacement, "w", compression=ZIP_DEFLATED) as target:
        for info in source.infolist():
            payload = transform(info.filename, source.read(info.filename))
            if payload is not None:
                target.writestr(info, payload)
    replacement.replace(path)


def test_release_requires_component_and_template_decks(tmp_path: Path) -> None:
    report = _validate_release(tmp_path, evidence={}, powerpoint_available=False)

    assert report.status == "fail"
    assert "library/editable-components.pptx" in report.missing
    assert "library/page-templates.pptx" in report.missing


def test_unavailable_powerpoint_yields_manual_check_status(valid_release: Path) -> None:
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "pass-with-manual-powerpoint-check"
    assert report.status != "pass"
    assert report.powerpoint_open_check == "not-run"
    assert report.manual_actions_required


def test_release_cli_entrypoint_exists() -> None:
    result = subprocess.run(
        [sys.executable, str(PROJECT_ROOT / "scripts" / "validate_library.py"), "--help"],
        cwd=PROJECT_ROOT,
        text=True,
        capture_output=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr


def test_visual_qa_evidence_never_invents_checked_conditions(tmp_path: Path) -> None:
    from scripts.validate_library import _visual_qa_evidence

    source = tmp_path / "visual-qa.json"
    source.write_text(
        json.dumps(
            {
                "visual_qa": [
                    {
                        "deck": "editable-components.pptx",
                        "slide_number": 1,
                        "status": "pass",
                    }
                ]
            }
        ),
        encoding="utf-8",
    )

    records = _visual_qa_evidence(
        source,
        {("editable-components.pptx", 1): "qa/editable-components/slide-1.png"},
    )

    assert len(records) == 1
    assert "checked_conditions" not in records[0]


def test_release_rejects_visual_qa_with_incomplete_conditions(valid_release: Path) -> None:
    evidence = _passing_evidence(valid_release)
    evidence["visual_qa"][0]["checked_conditions"].pop()

    report = _validate_release(
        valid_release,
        evidence=evidence,
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("visual QA conditions incomplete" in error for error in report.errors)


def test_release_rejects_wrong_deck_slide_count(valid_release: Path) -> None:
    deck = valid_release / "library" / "editable-components.pptx"

    def remove_last_slide(name: str, payload: bytes) -> bytes:
        if name == "ppt/presentation.xml":
            marker = payload.rfind(b"<p:sldId ")
            end = payload.find(b"/>", marker) + 2
            return payload[:marker] + payload[end:]
        return payload

    _rewrite_pptx(deck, remove_last_slide)
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("wrong slide count" in error for error in report.errors)


def test_registry_requires_exact_unique_component_and_template_ids(valid_release: Path) -> None:
    path, registry = _read_registry(valid_release)
    registry["components"][0]["component_id"] = "replacement-component-id"
    registry["templates"][0]["template_id"] = registry["templates"][1]["template_id"]
    _write_registry(path, registry)

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("component IDs" in error for error in report.errors)
    assert any("template IDs" in error or "duplicate" in error for error in report.errors)


def test_registry_requires_full_provenance_batch_and_hash(valid_release: Path) -> None:
    path, registry = _read_registry(valid_release)
    record = registry["components"][0]
    del record["source_file_hash"]
    del record["provenance"]["import_batch"]
    _write_registry(path, registry)

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("incomplete provenance" in error for error in report.errors)


def test_registry_paths_must_exist_be_portable_and_resolve_exports(valid_release: Path) -> None:
    path, registry = _read_registry(valid_release)
    registry["components"][0]["preview_path"] = "../outside.png"
    registry["components"][1]["layout_path"] = "previews/components/missing.layout.json"
    registry["components"][2]["deck_path"] = "/absolute/editable-components.pptx"
    registry["components"][3]["target_export"] = "missingExport"
    _write_registry(path, registry)

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    joined = "\n".join(report.errors)
    assert "unsafe registry path" in joined
    assert "missing registry path" in joined
    assert "target_export" in joined


def test_release_rejects_source_material_leaked_inside_skill(valid_release: Path) -> None:
    leaked = (
        valid_release
        / "skill"
        / "digital-business-ppt-components"
        / "assets"
        / "source_preview"
        / "original-source-deck.pptx"
    )
    leaked.parent.mkdir(parents=True)
    leaked.write_bytes(b"not a release asset")

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("source material leaked into skill" in error for error in report.errors)


def test_release_rejects_visible_source_brand_or_person_text(valid_release: Path) -> None:
    deck = valid_release / "library" / "editable-components.pptx"

    def inject_brand(name: str, payload: bytes) -> bytes:
        if name == "ppt/slides/slide1.xml":
            return payload.replace(b"</a:t>", "南京银行</a:t>".encode(), 1)
        return payload

    _rewrite_pptx(deck, inject_brand)
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("forbidden brand/person text" in error for error in report.errors)


def test_release_rejects_external_relationships(valid_release: Path) -> None:
    deck = valid_release / "library" / "page-templates.pptx"

    def inject_external(name: str, payload: bytes) -> bytes:
        if name == "ppt/slides/_rels/slide1.xml.rels":
            relationship = (
                b'<Relationship Id="rIdExternal" '
                b'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" '
                b'Target="https://example.com" TargetMode="External"/>'
            )
            return payload.replace(b"</Relationships>", relationship + b"</Relationships>")
        return payload

    _rewrite_pptx(deck, inject_external)
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("external relationship" in error for error in report.errors)


def test_release_rejects_damaged_pptx_zip(valid_release: Path) -> None:
    (valid_release / "library" / "page-templates.pptx").write_bytes(b"damaged")

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("invalid PPTX" in error for error in report.errors)


def test_release_rejects_stale_slide_and_notes_relationships(valid_release: Path) -> None:
    component_deck = valid_release / "library" / "editable-components.pptx"

    def remove_slide(name: str, payload: bytes) -> bytes | None:
        if name == "ppt/slides/slide1.xml":
            return None
        return payload

    _rewrite_pptx(component_deck, remove_slide)
    template_deck = valid_release / "library" / "page-templates.pptx"

    def stale_notes(name: str, payload: bytes) -> bytes:
        if name == "ppt/slides/_rels/slide1.xml.rels":
            return payload.replace(b"notesSlide1.xml", b"missingNotes.xml")
        return payload

    _rewrite_pptx(template_deck, stale_notes)
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    joined = "\n".join(report.errors)
    assert "slide target is missing" in joined
    assert "notes target is missing" in joined


def test_release_rejects_stale_notes_provenance_and_visible_label(valid_release: Path) -> None:
    path, registry = _read_registry(valid_release)
    registry["components"][0]["source_slide_title"] = "不一致的来源标题"
    registry["components"][0]["provenance"]["source_slide_title"] = "不一致的来源标题"
    _write_registry(path, registry)
    deck = valid_release / "library" / "editable-components.pptx"

    def remove_label(name: str, payload: bytes) -> bytes:
        if name == "ppt/slides/slide1.xml":
            return payload.replace(b"frame-titlebar-blue-001", b"removed-label-00000000001")
        return payload

    _rewrite_pptx(deck, remove_label)
    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    joined = "\n".join(report.errors)
    assert "speaker-note provenance mismatch" in joined
    assert "visible component label mismatch" in joined


def test_packaged_skill_rejects_stale_template_runtime_targets(valid_release: Path) -> None:
    path, registry = _read_registry(valid_release, packaged=True)
    registry["templates"][0]["target_module"] = "components/shared/primitives.mjs"
    registry["templates"][0]["target_export"] = "renderTitleBar"
    _write_registry(path, registry)

    report = _validate_release(
        valid_release,
        evidence=_passing_evidence(valid_release),
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert any("stale runtime target" in error for error in report.errors)


def test_release_fails_when_validation_evidence_is_missing_or_inconsistent(valid_release: Path) -> None:
    evidence = _passing_evidence(valid_release)
    evidence.pop("artifact_tool")
    evidence["visual_qa"].pop()
    evidence["libreoffice"]["rendered_slides"] = 37

    report = _validate_release(
        valid_release,
        evidence=evidence,
        powerpoint_available=False,
    )

    assert report.status == "fail"
    joined = "\n".join(report.errors)
    assert "missing validation evidence" in joined
    assert "38 visual QA records" in joined
    assert "rendered slide count" in joined


def test_failed_non_powerpoint_gate_forces_fail_status(valid_release: Path) -> None:
    evidence = _passing_evidence(valid_release)
    evidence["overflow"]["status"] = "fail"

    report = _validate_release(
        valid_release,
        evidence=evidence,
        powerpoint_available=False,
    )

    assert report.status == "fail"
    assert report.powerpoint_open_check == "not-run"


def test_overflow_gate_uses_bundled_presentation_python_dependencies(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import validate_library as cli

    calls = []

    def fake_run(command, **kwargs):
        calls.append((command, kwargs))
        return {
            "command": "overflow",
            "exit_code": 0,
            "stdout": "Test passed. No overflow detected.",
            "stderr": "",
        }

    monkeypatch.setattr(cli, "_run", fake_run)
    monkeypatch.setattr(cli, "_find_overflow_script", lambda: tmp_path / "slides_test.py")

    cli._overflow_evidence(tmp_path, tmp_path / "library")

    assert calls
    assert "PYTHONPATH" in calls[0][1]["env"]
    assert "codex-primary-runtime/dependencies/python" in calls[0][1]["env"]["PYTHONPATH"]


def test_skill_quick_validation_uses_ephemeral_pyyaml_runtime(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import validate_library as cli

    commands = []

    def fake_run(command, **kwargs):
        commands.append([str(part) for part in command])
        return {"command": "quick", "exit_code": 0, "stdout": "", "stderr": ""}

    monkeypatch.setattr(cli, "_run", fake_run)

    cli._skill_evidence(tmp_path, tmp_path / "skill")

    assert "uv" in Path(commands[0][0]).name
    assert commands[0][1:5] == ["run", "--no-project", "--with", "pyyaml"]
