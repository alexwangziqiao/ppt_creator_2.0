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


def test_publisher_builds_deterministic_portable_workspace_skill(tmp_path: Path) -> None:
    first = tmp_path / "first" / "digital-business-ppt-components"
    second = tmp_path / "second" / "digital-business-ppt-components"
    fake_global = tmp_path / "global-skills"
    env = {**os.environ, "CODEX_HOME": str(fake_global)}

    first_result = _run_publisher(first, env=env)
    second_result = _run_publisher(second, env=env)

    assert first_result.returncode == 0, first_result.stderr
    assert second_result.returncode == 0, second_result.stderr
    assert _tree_digest(first) == _tree_digest(second)
    assert not fake_global.exists()
    assert (first / "assets" / "editable-components.pptx").is_file()
    assert (first / "assets" / "page-templates.pptx").is_file()
    assert (first / "assets" / "index.html").is_file()
    assert len(list((first / "assets" / "previews" / "components").glob("*.png"))) == 28
    assert len(list((first / "assets" / "layouts" / "templates").glob("*.layout.json"))) == 10
    assert (first / "assets" / "components" / "architecture" / "dual-flywheel.mjs").is_file()
    assert (first / "assets" / "components" / "data" / "ranking-comparison.mjs").is_file()
    assert not any("source-decks" in path.parts or "work" in path.parts for path in first.rglob("*"))


def test_packaged_validator_accepts_the_published_copy(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr

    result = _run_validator(destination)

    assert result.returncode == 0, result.stderr
    report = json.loads(result.stdout)
    assert report == {
        "status": "ok",
        "components": 28,
        "templates": 10,
        "component_slides": 28,
        "template_slides": 10,
        "external_relationships": 0,
    }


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


def test_packaged_validator_rejects_source_deck_and_person_leaks(tmp_path: Path) -> None:
    destination = tmp_path / "digital-business-ppt-components"
    published = _run_publisher(destination)
    assert published.returncode == 0, published.stderr
    leaked = destination / "assets" / "source-decks"
    leaked.mkdir()
    (leaked / "南京银行-徐小锋-original.pptx").write_bytes(b"not a deck")

    result = _run_validator(destination)

    assert result.returncode != 0
    assert "forbidden source material" in result.stderr
    assert "forbidden brand/person text" in result.stderr


def test_publisher_rejects_extra_source_pptx_before_copying(tmp_path: Path) -> None:
    fixture = tmp_path / "project"
    shutil.copytree(PROJECT_ROOT / "library", fixture / "library")
    shutil.copytree(PROJECT_ROOT / "components", fixture / "components")
    shutil.copytree(
        PROJECT_ROOT / "skill" / "digital-business-ppt-components",
        fixture / "skill" / "digital-business-ppt-components",
    )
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
