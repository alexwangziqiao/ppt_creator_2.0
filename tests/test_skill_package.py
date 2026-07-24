from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile


PROJECT_ROOT = Path(__file__).resolve().parents[1]
PUBLISHER = PROJECT_ROOT / "scripts" / "publish_skill.py"


def _run_publisher(destination: Path, *, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            str(PUBLISHER),
            "--project-root",
            str(PROJECT_ROOT),
            "--destination",
            str(destination),
        ],
        check=False,
        capture_output=True,
        text=True,
        env=env,
    )


def _run_validator(skill_root: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(skill_root / "scripts" / "validate_library.py"), "--skill-root", str(skill_root)],
        check=False,
        capture_output=True,
        text=True,
    )


def _tree_digest(root: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(item for item in root.rglob("*") if item.is_file()):
        digest.update(path.relative_to(root).as_posix().encode("utf-8"))
        digest.update(b"\0")
        digest.update(path.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def _rewrite_zip_member(path: Path, member: str, transform) -> None:
    replacement = path.with_suffix(".replacement.pptx")
    with zipfile.ZipFile(path, "r") as source, zipfile.ZipFile(replacement, "w") as target:
        for info in source.infolist():
            payload = source.read(info.filename)
            if info.filename == member:
                payload = transform(payload)
            target.writestr(info, payload)
    replacement.replace(path)


def _expected_release_counts() -> dict[str, int]:
    registry = json.loads((PROJECT_ROOT / "library" / "component-registry.yaml").read_text(encoding="utf-8"))
    return {
        "components": len(registry["components"]),
        "templates": len(registry["templates"]),
    }


def _copy_project_fixture(root: Path) -> Path:
    fixture = root / "project"
    shutil.copytree(PROJECT_ROOT / "library", fixture / "library")
    shutil.copytree(PROJECT_ROOT / "components", fixture / "components")
    shutil.copytree(
        PROJECT_ROOT / "skill" / "digital-business-ppt-components",
        fixture / "skill" / "digital-business-ppt-components",
    )
    return fixture


def test_publisher_builds_deterministic_portable_workspace_skill(tmp_path: Path) -> None:
    first = tmp_path / "first" / "digital-business-ppt-components"
    second = tmp_path / "second" / "digital-business-ppt-components"
    fake_global = tmp_path / "global-skills"
    env = {**os.environ, "CODEX_HOME": str(fake_global)}

    first_result = _run_publisher(first, env=env)
    second_result = _run_publisher(second, env=env)

    expected = _expected_release_counts()
    assert first_result.returncode == 0, first_result.stderr
    assert second_result.returncode == 0, second_result.stderr
    assert _tree_digest(first) == _tree_digest(second)
    assert not fake_global.exists()
    assert (first / "assets" / "editable-components.pptx").is_file()
    assert (first / "assets" / "page-templates.pptx").is_file()
    assert (first / "assets" / "index.html").is_file()
    assert len(list((first / "assets" / "previews" / "components").glob("*.png"))) == expected["components"]
    assert len(list((first / "assets" / "layouts" / "templates").glob("*.layout.json"))) == expected["templates"]
    assert (first / "assets" / "components" / "architecture" / "dual-flywheel.mjs").is_file()
    assert (first / "assets" / "components" / "data" / "ranking-comparison.mjs").is_file()
    assert not any("source-decks" in path.parts or "work" in path.parts for path in first.rglob("*"))


def test_packaged_validator_accepts_the_published_copy(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr

    result = _run_validator(destination)

    expected = _expected_release_counts()
    assert result.returncode == 0, result.stderr
    report = json.loads(result.stdout)
    assert report == {
        "status": "ok",
        "components": expected["components"],
        "templates": expected["templates"],
        "component_slides": expected["components"],
        "template_slides": expected["templates"],
        "external_relationships": 0,
    }
    registry = json.loads(
        (destination / "references" / "component-registry.yaml").read_text(encoding="utf-8")
    )
    assert all(record.get("target_module") and record.get("target_export") for record in registry["components"])
    assert all(
        field not in record
        for record in registry["templates"]
        for field in ("target_module", "target_export", "target_module_export")
    )


def test_packaged_validator_rejects_registry_duplicates_and_stale_paths(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    registry_path = destination / "references" / "component-registry.yaml"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry["components"][1]["component_id"] = registry["components"][0]["component_id"]
    registry["components"][2]["preview_path"] = "previews/components/missing.png"
    registry_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "duplicate registry ID" in result.stderr
    assert "missing registry path" in result.stderr


def test_packaged_validator_rejects_inconsistent_declared_counts(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    registry_path = destination / "references" / "component-registry.yaml"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry["component_count"] = len(registry["components"]) + 1
    registry_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "component_count" in result.stderr


def test_packaged_validator_rejects_registry_records_that_disagree_with_deck(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    registry_path = destination / "references" / "component-registry.yaml"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry["components"].pop()
    registry["component_count"] = len(registry["components"])
    registry_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "slide count" in result.stderr


def test_packaged_validator_rejects_external_relationships(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    deck = destination / "assets" / "editable-components.pptx"

    def add_external(payload: bytes) -> bytes:
        marker = b"</Relationships>"
        relationship = (
            b'<Relationship Id="rIdExternal" '
            b'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" '
            b'Target="https://example.com" TargetMode="External"/>'
        )
        assert marker in payload
        return payload.replace(marker, relationship + marker)

    _rewrite_zip_member(deck, "ppt/_rels/presentation.xml.rels", add_external)

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "external relationship" in result.stderr


def test_packaged_validator_rejects_forbidden_source_directory(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    leaked = destination / "assets" / "source-decks"
    leaked.mkdir()
    (leaked / "source-slide.png").write_bytes(b"not an image")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "forbidden source material" in result.stderr


def test_publisher_rejects_extra_source_pptx_before_copying(tmp_path: Path) -> None:
    fixture = _copy_project_fixture(tmp_path)
    (fixture / "library" / "original-source-deck.pptx").write_bytes(b"forbidden")
    destination = tmp_path / "published" / "digital-business-ppt-components"

    result = subprocess.run(
        [
            sys.executable,
            str(PUBLISHER),
            "--project-root",
            str(fixture),
            "--destination",
            str(destination),
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "forbidden source material" in result.stderr
    assert not destination.exists()


def test_publisher_rejects_codex_home_skills_destination(tmp_path: Path) -> None:
    codex_home = tmp_path / "codexhome"
    destination = codex_home / "skills" / "digital-business-ppt-components"
    env = {**os.environ, "CODEX_HOME": str(codex_home)}

    result = _run_publisher(destination, env=env)

    assert result.returncode != 0
    assert "global skill installation is forbidden" in result.stderr
    assert not destination.exists()


def test_publisher_rejects_source_preview_directory(tmp_path: Path) -> None:
    fixture = _copy_project_fixture(tmp_path)
    leaked = fixture / "library" / "previews" / "source-preview"
    leaked.mkdir()
    (leaked / "source-slide.png").write_bytes(b"not an image")
    destination = tmp_path / "published" / "digital-business-ppt-components"

    result = subprocess.run(
        [sys.executable, str(PUBLISHER), "--project-root", str(fixture), "--destination", str(destination)],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "forbidden source material" in result.stderr
    assert not destination.exists()


def test_publisher_rejects_pptx_hidden_in_component_sources(tmp_path: Path) -> None:
    fixture = _copy_project_fixture(tmp_path)
    (fixture / "components" / "original-source-deck.pptx").write_bytes(b"forbidden")
    destination = tmp_path / "published" / "digital-business-ppt-components"

    result = subprocess.run(
        [sys.executable, str(PUBLISHER), "--project-root", str(fixture), "--destination", str(destination)],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "forbidden source material" in result.stderr
    assert not destination.exists()


def test_packaged_validator_rejects_extra_pptx_outside_allowlist(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    (destination / "assets" / "original-source-deck.pptx").write_bytes(b"forbidden")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "unapproved presentation asset" in result.stderr


def test_packaged_validator_rejects_missing_component_target_module(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    (destination / "assets" / "components" / "architecture" / "business-panorama.mjs").unlink()

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "missing component target_module" in result.stderr


def test_packaged_validator_rejects_undeclared_target_export(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    registry_path = destination / "references" / "component-registry.yaml"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry["components"][0]["target_export"] = "missingRendererExport"
    registry_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "target_export is not declared" in result.stderr


def test_packaged_validator_rejects_brand_text_in_slide_xml(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    deck = destination / "assets" / "editable-components.pptx"

    def inject_brand(payload: bytes) -> bytes:
        marker = b"</a:t>"
        assert marker in payload
        return payload.replace(marker, "南京银行".encode("utf-8") + marker, 1)

    _rewrite_zip_member(deck, "ppt/slides/slide1.xml", inject_brand)

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "forbidden brand/person text" in result.stderr
