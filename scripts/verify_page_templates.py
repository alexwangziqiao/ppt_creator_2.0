#!/usr/bin/env python3
"""Independent OOXML audit for the released page-template deck."""

from __future__ import annotations

import argparse
import json
import zipfile
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree as ET


NS = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pr": "http://schemas.openxmlformats.org/package/2006/relationships",
}
SENSITIVE_PATTERNS = (
    "南京银行",
    "南京",
    "徐小锋",
    "鑫星榜",
    "魔数师",
    "代发锦囊",
    "叶淑臣",
    "韩轩",
    "勇瑜峥",
    "江丽妮",
)
EXPECTED_SOURCE_SLIDES = [3, 13, 27, 29, 47, 76, 15, 18, 25, 71]
PORTABLE_TYPEFACE = "Arial"
FORBIDDEN_TYPEFACES = ("楷体", "华文行楷", "仿宋")


def _read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _xml(archive: zipfile.ZipFile, name: str) -> ET.Element:
    return ET.fromstring(archive.read(name))


def _slide_parts(archive: zipfile.ZipFile) -> list[str]:
    presentation = _xml(archive, "ppt/presentation.xml")
    rels = _xml(archive, "ppt/_rels/presentation.xml.rels")
    targets = {
        rel.attrib["Id"]: rel.attrib["Target"]
        for rel in rels.findall("pr:Relationship", NS)
    }
    parts: list[str] = []
    for slide_id in presentation.findall("p:sldIdLst/p:sldId", NS):
        relationship_id = slide_id.attrib[f"{{{NS['r']}}}id"]
        target = targets[relationship_id]
        if target.startswith("/"):
            parts.append(target.lstrip("/"))
        else:
            parts.append(_normalize_part(str(PurePosixPath("ppt") / target)))
    return parts


def _normalize_part(part: str) -> str:
    pieces: list[str] = []
    for piece in PurePosixPath(part).parts:
        if piece == "..":
            if pieces:
                pieces.pop()
        elif piece not in ("", ".", "/"):
            pieces.append(piece)
    return "/".join(pieces)


def _text(root: ET.Element) -> str:
    return "\n".join(node.text or "" for node in root.findall(".//a:t", NS))


def audit(deck: Path, frame_map_path: Path, manifest_path: Path) -> dict:
    frame_map = _read_json(frame_map_path)
    manifest = _read_json(manifest_path)
    with zipfile.ZipFile(deck) as archive:
        corrupt = archive.testzip()
        if corrupt:
            raise ValueError(f"corrupt ZIP member: {corrupt}")
        slides = _slide_parts(archive)
        empty_placeholders = 0
        notes_verified = 0
        visible_chunks: list[tuple[str, str]] = []
        slot_names: set[str] = set()
        typeface_counts: dict[str, int] = {}
        auto_fit_shape_count = 0

        for index, slide_part in enumerate(slides, start=1):
            root = _xml(archive, slide_part)
            visible_chunks.append((slide_part, _text(root)))
            for node in root.iter():
                typeface = node.attrib.get("typeface")
                if typeface:
                    typeface_counts[typeface] = typeface_counts.get(typeface, 0) + 1
            auto_fit_shape_count += len(root.findall(".//a:spAutoFit", NS))
            for shape in root.findall(".//p:sp", NS):
                if shape.find("./p:nvSpPr/p:nvPr/p:ph", NS) is not None:
                    if not "".join(node.text or "" for node in shape.findall(".//a:t", NS)).strip():
                        empty_placeholders += 1
                cnvpr = shape.find("./p:nvSpPr/p:cNvPr", NS)
                if cnvpr is not None and cnvpr.attrib.get("name", "").startswith("image-slot::"):
                    slot_names.add(cnvpr.attrib["name"])

            slide_path = PurePosixPath(slide_part)
            rels_part = str(slide_path.parent / "_rels" / f"{slide_path.name}.rels")
            notes_part = None
            if rels_part in archive.namelist():
                rels = _xml(archive, rels_part)
                for rel in rels.findall("pr:Relationship", NS):
                    if rel.attrib.get("Type", "").endswith("/notesSlide"):
                        notes_part = _normalize_part(str(slide_path.parent / rel.attrib["Target"]))
                        break
            if notes_part and notes_part in archive.namelist():
                note_text = _text(_xml(archive, notes_part))
                required = (
                    "来源PPT：",
                    "来源文件：",
                    f"来源页码：{EXPECTED_SOURCE_SLIDES[index - 1]}",
                    "来源页标题：",
                )
                if all(token in note_text for token in required):
                    notes_verified += 1

        for name in archive.namelist():
            if "/charts/chart" in name and name.endswith(".xml"):
                chart_root = _xml(archive, name)
                visible_chunks.append((name, _text(chart_root)))
                for node in chart_root.iter():
                    typeface = node.attrib.get("typeface")
                    if typeface:
                        typeface_counts[typeface] = typeface_counts.get(typeface, 0) + 1

    sensitive_matches = []
    for part, text in visible_chunks:
        for pattern in SENSITIVE_PATTERNS:
            if pattern in text:
                sensitive_matches.append({"pattern": pattern, "part": part})

    declared = [target["targetId"] for target in frame_map["globalEditTargets"]]
    declared.extend(
        target["targetId"]
        for slide in frame_map["outputSlides"]
        for target in slide["editTargets"]
    )
    ledger_ids = {
        entry["sourceObjectId"]
        for entry in manifest.get("replacedRasterObjects", [])
    }
    expected_rasters = {
        target["targetId"]
        for slide in frame_map["outputSlides"]
        for target in slide["editTargets"]
        if target["action"] == "replace-image-slot"
    }
    expected_slot_names = {f"image-slot::{target_id}" for target_id in expected_rasters}
    frame_map_applied = (
        declared == manifest.get("declaredEditTargets")
        and declared == manifest.get("appliedEditTargets")
    )
    result = {
        "slideCount": len(slides),
        "provenanceNotesVerified": notes_verified,
        "emptyPlaceholderCount": empty_placeholders,
        "remainingSensitiveTextMatches": sensitive_matches,
        "replacedRasterObjectsVerified": len(expected_rasters & ledger_ids),
        "frameMapTargetsApplied": frame_map_applied,
        "nativeImageSlotsVerified": len(expected_slot_names & slot_names),
        "portableTypeface": PORTABLE_TYPEFACE,
        "portableTypefaceCount": typeface_counts.get(PORTABLE_TYPEFACE, 0),
        "autoFitShapeCount": auto_fit_shape_count,
        "forbiddenTypefaceCounts": {
            typeface: typeface_counts.get(typeface, 0)
            for typeface in FORBIDDEN_TYPEFACES
        },
        "nonPortableTypefaceCounts": {
            typeface: count
            for typeface, count in sorted(typeface_counts.items())
            if typeface != PORTABLE_TYPEFACE and count
        },
    }
    if len(slides) != 10:
        raise ValueError(f"expected 10 slides, found {len(slides)}")
    if notes_verified != 10:
        raise ValueError(f"expected 10 provenance notes, found {notes_verified}")
    if empty_placeholders:
        raise ValueError(f"found {empty_placeholders} empty placeholders")
    if sensitive_matches:
        raise ValueError(f"visible sensitive text remains: {sensitive_matches[:8]}")
    if len(expected_rasters) != 11 or ledger_ids != expected_rasters:
        raise ValueError("replacement ledger does not exactly cover the 11 sensitive rasters")
    if slot_names != expected_slot_names:
        raise ValueError("exported native image-slot names do not match the replacement ledger")
    if not frame_map_applied:
        raise ValueError("declared and applied frame-map targets differ")
    forbidden_counts = result["forbiddenTypefaceCounts"]
    if any(forbidden_counts.values()):
        raise ValueError(f"forbidden non-portable typefaces remain: {forbidden_counts}")
    if not result["portableTypefaceCount"]:
        raise ValueError(f"portable typeface is not explicit: {PORTABLE_TYPEFACE}")
    if result["nonPortableTypefaceCounts"]:
        raise ValueError(
            f"non-portable typefaces remain: {result['nonPortableTypefaceCounts']}"
        )
    if auto_fit_shape_count:
        raise ValueError(f"found {auto_fit_shape_count} text frames with shape auto-fit enabled")
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("deck", type=Path)
    parser.add_argument("--frame-map", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(audit(args.deck, args.frame_map, args.manifest), ensure_ascii=False))


if __name__ == "__main__":
    main()
