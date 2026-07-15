#!/usr/bin/env python3
"""Persist accessibility metadata required by data-component image slots."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import tempfile
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile


PML_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

ET.register_namespace("p", PML_NS)
ET.register_namespace("a", DRAWING_NS)
ET.register_namespace("r", REL_NS)


def _finalize_slide_xml(payload: bytes) -> tuple[bytes, int]:
    root = ET.fromstring(payload)
    updated = 0
    for node in root.iter(f"{{{PML_NS}}}cNvPr"):
        name = node.attrib.get("name", "")
        if not name.startswith("component:data-") or not name.endswith(":image-slot"):
            continue
        node.set("descr", f"{name}｜可替换图片槽｜中性占位图，无真实人物")
        updated += 1
    if not updated:
        return payload, 0
    return ET.tostring(root, encoding="utf-8", xml_declaration=True), updated


def finalize_pptx(input_path: Path, output_path: Path, *, require_slot: bool = False) -> int:
    input_path = input_path.resolve()
    output_path = output_path.resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with ZipFile(input_path) as source:
            if source.testzip() is not None:
                raise ValueError("input PPTX failed CRC validation")
            with tempfile.NamedTemporaryFile(
                prefix=f".{output_path.name}.", suffix=".tmp", dir=output_path.parent, delete=False
            ) as handle:
                temporary = Path(handle.name)
            try:
                updated = 0
                with ZipFile(temporary, "w", compression=ZIP_DEFLATED) as target:
                    for info in source.infolist():
                        payload = source.read(info.filename)
                        if info.filename.startswith("ppt/slides/slide") and info.filename.endswith(".xml"):
                            payload, count = _finalize_slide_xml(payload)
                            updated += count
                        clone = type(info)(info.filename, date_time=info.date_time)
                        clone.compress_type = ZIP_DEFLATED
                        clone.external_attr = info.external_attr
                        clone.internal_attr = info.internal_attr
                        clone.comment = info.comment
                        clone.extra = info.extra
                        clone.create_system = info.create_system
                        target.writestr(clone, payload)
                if require_slot and updated == 0:
                    raise ValueError("no persisted data component image-slot was found")
                with ZipFile(temporary) as verified:
                    if verified.testzip() is not None:
                        raise ValueError("finalized PPTX failed CRC validation")
                os.replace(temporary, output_path)
                return updated
            finally:
                temporary.unlink(missing_ok=True)
    except (BadZipFile, OSError, ET.ParseError, ValueError) as error:
        raise SystemExit(f"finalize failed: {error}") from error


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--require-slot", action="store_true")
    args = parser.parse_args()
    updated = finalize_pptx(args.input, args.output, require_slot=args.require_slot)
    print(json.dumps({"output": str(args.output), "updatedImageSlots": updated}, ensure_ascii=False))


if __name__ == "__main__":
    main()
