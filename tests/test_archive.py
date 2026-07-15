import hashlib
import json
from pathlib import Path
import subprocess
import sys

from ppt_components.archive import archive_source


def test_archive_is_content_addressed_and_idempotent(
    tmp_path: Path, pptx_fixture: Path
):
    first, first_path = archive_source(
        pptx_fixture, tmp_path / "source-decks", "2026-07-15"
    )
    second, second_path = archive_source(
        pptx_fixture, tmp_path / "source-decks", "2026-07-15"
    )
    assert first.sha256 == second.sha256
    assert first_path == second_path
    assert first_path.name == "original.pptx"
    assert (first_path.parent / "source-manifest.json").exists()
    assert first_path.read_bytes() == pptx_fixture.read_bytes()


def test_archive_never_modifies_the_input(tmp_path: Path, pptx_fixture: Path):
    before = pptx_fixture.read_bytes()
    archive_source(pptx_fixture, tmp_path / "source-decks", "2026-07-15")
    assert pptx_fixture.read_bytes() == before


def test_archive_records_source_provenance(tmp_path: Path, pptx_fixture: Path):
    source, archived_path = archive_source(
        pptx_fixture, tmp_path / "source-decks", "2026-07-15"
    )

    expected_hash = hashlib.sha256(pptx_fixture.read_bytes()).hexdigest()
    assert source.deck_id == "quarterly-growth"
    assert source.title == "Quarterly Growth"
    assert source.filename == "Quarterly Growth.pptx"
    assert source.sha256 == expected_hash
    assert source.import_batch == "2026-07-15"
    assert source.slide_count == 2
    assert archived_path == (
        tmp_path
        / "source-decks"
        / "quarterly-growth"
        / expected_hash[:12]
        / "original.pptx"
    )

    manifest = json.loads(
        (archived_path.parent / "source-manifest.json").read_text(encoding="utf-8")
    )
    assert manifest == {
        "deck_id": "quarterly-growth",
        "title": "Quarterly Growth",
        "filename": "Quarterly Growth.pptx",
        "sha256": expected_hash,
        "import_batch": "2026-07-15",
        "slide_count": 2,
    }


def test_cli_prints_manifest_path_and_accepts_deck_id(
    tmp_path: Path, pptx_fixture: Path
):
    result = subprocess.run(
        [
            sys.executable,
            "scripts/archive_source.py",
            str(pptx_fixture),
            "--archive-root",
            str(tmp_path / "source-decks"),
            "--import-batch",
            "2026-07-15",
            "--deck-id",
            "growth-report",
        ],
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr
    manifest_path = Path(result.stdout.strip())
    assert manifest_path.name == "source-manifest.json"
    assert json.loads(manifest_path.read_text(encoding="utf-8"))["deck_id"] == (
        "growth-report"
    )


def test_cli_exits_nonzero_for_missing_or_invalid_source(tmp_path: Path):
    invalid = tmp_path / "invalid.pptx"
    invalid.write_text("not a zip file", encoding="utf-8")

    for source in (tmp_path / "missing.pptx", invalid):
        result = subprocess.run(
            [
                sys.executable,
                "scripts/archive_source.py",
                str(source),
                "--archive-root",
                str(tmp_path / "source-decks"),
                "--import-batch",
                "2026-07-15",
            ],
            capture_output=True,
            text=True,
        )
        assert result.returncode != 0
