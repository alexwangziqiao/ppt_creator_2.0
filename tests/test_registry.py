from __future__ import annotations

import json
import struct
import subprocess
import sys
import zlib
from pathlib import Path

import pytest

from ppt_components.registry import (
    dedupe_decision,
    difference_hash,
    hamming_distance,
    merge_records,
    structural_fingerprint,
)


def _png(path: Path, rows: list[list[int]]) -> Path:
    height = len(rows)
    width = len(rows[0])
    assert all(len(row) == width for row in rows)

    def chunk(kind: bytes, payload: bytes) -> bytes:
        return (
            struct.pack(">I", len(payload))
            + kind
            + payload
            + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)
        )

    raw = b"".join(b"\x00" + bytes(row) for row in rows)
    payload = b"\x89PNG\r\n\x1a\n"
    payload += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0))
    payload += chunk(b"IDAT", zlib.compress(raw))
    payload += chunk(b"IEND", b"")
    path.write_bytes(payload)
    return path


def test_structure_fingerprint_normalizes_order_types_counts_and_relative_bounds():
    layout_a = {
        "width": 1280,
        "height": 720,
        "elements": [
            {"kind": "textbox", "bbox": [640, 360, 320, 180]},
            {"kind": "shape", "bbox": [0, 0, 128, 72]},
            {"kind": "shape", "bbox": [128, 72, 128, 72]},
        ],
    }
    layout_b = {
        "elements": [
            {"kind": "shape", "bbox": [64, 36, 64, 36]},
            {"kind": "textbox", "bbox": [320, 180, 160, 90]},
            {"kind": "shape", "bbox": [0, 0, 64, 36]},
        ],
    }
    assert structural_fingerprint(layout_a) == structural_fingerprint(
        layout_b, slide_width=640, slide_height=360
    )
    assert "shape:2" in structural_fingerprint(layout_a)
    assert "textbox:1" in structural_fingerprint(layout_a)


def test_structure_fingerprint_rejects_missing_or_invalid_bounds():
    with pytest.raises(ValueError, match="elements"):
        structural_fingerprint({})
    with pytest.raises(ValueError, match="bbox"):
        structural_fingerprint({"elements": [{"kind": "shape", "bbox": [1, 2, -3, 4]}]})


def test_difference_hash_is_a_real_64_bit_png_hash(tmp_path: Path):
    rising = _png(tmp_path / "rising.png", [[x * 28 for x in range(9)] for _ in range(8)])
    falling = _png(tmp_path / "falling.png", [[255 - x * 28 for x in range(9)] for _ in range(8)])
    rising_hash = difference_hash(rising)
    falling_hash = difference_hash(falling)
    assert len(rising_hash) == 16
    assert int(rising_hash, 16).bit_count() == 64
    assert int(falling_hash, 16).bit_count() == 0
    assert hamming_distance(rising_hash, falling_hash) == 64


def test_difference_hash_rejects_corrupt_and_unsupported_png(tmp_path: Path):
    corrupt = tmp_path / "corrupt.png"
    corrupt.write_bytes(b"not a png")
    with pytest.raises(ValueError, match="PNG"):
        difference_hash(corrupt)

    unsupported = _png(tmp_path / "unsupported.png", [[0] * 9 for _ in range(8)])
    payload = bytearray(unsupported.read_bytes())
    payload[24] = 16  # unsupported bit depth
    unsupported.write_bytes(payload)
    with pytest.raises(ValueError, match="bit depth"):
        difference_hash(unsupported)


@pytest.mark.parametrize(
    ("structure_a", "structure_b", "distance", "expected"),
    [
        ("same", "same", 0, "merge-variant"),
        ("same", "same", 6, "merge-variant"),
        ("same", "same", 7, "review"),
        ("same", "other", 6, "new"),
        ("same", "other", 12, "review"),
        ("same", "same", 13, "new"),
    ],
)
def test_dedupe_decision_thresholds(structure_a, structure_b, distance, expected):
    assert dedupe_decision(structure_a, structure_b, distance) == expected


def test_dedupe_decision_rejects_non_64_bit_distances():
    with pytest.raises(ValueError, match="0..64"):
        dedupe_decision("same", "same", 65)


def test_merge_records_preserves_retired_ids_and_merges_active_history():
    existing = [
        {"component_id": "retired-001", "status": "retired", "introduced_in": "0.1.0"},
        {
            "component_id": "active-001",
            "status": "published",
            "introduced_in": "0.1.0",
            "provenance_history": [{"source": "deck-a"}],
        },
    ]
    incoming = [
        {
            "component_id": "active-001",
            "status": "validated",
            "introduced_in": "0.2.0",
            "provenance_history": [{"source": "deck-b"}, {"source": "deck-a"}],
        },
        {"component_id": "new-001", "status": "selected", "introduced_in": "0.2.0"},
    ]
    merged = merge_records(existing, incoming)
    assert [record["component_id"] for record in merged] == ["retired-001", "active-001", "new-001"]
    assert merged[0]["status"] == "retired"
    assert merged[1]["status"] == "validated"
    assert merged[1]["introduced_in"] == "0.1.0"
    assert merged[1]["provenance_history"] == [{"source": "deck-a"}, {"source": "deck-b"}]


def test_component_ids_are_never_reused_and_duplicates_are_rejected():
    with pytest.raises(ValueError, match="retired.*reuse"):
        merge_records(
            [{"component_id": "data-kpi-row-001", "status": "retired"}],
            [{"component_id": "data-kpi-row-001", "status": "selected"}],
        )
    with pytest.raises(ValueError, match="duplicate"):
        merge_records([], [{"component_id": "dup"}, {"component_id": "dup"}])
    with pytest.raises(ValueError, match="component_id"):
        merge_records([], [{"status": "selected"}])


def test_catalog_cli_rejects_missing_deck_manifest(tmp_path: Path):
    config = tmp_path / "release.yaml"
    config.write_text(Path("config/first-release.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    library = tmp_path / "library"
    library.mkdir()
    result = subprocess.run(
        [
            sys.executable,
            "scripts/build_catalog.py",
            "--config",
            str(config),
            "--library",
            str(library),
            "--version",
            "0.1.0",
        ],
        text=True,
        capture_output=True,
    )
    assert result.returncode != 0
    assert "editable-components.manifest.json" in result.stderr


def _prepare_catalog_library(tmp_path: Path) -> tuple[Path, dict]:
    release = json.loads(Path("config/first-release.yaml").read_text(encoding="utf-8"))
    library = tmp_path / "library"
    component_previews = library / "previews" / "components"
    template_previews = library / "previews" / "templates"
    component_previews.mkdir(parents=True)
    template_previews.mkdir(parents=True)
    pixels = [[x * 28 for x in range(9)] for _ in range(8)]
    component_slides = []
    for index, record in enumerate(release["components"], 1):
        preview = _png(component_previews / f"{record['component_id']}.png", pixels)
        layout = component_previews / f"{record['component_id']}.layout.json"
        layout.write_text(
            json.dumps({"elements": [{"kind": "shape", "bbox": [index, index, 320, 180]}]}),
            encoding="utf-8",
        )
        component_slides.append(
            {
                "slideNumber": index,
                "componentId": record["component_id"],
                "previewPath": preview.relative_to(library).as_posix(),
                "layoutPath": layout.relative_to(library).as_posix(),
                "provenanceLabel": (
                    f"来源：《{record['source_deck_title']}》｜{record['source_filename']}｜"
                    f"第 {record['source_slide_number']} 页｜{record['source_slide_title']}"
                ),
            }
        )
    (library / "editable-components.manifest.json").write_text(
        json.dumps(
            {
                "slideCount": 28,
                "artifactReimportSlideCount": 28,
                "provenanceNotesVerified": 28,
                "externalRelationshipCount": 0,
                "slides": component_slides,
            }
        ),
        encoding="utf-8",
    )
    (library / "editable-components.pptx").write_bytes(b"PK component deck")

    template_slides = []
    for index, record in enumerate(release["templates"], 1):
        preview = _png(template_previews / f"slide-{index:02}.png", pixels)
        layout = template_previews / f"slide-{index:02}.layout.json"
        layout.write_text(
            json.dumps({"elements": [{"kind": "shape", "bbox": [index, index, 640, 360]}]}),
            encoding="utf-8",
        )
        template_slides.append(
            {
                "outputSlide": index,
                "templateId": record["template_id"],
                "previewPath": preview.relative_to(library).as_posix(),
                "layoutPath": layout.relative_to(library).as_posix(),
            }
        )
    (library / "page-templates.manifest.json").write_text(
        json.dumps({"slideCount": 10, "artifactReimportSlideCount": 10, "slides": template_slides}),
        encoding="utf-8",
    )
    (library / "page-templates.pptx").write_bytes(b"PK template deck")
    return library, release


def test_catalog_cli_builds_28_components_10_templates_and_portable_gallery(tmp_path: Path):
    library, _ = _prepare_catalog_library(tmp_path)
    result = subprocess.run(
        [
            sys.executable,
            "scripts/build_catalog.py",
            "--config",
            "config/first-release.yaml",
            "--library",
            str(library),
            "--version",
            "0.1.0",
        ],
        text=True,
        capture_output=True,
    )
    assert result.returncode == 0, result.stderr
    registry = json.loads((library / "component-registry.yaml").read_text(encoding="utf-8"))
    assert registry["version"] == "0.1.0"
    assert len(registry["components"]) == 28
    assert len(registry["templates"]) == 10
    all_ids = [record["component_id"] for record in registry["components"]]
    all_ids += [record["template_id"] for record in registry["templates"]]
    assert len(all_ids) == len(set(all_ids)) == 38
    assert all(record["preview_path"].startswith("previews/") for record in registry["components"])
    assert all(len(record["visual_fingerprint"]) == 16 for record in registry["components"])
    assert all(record["structural_fingerprint"].startswith("v1|") for record in registry["components"])
    html = (library / "index.html").read_text(encoding="utf-8")
    assert "蓝色标题栏" in html
    assert "来源：《数据消费驱动业务增长" in html
    assert "native-editable" in html
    assert "previews/components/frame-titlebar-blue-001.png" in html
    assert "<base" not in html.lower()


def test_catalog_cli_rejects_duplicate_ids_before_writing(tmp_path: Path):
    library, release = _prepare_catalog_library(tmp_path)
    release["components"][1]["component_id"] = release["components"][0]["component_id"]
    config = tmp_path / "duplicate.yaml"
    config.write_text(json.dumps(release), encoding="utf-8")
    result = subprocess.run(
        [
            sys.executable,
            "scripts/build_catalog.py",
            "--config",
            str(config),
            "--library",
            str(library),
            "--version",
            "0.1.0",
        ],
        text=True,
        capture_output=True,
    )
    assert result.returncode != 0
    assert "duplicate" in result.stderr.lower()
