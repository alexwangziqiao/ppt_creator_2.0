from __future__ import annotations

import json
import shutil
import struct
import subprocess
import sys
import zlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import pytest

import ppt_components.registry as registry_module
from ppt_components.registry import (
    dedupe_decision,
    difference_hash,
    hamming_distance,
    merge_records,
    structural_fingerprint,
)
from scripts.build_catalog import build_catalog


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


def test_structure_fingerprint_distinguishes_line_rect_ellipse_and_textbox_at_same_bounds():
    bbox = [100, 120, 320, 80]
    variants = [
        {"kind": "shape", "geometry": "line", "name": "connector:1", "bbox": bbox},
        {"kind": "shape", "geometry": "rect", "name": "card:1", "bbox": bbox},
        {"kind": "shape", "geometry": "ellipse", "name": "node:1", "bbox": bbox},
        {"kind": "shape", "geometry": "rect", "name": "label:1", "text": "文本", "bbox": bbox},
    ]
    fingerprints = {
        structural_fingerprint({"elements": [variant]})
        for variant in variants
    }
    assert len(fingerprints) == 4


def test_difference_hash_is_a_real_64_bit_png_hash(tmp_path: Path):
    rising = _png(tmp_path / "rising.png", [[x * 28 for x in range(9)] for _ in range(8)])
    falling = _png(tmp_path / "falling.png", [[255 - x * 28 for x in range(9)] for _ in range(8)])
    rising_hash = difference_hash(rising)
    falling_hash = difference_hash(falling)
    assert len(rising_hash) == 16
    assert int(rising_hash, 16).bit_count() == 64
    assert int(falling_hash, 16).bit_count() == 0
    assert hamming_distance(rising_hash, falling_hash) == 64


def test_difference_hash_is_identical_with_or_without_pillow(tmp_path: Path, monkeypatch):
    image = _png(
        tmp_path / "non-divisible.png",
        [[(x * 37 + y * 53) % 256 for x in range(17)] for y in range(13)],
    )
    expected = "ecd9b366d9b36edb"
    assert difference_hash(image) == expected
    monkeypatch.setattr(registry_module, "Image", None, raising=False)
    assert registry_module.difference_hash(image) == expected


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


def _xml_escape(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _write_test_pptx(path: Path, records: list[dict], *, component_deck: bool) -> None:
    p_ns = "http://schemas.openxmlformats.org/presentationml/2006/main"
    a_ns = "http://schemas.openxmlformats.org/drawingml/2006/main"
    r_ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    rel_ns = "http://schemas.openxmlformats.org/package/2006/relationships"
    slide_type = f"{r_ns}/slide"
    notes_type = f"{r_ns}/notesSlide"
    image_type = f"{r_ns}/image"
    presentation = (
        f'<p:presentation xmlns:p="{p_ns}" xmlns:r="{r_ns}"><p:sldIdLst>'
        + "".join(f'<p:sldId id="{256 + index}" r:id="rId{index}"/>' for index in range(1, len(records) + 1))
        + "</p:sldIdLst></p:presentation>"
    )
    presentation_rels = (
        f'<Relationships xmlns="{rel_ns}">'
        + "".join(
            f'<Relationship Id="rId{index}" Type="{slide_type}" Target="slides/slide{index}.xml"/>'
            for index in range(1, len(records) + 1)
        )
        + "</Relationships>"
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("ppt/presentation.xml", presentation)
        archive.writestr("ppt/_rels/presentation.xml.rels", presentation_rels)
        for index, record in enumerate(records, 1):
            identifier = record["component_id" if component_deck else "template_id"]
            name = record["name_zh"]
            catalog_text = f"{name}｜{identifier}"
            slot_picture = ""
            slot_label = ""
            slide_rels = []
            if component_deck:
                slide_rels.append(
                    f'<Relationship Id="rId1" Type="{notes_type}" Target="../notesSlides/notesSlide{index}.xml"/>'
                )
            if identifier == "data-person-score-card-001":
                slot_picture = f"""
                  <p:pic><p:nvPicPr><p:cNvPr id="3" name="component:data-person-score-card-001:image-slot"/><p:cNvPicPr/></p:nvPicPr>
                    <p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr/></p:pic>"""
                slot_label = f"""
                  <p:sp><p:nvSpPr><p:cNvPr id="4" name="component:data-person-score-card-001:image-slot:label"/></p:nvSpPr>
                    <p:txBody><a:p><a:r><a:t>图片槽</a:t></a:r></a:p></p:txBody></p:sp>"""
                slide_rels.append(
                    f'<Relationship Id="rId2" Type="{image_type}" Target="../media/neutral-slot.svg"/>'
                )
            slide_xml = f"""<p:sld xmlns:p="{p_ns}" xmlns:a="{a_ns}" xmlns:r="{r_ns}"><p:cSld><p:spTree>
              <p:sp><p:nvSpPr><p:cNvPr id="2" name="catalog-label:{_xml_escape(identifier)}"/></p:nvSpPr>
                <p:txBody><a:p><a:r><a:t>{_xml_escape(catalog_text)}</a:t></a:r></a:p></p:txBody></p:sp>
              {slot_picture}{slot_label}
            </p:spTree></p:cSld></p:sld>"""
            archive.writestr(f"ppt/slides/slide{index}.xml", slide_xml)
            archive.writestr(
                f"ppt/slides/_rels/slide{index}.xml.rels",
                f'<Relationships xmlns="{rel_ns}">{"".join(slide_rels)}</Relationships>',
            )
            if component_deck:
                provenance = (
                    f"来源：《{record['source_deck_title']}》｜{record['source_filename']}｜"
                    f"第 {record['source_slide_number']} 页｜{record['source_slide_title']}"
                )
                note_text = (
                    f"组件ID：{identifier}\n中文名称：{name}\n{provenance}\n"
                    f"导入批次：{record['import_batch']}\n源文件SHA-256：{record['source_file_hash']}\n"
                    f"编辑能力：{record['editability']}"
                )
                archive.writestr(
                    f"ppt/notesSlides/notesSlide{index}.xml",
                    f'<p:notes xmlns:p="{p_ns}" xmlns:a="{a_ns}"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>{_xml_escape(note_text)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>',
                )
        if component_deck:
            archive.writestr(
                "ppt/media/neutral-slot.svg",
                '<svg xmlns="http://www.w3.org/2000/svg"><title>可替换人物图片槽</title><desc>中性占位图，无真实人物</desc><text>图片槽</text></svg>',
            )


def _rewrite_zip_entry(path: Path, entry: str, replacement: bytes) -> None:
    temporary = path.with_suffix(".tmp.zip")
    with ZipFile(path) as source, ZipFile(temporary, "w", compression=ZIP_DEFLATED) as target:
        for info in source.infolist():
            target.writestr(info.filename, replacement if info.filename == entry else source.read(info.filename))
    temporary.replace(path)


def _write_component_deck_and_manifest(library: Path, components: list, pixels: list) -> None:
    component_previews = library / "previews" / "components"
    component_previews.mkdir(parents=True, exist_ok=True)
    component_slides = []
    for index, record in enumerate(components, 1):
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
                "slideCount": len(component_slides),
                "artifactReimportSlideCount": len(component_slides),
                "provenanceNotesVerified": len(component_slides),
                "externalRelationshipCount": 0,
                "slides": component_slides,
            }
        ),
        encoding="utf-8",
    )
    _write_test_pptx(library / "editable-components.pptx", components, component_deck=True)


def _prepare_catalog_library(tmp_path: Path) -> tuple[Path, dict]:
    release = json.loads(Path("config/first-release.yaml").read_text(encoding="utf-8"))
    library = tmp_path / "library"
    template_previews = library / "previews" / "templates"
    template_previews.mkdir(parents=True)
    pixels = [[x * 28 for x in range(9)] for _ in range(8)]
    _write_component_deck_and_manifest(library, release["components"], pixels)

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
        json.dumps(
            {
                "slideCount": len(template_slides),
                "artifactReimportSlideCount": len(template_slides),
                "slides": template_slides,
            }
        ),
        encoding="utf-8",
    )
    _write_test_pptx(library / "page-templates.pptx", release["templates"], component_deck=False)
    return library, release


def test_catalog_cli_builds_config_driven_counts_and_portable_gallery(tmp_path: Path):
    library, release = _prepare_catalog_library(tmp_path)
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
    assert registry["version"] == release["version"]
    assert len(registry["components"]) == len(release["components"])
    assert len(registry["templates"]) == len(release["templates"])
    assert registry["component_count"] == len(release["components"])
    assert registry["template_count"] == len(release["templates"])
    all_ids = [record["component_id"] for record in registry["components"]]
    all_ids += [record["template_id"] for record in registry["templates"]]
    assert len(all_ids) == len(set(all_ids)) == len(release["components"]) + len(release["templates"])
    assert all(record["preview_path"].startswith("previews/") for record in registry["components"])
    assert all(len(record["visual_fingerprint"]) == 16 for record in registry["components"])
    assert all(record["structural_fingerprint"].startswith("v2|") for record in registry["components"])
    html = (library / "index.html").read_text(encoding="utf-8")
    assert f"{len(release['components'])} 个可编辑组件 · {len(release['templates'])} 个整页模板" in html
    assert "蓝色标题栏" in html
    assert "来源：《数据消费驱动业务增长" in html
    assert "native-editable" in html
    assert "previews/components/frame-titlebar-blue-001.png" in html
    assert "<base" not in html.lower()


def test_catalog_builds_without_fixed_release_size(tmp_path: Path):
    library, release = _prepare_catalog_library(tmp_path)
    shrunk_components = release["components"][:-1]
    pixels = [[x * 28 for x in range(9)] for _ in range(8)]
    _write_component_deck_and_manifest(library, shrunk_components, pixels)
    shrunk = {**release, "components": shrunk_components}
    config = tmp_path / "shrunk-release.yaml"
    config.write_text(json.dumps(shrunk), encoding="utf-8")

    registry = build_catalog(config, library, release["version"])

    assert registry["component_count"] == len(shrunk_components)
    assert registry["template_count"] == len(release["templates"])
    html = (library / "index.html").read_text(encoding="utf-8")
    assert f"{len(shrunk_components)} 个可编辑组件 · {len(release['templates'])} 个整页模板" in html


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


def test_catalog_rejects_corrupt_component_deck_instead_of_trusting_manifest(tmp_path: Path):
    library, _ = _prepare_catalog_library(tmp_path)
    (library / "editable-components.pptx").write_bytes(b"not a ZIP package")
    with pytest.raises(ValueError, match="PPTX|ZIP|package|CRC"):
        build_catalog(Path("config/first-release.yaml"), library, "0.1.0")


def test_catalog_rejects_stale_notes_even_when_manifest_claims_success(tmp_path: Path):
    library, release = _prepare_catalog_library(tmp_path)
    stale = (
        f"<p:notes xmlns:p='http://schemas.openxmlformats.org/presentationml/2006/main' "
        f"xmlns:a='http://schemas.openxmlformats.org/drawingml/2006/main'><p:cSld><p:spTree><p:sp>"
        f"<p:txBody><a:p><a:r><a:t>组件ID：{release['components'][1]['component_id']}</a:t>"
        f"</a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>"
    ).encode()
    _rewrite_zip_entry(library / "editable-components.pptx", "ppt/notesSlides/notesSlide1.xml", stale)
    with pytest.raises(ValueError, match="slide 1|notes|provenance"):
        build_catalog(Path("config/first-release.yaml"), library, "0.1.0")


def test_catalog_rejects_replaced_slide_label_even_when_slide_count_matches(tmp_path: Path):
    library, _ = _prepare_catalog_library(tmp_path)
    with ZipFile(library / "editable-components.pptx") as archive:
        original = archive.read("ppt/slides/slide1.xml")
    _rewrite_zip_entry(
        library / "editable-components.pptx",
        "ppt/slides/slide1.xml",
        original.replace("蓝色标题栏".encode(), "被替换页面".encode()),
    )
    with pytest.raises(ValueError, match="slide 1|catalog label|component"):
        build_catalog(Path("config/first-release.yaml"), library, "0.1.0")


def test_catalog_publishes_every_layout_inside_a_portable_library_copy(tmp_path: Path):
    library, _ = _prepare_catalog_library(tmp_path)
    template_manifest_path = library / "page-templates.manifest.json"
    template_manifest = json.loads(template_manifest_path.read_text(encoding="utf-8"))
    for index, slide in enumerate(template_manifest["slides"], 1):
        slide["layoutPath"] = f"layout/slide-{index:02}.layout.json"
    template_manifest_path.write_text(json.dumps(template_manifest), encoding="utf-8")
    build_catalog(Path("config/first-release.yaml"), library, "0.1.0")
    portable = tmp_path / "portable-copy"
    shutil.copytree(library, portable)
    registry = json.loads((portable / "component-registry.yaml").read_text(encoding="utf-8"))
    for record in registry["components"] + registry["templates"]:
        assert (portable / record["preview_path"]).is_file(), record["preview_path"]
        assert (portable / record["layout_path"]).is_file(), record["layout_path"]
    assert all(record["layout_path"].startswith("layouts/templates/") for record in registry["templates"])
    person = next(record for record in registry["components"] if record["component_id"] == "data-person-score-card-001")
    assert person["alt_text"] == "可替换人物图片占位符"
    assert "artifact-tool 2.8.22" in person["compatibility_limitation"]
