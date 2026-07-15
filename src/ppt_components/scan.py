from pathlib import Path
import posixpath
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile


_PRESENTATION_NS = (
    "http://schemas.openxmlformats.org/presentationml/2006/main"
)
_DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
_RELATIONSHIPS_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
_OFFICE_RELATIONSHIPS_NS = (
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
)

_P = f"{{{_PRESENTATION_NS}}}"
_A = f"{{{_DRAWING_NS}}}"
_R = f"{{{_RELATIONSHIPS_NS}}}"
_OR = f"{{{_OFFICE_RELATIONSHIPS_NS}}}"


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


def presentation_slide_names(package: ZipFile) -> list[str]:
    package_names = set(package.namelist())
    required_parts = (
        "ppt/presentation.xml",
        "ppt/_rels/presentation.xml.rels",
    )
    for required_part in required_parts:
        if required_part not in package_names:
            raise ValueError(f"missing presentation part: {required_part}")

    presentation = ET.fromstring(package.read(required_parts[0]))
    relationships = ET.fromstring(package.read(required_parts[1]))
    slide_targets: dict[str, str] = {}
    for relationship in relationships.findall(f"{_R}Relationship"):
        if not relationship.get("Type", "").casefold().endswith("/slide"):
            continue
        relationship_id = relationship.get("Id")
        if not relationship_id:
            raise ValueError("missing presentation relationship Id")
        if relationship_id in slide_targets:
            raise ValueError(
                f"duplicate slide relationship Id: {relationship_id}"
            )
        slide_targets[relationship_id] = relationship.get("Target", "")

    slide_names: list[str] = []
    used_relationship_ids: set[str] = set()
    used_slide_names: set[str] = set()
    for slide_id in presentation.findall(f".//{_P}sldId"):
        relationship_id = slide_id.get(f"{_OR}id")
        if not relationship_id or relationship_id not in slide_targets:
            raise ValueError(
                f"missing presentation relationship: {relationship_id}"
            )
        if relationship_id in used_relationship_ids:
            raise ValueError(
                f"duplicate slide relationship: {relationship_id}"
            )
        used_relationship_ids.add(relationship_id)

        target = slide_targets[relationship_id]
        if target.startswith("/"):
            target = target.lstrip("/")
        else:
            target = posixpath.join("ppt", target)
        slide_name = posixpath.normpath(target)
        if not re.fullmatch(r"ppt/slides/slide\d+\.xml", slide_name):
            raise ValueError(
                f"slide relationship target is outside ppt/slides: {target}"
            )
        if slide_name in used_slide_names:
            raise ValueError(
                f"duplicate slide relationship target: {slide_name}"
            )
        if slide_name not in package_names:
            raise ValueError(
                f"missing slide part for presentation relationship: {slide_name}"
            )
        used_slide_names.add(slide_name)
        slide_names.append(slide_name)
    return slide_names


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
        slide_names = presentation_slide_names(package)

        slides: list[dict[str, object]] = []
        for number, slide_name in enumerate(slide_names, start=1):
            part_number = _slide_number(slide_name)
            slide = ET.fromstring(package.read(slide_name))
            shape_count = len(list(slide.iter(f"{_P}sp")))
            picture_count = len(list(slide.iter(f"{_P}pic")))
            parts, relationship_targets = _relationships(package, part_number)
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
