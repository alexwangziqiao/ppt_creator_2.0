import hashlib
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile

import pytest

from ppt_components.scan import classify_editability, scan_deck


def _write_presentation(
    archive: ZipFile, slide_targets: list[str]
) -> None:
    slide_ids = "".join(
        f'<p:sldId id="{256 + index}" r:id="rId{index + 1}"/>'
        for index in range(len(slide_targets))
    )
    relationships = "".join(
        (
            f'<Relationship Id="rId{index + 1}" '
            'Type="http://schemas.openxmlformats.org/'
            'officeDocument/2006/relationships/slide" '
            f'Target="{target}"/>'
        )
        for index, target in enumerate(slide_targets)
    )
    archive.writestr(
        "ppt/presentation.xml",
        f"""<?xml version="1.0" encoding="UTF-8"?>
<p:presentation
    xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
    xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>{slide_ids}</p:sldIdLst>
</p:presentation>
""",
    )
    archive.writestr(
        "ppt/_rels/presentation.xml.rels",
        f"""<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  {relationships}
</Relationships>
""",
    )


@pytest.fixture
def scan_pptx_fixture(tmp_path: Path) -> Path:
    path = tmp_path / "scan-fixture.pptx"
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(
            "ppt/slides/slide1.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:sp>
      <p:spPr><a:xfrm><a:off x="10" y="20"/><a:ext cx="30" cy="40"/></a:xfrm></p:spPr>
      <p:txBody><a:p><a:r><a:t>示例标题</a:t></a:r></a:p></p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
</p:sld>
""",
        )
        archive.writestr(
            "ppt/slides/slide2.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree/></p:cSld>
</p:sld>
""",
        )
        _write_presentation(
            archive, ["slides/slide1.xml", "slides/slide2.xml"]
        )
    return path


@pytest.fixture
def unsupported_pptx_fixture(tmp_path: Path) -> Path:
    path = tmp_path / "unsupported.pptx"
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(
            "ppt/slides/slide1.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:graphicFrame/></p:spTree></p:cSld>
</p:sld>
""",
        )
        archive.writestr(
            "ppt/slides/_rels/slide1.xml.rels",
            """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject"
    Target="../embeddings/oleObject1.bin"/>
  <Relationship Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramData"
    Target="../diagrams/data1.xml"/>
</Relationships>
""",
        )
        _write_presentation(archive, ["slides/slide1.xml"])
    return path


@pytest.fixture
def structured_pptx_fixture(tmp_path: Path) -> Path:
    path = tmp_path / "structured.pptx"
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(
            "ppt/slides/slide1.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:sp>
      <p:spPr><a:xfrm><a:off x="1" y="2"/><a:ext cx="3" cy="4"/></a:xfrm></p:spPr>
      <p:txBody><a:p><a:r><a:t>正文</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="10" y="20"/><a:ext cx="30" cy="40"/></a:xfrm></p:spPr>
      <p:txBody><a:p><a:r><a:t>真正标题</a:t></a:r><a:r><a:t>后半</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:grpSp><p:grpSpPr><a:xfrm><a:off x="100" y="200"/><a:ext cx="300" cy="400"/></a:xfrm></p:grpSpPr></p:grpSp>
    <p:pic><p:spPr><a:xfrm><a:off x="1000" y="2000"/><a:ext cx="3000" cy="4000"/></a:xfrm></p:spPr></p:pic>
    <p:graphicFrame><p:xfrm><a:off x="5" y="6"/><a:ext cx="7" cy="8"/></p:xfrm></p:graphicFrame>
    <p:cxnSp><p:spPr><a:xfrm><a:off x="50" y="60"/><a:ext cx="70" cy="80"/></a:xfrm></p:spPr></p:cxnSp>
  </p:spTree></p:cSld>
</p:sld>
""",
        )
        archive.writestr(
            "ppt/slides/_rels/slide1.xml.rels",
            """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart"
    Target="../charts/chart1.xml"/>
  <Relationship Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
    Target="../media/image1.png"/>
</Relationships>
""",
        )
        _write_presentation(archive, ["slides/slide1.xml"])
    return path


@pytest.fixture
def reordered_pptx_fixture(tmp_path: Path) -> Path:
    path = tmp_path / "reordered.pptx"
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        for part_number, title in ((1, "文件一"), (2, "文件二")):
            archive.writestr(
                f"ppt/slides/slide{part_number}.xml",
                f"""<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>{title}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>
""",
            )
        _write_presentation(
            archive, ["slides/slide2.xml", "slides/slide1.xml"]
        )
    return path


def _invalid_presentation_fixture(
    tmp_path: Path,
    name: str,
    slide_ids: str,
    relationships: str,
) -> Path:
    path = tmp_path / name
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(
            "ppt/slides/slide1.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree/></p:cSld>
</p:sld>
""",
        )
        archive.writestr(
            "ppt/presentation.xml",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<p:presentation
    xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
    xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>{slide_ids}</p:sldIdLst>
</p:presentation>
""",
        )
        archive.writestr(
            "ppt/_rels/presentation.xml.rels",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  {relationships}
</Relationships>
""",
        )
    return path


def test_scan_counts_editable_objects_and_slide_titles(scan_pptx_fixture: Path):
    result = scan_deck(scan_pptx_fixture)
    assert result["slide_count"] == 2
    assert result["slides"][0]["title"] == "示例标题"
    assert result["slides"][0]["shape_count"] >= 1
    assert result["slides"][0]["editability"] == "native-editable"


def test_scan_uses_presentation_relationship_order_for_page_numbers(
    reordered_pptx_fixture: Path,
):
    result = scan_deck(reordered_pptx_fixture)

    assert [slide["number"] for slide in result["slides"]] == [1, 2]
    assert [slide["title"] for slide in result["slides"]] == ["文件二", "文件一"]


def test_scan_rejects_missing_presentation_relationship(tmp_path: Path):
    path = _invalid_presentation_fixture(
        tmp_path,
        "missing-relationship.pptx",
        '<p:sldId id="256" r:id="rIdMissing"/>',
        (
            '<Relationship Id="rId1" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/slide" Target="slides/slide1.xml"/>'
        ),
    )

    with pytest.raises(ValueError, match="missing presentation relationship"):
        scan_deck(path)


def test_scan_rejects_duplicate_slide_relationship_target(tmp_path: Path):
    path = _invalid_presentation_fixture(
        tmp_path,
        "duplicate-relationship.pptx",
        (
            '<p:sldId id="256" r:id="rId1"/>'
            '<p:sldId id="257" r:id="rId1"/>'
        ),
        (
            '<Relationship Id="rId1" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/slide" Target="slides/slide1.xml"/>'
        ),
    )

    with pytest.raises(ValueError, match="duplicate slide relationship"):
        scan_deck(path)


def test_scan_rejects_relationship_target_outside_slides(tmp_path: Path):
    path = _invalid_presentation_fixture(
        tmp_path,
        "outside-relationship.pptx",
        '<p:sldId id="256" r:id="rId1"/>',
        (
            '<Relationship Id="rId1" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/slide" Target="../outside/slide1.xml"/>'
        ),
    )

    with pytest.raises(ValueError, match="outside ppt/slides"):
        scan_deck(path)


def test_scan_marks_ole_and_smartart_as_visual_reference(
    unsupported_pptx_fixture: Path,
):
    result = scan_deck(unsupported_pptx_fixture)
    assert result["slides"][0]["editability"] == "visual-reference"
    assert set(result["slides"][0]["blockers"]) == {"ole", "smartart"}


@pytest.mark.parametrize(
    ("parts", "shape_count", "picture_count", "expected"),
    [
        (set(), 0, 1, "image-only"),
        ({"media"}, 2, 1, "partially-editable"),
        ({"chart"}, 2, 0, "native-editable"),
    ],
)
def test_classify_editability_follows_native_picture_rules(
    parts: set[str], shape_count: int, picture_count: int, expected: str
):
    assert classify_editability(parts, shape_count, picture_count) == expected


def test_scan_records_structural_evidence(structured_pptx_fixture: Path):
    slide = scan_deck(structured_pptx_fixture)["slides"][0]

    assert slide["title"] == "真正标题后半"
    assert slide["shape_count"] == 2
    assert slide["group_count"] == 1
    assert slide["picture_count"] == 1
    assert slide["graphic_frame_count"] == 1
    assert slide["connector_count"] == 1
    assert slide["text_runs"] == ["正文", "真正标题", "后半"]
    assert slide["relationship_targets"] == {
        "chart": ["../charts/chart1.xml"],
        "media": ["../media/image1.png"],
    }
    assert {tuple(sorted(bound.items())) for bound in slide["bounds"]} >= {
        tuple(
            sorted(
                {
                    "kind": "shape",
                    "x": 10,
                    "y": 20,
                    "cx": 30,
                    "cy": 40,
                }.items()
            )
        ),
        tuple(
            sorted(
                {
                    "kind": "picture",
                    "x": 1000,
                    "y": 2000,
                    "cx": 3000,
                    "cy": 4000,
                }.items()
            )
        ),
    }


def test_scan_summarizes_deck_totals(structured_pptx_fixture: Path):
    result = scan_deck(structured_pptx_fixture)

    assert result["totals"] == {
        "shape_count": 2,
        "group_count": 1,
        "picture_count": 1,
        "graphic_frame_count": 1,
        "connector_count": 1,
    }


def test_cli_writes_full_inventory_and_selected_subset(
    tmp_path: Path, structured_pptx_fixture: Path
):
    archive_dir = tmp_path / "source-decks" / "structured" / "abc123"
    archive_dir.mkdir(parents=True)
    archived_pptx = archive_dir / "original.pptx"
    archived_pptx.write_bytes(structured_pptx_fixture.read_bytes())
    source_manifest = {
        "deck_id": "structured",
        "title": "结构示例",
        "filename": "structured.pptx",
        "sha256": hashlib.sha256(archived_pptx.read_bytes()).hexdigest(),
        "import_batch": "2026-07-15",
        "slide_count": 1,
    }
    (archive_dir / "source-manifest.json").write_text(
        json.dumps(source_manifest, ensure_ascii=False), encoding="utf-8"
    )
    before = archived_pptx.read_bytes()
    out_dir = tmp_path / "inspection"

    result = subprocess.run(
        [
            sys.executable,
            "scripts/inspect_deck.py",
            str(archived_pptx),
            "--out-dir",
            str(out_dir),
            "--selected-slides",
            "1",
        ],
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr
    inventory = json.loads(
        (out_dir / "deck-inventory.json").read_text(encoding="utf-8")
    )
    candidates = json.loads(
        (out_dir / "candidate-slides.json").read_text(encoding="utf-8")
    )
    assert inventory["source_deck"] == source_manifest
    assert inventory["slide_count"] == 1
    assert candidates["source_deck"] == source_manifest
    assert candidates["selected_slide_numbers"] == [1]
    assert candidates["selected_slide_count"] == 1
    assert [slide["number"] for slide in candidates["slides"]] == [1]
    assert archived_pptx.read_bytes() == before


def test_cli_rejects_manifest_with_wrong_sha256_before_writing_outputs(
    tmp_path: Path, structured_pptx_fixture: Path
):
    archive_dir = tmp_path / "source-decks" / "structured" / "abc123"
    archive_dir.mkdir(parents=True)
    archived_pptx = archive_dir / "original.pptx"
    archived_pptx.write_bytes(structured_pptx_fixture.read_bytes())
    (archive_dir / "source-manifest.json").write_text(
        json.dumps(
            {
                "deck_id": "structured",
                "title": "结构示例",
                "filename": "structured.pptx",
                "sha256": "0" * 64,
                "import_batch": "2026-07-15",
                "slide_count": 1,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    out_dir = tmp_path / "inspection"

    result = subprocess.run(
        [
            sys.executable,
            "scripts/inspect_deck.py",
            str(archived_pptx),
            "--out-dir",
            str(out_dir),
            "--selected-slides",
            "1",
        ],
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "sha256" in result.stderr.casefold()
    assert not (out_dir / "deck-inventory.json").exists()
    assert not (out_dir / "candidate-slides.json").exists()
