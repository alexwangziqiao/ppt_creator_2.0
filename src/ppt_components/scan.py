from pathlib import Path
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile


_PRESENTATION_NS = (
    "http://schemas.openxmlformats.org/presentationml/2006/main"
)
_DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
_RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships"

_P = f"{{{_PRESENTATION_NS}}}"
_A = f"{{{_DRAWING_NS}}}"
_R = f"{{{_RELATIONSHIPS_NS}}}"


def classify_editability(
    parts: set[str], shape_count: int, picture_count: int
) -> str:
    if {"ole", "smartart"} & parts:
        return "visual-reference"
    if shape_count == 0 and picture_count > 0:
        return "image-only"
    if picture_count > 0:
        return "partially-editable"
    return "native-editable"


def _slide_number(name: str) -> int:
    match = re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name)
    if match is None:
        raise ValueError(f"invalid slide part name: {name}")
    return int(match.group(1))


def _relationships(
    package: ZipFile, slide_number: int
) -> tuple[set[str], dict[str, list[str]]]:
    relationship_name = (
        f"ppt/slides/_rels/slide{slide_number}.xml.rels"
    )
    if relationship_name not in package.namelist():
        return set(), {}

    parts: set[str] = set()
    targets: dict[str, list[str]] = {}
    relationships = ET.fromstring(package.read(relationship_name))
    for relationship in relationships.findall(f"{_R}Relationship"):
        relationship_type = relationship.get("Type", "").casefold()
        target = relationship.get("Target", "")
        kind: str | None = None
        if relationship_type.endswith("/chart"):
            kind = "chart"
        elif "/diagram" in relationship_type:
            kind = "smartart"
        if relationship_type.endswith("/oleobject"):
            kind = "ole"
        elif relationship_type.endswith(
            ("/image", "/audio", "/video", "/media")
        ):
            kind = "media"
        if kind is not None:
            parts.add(kind)
            targets.setdefault(kind, []).append(target)
    return parts, targets


def _shape_text(shape: ET.Element) -> str:
    return "".join(
        node.text or "" for node in shape.iter(f"{_A}t")
    ).strip()


def _title_text(slide: ET.Element) -> str:
    shapes = list(slide.iter(f"{_P}sp"))
    for shape in shapes:
        placeholder = shape.find(f".//{_P}ph")
        if (
            placeholder is not None
            and placeholder.get("type") in {"title", "ctrTitle"}
        ):
            text = _shape_text(shape)
            if text:
                return text

    for shape in shapes:
        text = _shape_text(shape)
        if text:
            return text
    return ""


def _bounds(slide: ET.Element) -> list[dict[str, int | str]]:
    object_paths = (
        ("shape", f"{_P}sp", f"{_P}spPr/{_A}xfrm"),
        ("group", f"{_P}grpSp", f"{_P}grpSpPr/{_A}xfrm"),
        ("picture", f"{_P}pic", f"{_P}spPr/{_A}xfrm"),
        ("graphic-frame", f"{_P}graphicFrame", f"{_P}xfrm"),
        ("connector", f"{_P}cxnSp", f"{_P}spPr/{_A}xfrm"),
    )
    bounds: list[dict[str, int | str]] = []
    for kind, object_tag, transform_path in object_paths:
        for item in slide.iter(object_tag):
            transform = item.find(transform_path)
            if transform is None:
                continue
            offset = transform.find(f"{_A}off")
            extent = transform.find(f"{_A}ext")
            if offset is None or extent is None:
                continue
            bounds.append(
                {
                    "kind": kind,
                    "x": int(offset.get("x", "0")),
                    "y": int(offset.get("y", "0")),
                    "cx": int(extent.get("cx", "0")),
                    "cy": int(extent.get("cy", "0")),
                }
            )
    return bounds


def scan_deck(pptx: Path) -> dict[str, object]:
    with ZipFile(Path(pptx)) as package:
        slide_names = sorted(
            (
                name
                for name in package.namelist()
                if re.fullmatch(r"ppt/slides/slide\d+\.xml", name)
            ),
            key=_slide_number,
        )

        slides: list[dict[str, object]] = []
        for slide_name in slide_names:
            number = _slide_number(slide_name)
            slide = ET.fromstring(package.read(slide_name))
            shape_count = len(list(slide.iter(f"{_P}sp")))
            picture_count = len(list(slide.iter(f"{_P}pic")))
            parts, relationship_targets = _relationships(package, number)
            slides.append(
                {
                    "number": number,
                    "title": _title_text(slide),
                    "shape_count": shape_count,
                    "group_count": len(list(slide.iter(f"{_P}grpSp"))),
                    "picture_count": picture_count,
                    "graphic_frame_count": len(
                        list(slide.iter(f"{_P}graphicFrame"))
                    ),
                    "connector_count": len(list(slide.iter(f"{_P}cxnSp"))),
                    "text_runs": [
                        node.text or "" for node in slide.iter(f"{_A}t")
                    ],
                    "bounds": _bounds(slide),
                    "parts": sorted(parts),
                    "relationship_targets": relationship_targets,
                    "editability": classify_editability(
                        parts, shape_count, picture_count
                    ),
                    "blockers": sorted(parts & {"ole", "smartart"}),
                }
            )

    count_keys = (
        "shape_count",
        "group_count",
        "picture_count",
        "graphic_frame_count",
        "connector_count",
    )
    totals = {
        key: sum(int(slide[key]) for slide in slides) for key in count_keys
    }
    return {"slide_count": len(slides), "totals": totals, "slides": slides}
