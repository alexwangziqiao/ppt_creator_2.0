#!/usr/bin/env python3
"""Build the portable component registry and static preview gallery."""

from __future__ import annotations

import argparse
from copy import deepcopy
from html import escape
import json
import os
from pathlib import Path
import posixpath
import shutil
import sys
import tempfile
from typing import Any, Mapping
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ppt_components.registry import difference_hash, structural_fingerprint


PROJECT_ROOT = Path(__file__).resolve().parents[1]
PML_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
OFFICE_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
PERSON_SLOT_ID = "data-person-score-card-001"
PERSON_SLOT_NAME = f"component:{PERSON_SLOT_ID}:image-slot"
PERSON_SLOT_ALT_TEXT = "可替换人物图片占位符"
ARTIFACT_TOOL_LIMITATION = (
    "artifact-tool 2.8.22 exporter limitation: PowerPoint p:cNvPr descr/alt text is not preserved; "
    "image-slot semantics are carried by the embedded neutral SVG <title>/<desc>, the named "
    "image-slot object, a visible native label, and registry alt_text."
)


def _load_json(path: Path, label: str) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise ValueError(f"missing {label}: {path}") from error
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f"invalid {label} {path}: {error}") from error
    if not isinstance(value, dict):
        raise ValueError(f"{label} must contain one object: {path}")
    return value


def _write_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", prefix=f".{path.name}.", suffix=".tmp", dir=path.parent, delete=False
    ) as handle:
        temporary = Path(handle.name)
        handle.write(text)
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def _validate_release(release: Mapping[str, Any], version: str) -> None:
    components = release.get("components")
    templates = release.get("templates")
    if not isinstance(components, list) or not components:
        raise ValueError("release config must contain at least one component")
    if not isinstance(templates, list) or not templates:
        raise ValueError("release config must contain at least one template")
    if release.get("version") != version:
        raise ValueError(f"release version {release.get('version')!r} does not match requested {version!r}")
    ids: list[str] = []
    for label, records, key in (
        ("component", components, "component_id"),
        ("template", templates, "template_id"),
    ):
        for index, record in enumerate(records):
            value = record.get(key) if isinstance(record, Mapping) else None
            if not isinstance(value, str) or not value:
                raise ValueError(f"{label}[{index}].{key} must be a non-empty string")
            ids.append(value)
    duplicates = sorted({value for value in ids if ids.count(value) > 1})
    if duplicates:
        raise ValueError(f"duplicate release IDs: {', '.join(duplicates)}")


def _relationship_target(source_entry: str, target: str) -> str:
    if target.startswith("/"):
        resolved = posixpath.normpath(target.lstrip("/"))
    else:
        resolved = posixpath.normpath(posixpath.join(posixpath.dirname(source_entry), target))
    if resolved == ".." or resolved.startswith("../"):
        raise ValueError(f"relationship target escapes PPTX package: {target}")
    return resolved


def _xml(archive: ZipFile, entry: str, label: str) -> ET.Element:
    try:
        payload = archive.read(entry)
    except KeyError as error:
        raise ValueError(f"PPTX is missing {label}: {entry}") from error
    try:
        return ET.fromstring(payload)
    except ET.ParseError as error:
        raise ValueError(f"PPTX contains invalid {label}: {entry}") from error


def _relationships(archive: ZipFile, entry: str) -> list[dict[str, str]]:
    root = _xml(archive, entry, "relationship XML")
    return [dict(node.attrib) for node in root.findall(f"{{{PACKAGE_REL_NS}}}Relationship")]


def _presentation_slide_order(archive: ZipFile) -> list[str]:
    presentation = _xml(archive, "ppt/presentation.xml", "presentation XML")
    rels = {
        relation.get("Id"): relation.get("Target")
        for relation in _relationships(archive, "ppt/_rels/presentation.xml.rels")
        if relation.get("Type", "").endswith("/slide")
    }
    result: list[str] = []
    for index, node in enumerate(presentation.findall(f".//{{{PML_NS}}}sldId"), 1):
        relationship_id = node.attrib.get(f"{{{OFFICE_REL_NS}}}id")
        target = rels.get(relationship_id)
        if not target:
            raise ValueError(f"presentation slide {index} is missing its relationship target")
        result.append(_relationship_target("ppt/presentation.xml", target))
    return result


def _slide_relationship_entry(slide_entry: str) -> str:
    return posixpath.join(
        posixpath.dirname(slide_entry),
        "_rels",
        f"{posixpath.basename(slide_entry)}.rels",
    )


def _package_text(root: ET.Element) -> str:
    return "".join(root.itertext())


def _assert_no_external_relationships(archive: ZipFile) -> None:
    for entry in archive.namelist():
        if not entry.endswith(".rels"):
            continue
        for relationship in _relationships(archive, entry):
            if relationship.get("TargetMode", "").lower() == "external":
                raise ValueError(f"PPTX contains an external relationship in {entry}")


def _open_and_crc_check(path: Path, label: str) -> ZipFile:
    try:
        archive = ZipFile(path)
    except (BadZipFile, OSError) as error:
        raise ValueError(f"invalid {label} PPTX/ZIP package: {path}") from error
    try:
        bad_entry = archive.testzip()
    except (BadZipFile, OSError, zlib.error) as error:
        archive.close()
        raise ValueError(f"invalid {label} PPTX/ZIP package or CRC: {path}") from error
    if bad_entry:
        archive.close()
        raise ValueError(f"{label} PPTX failed CRC validation at {bad_entry}")
    return archive


def _audit_component_deck(path: Path, records: list[Mapping[str, Any]]) -> None:
    archive = _open_and_crc_check(path, "editable component")
    try:
        _assert_no_external_relationships(archive)
        slide_entries = _presentation_slide_order(archive)
        notes_entries = [
            entry for entry in archive.namelist()
            if entry.startswith("ppt/notesSlides/notesSlide") and entry.endswith(".xml")
        ]
        if len(slide_entries) != len(records) or len(notes_entries) != len(records):
            raise ValueError(
                f"editable component PPTX must contain {len(records)} ordered slides and notes; "
                f"found {len(slide_entries)}/{len(notes_entries)}"
            )
        person_slide_entry: str | None = None
        person_relationships: list[dict[str, str]] = []
        for index, (slide_entry, record) in enumerate(zip(slide_entries, records), 1):
            slide = _xml(archive, slide_entry, f"slide {index}")
            slide_text = _package_text(slide)
            object_names = {
                node.attrib.get("name", "")
                for node in slide.findall(f".//{{{PML_NS}}}cNvPr")
            }
            component_id = str(record["component_id"])
            expected_label_name = f"catalog-label:{component_id}"
            expected_label_text = f"{record['name_zh']}｜{component_id}"
            if expected_label_name not in object_names or expected_label_text not in slide_text:
                raise ValueError(f"slide {index} is missing catalog label for component {component_id}")
            relationships = _relationships(archive, _slide_relationship_entry(slide_entry))
            notes_relationship = next(
                (relationship for relationship in relationships if relationship.get("Type", "").endswith("/notesSlide")),
                None,
            )
            if not notes_relationship or not notes_relationship.get("Target"):
                raise ValueError(f"slide {index} is missing its notes relationship")
            note_entry = _relationship_target(slide_entry, notes_relationship["Target"])
            note_text = _package_text(_xml(archive, note_entry, f"slide {index} notes"))
            provenance = _provenance(record)["label"]
            expected_notes = (
                f"组件ID：{component_id}",
                f"中文名称：{record['name_zh']}",
                provenance,
                f"导入批次：{record['import_batch']}",
                f"源文件SHA-256：{record['source_file_hash']}",
                f"编辑能力：{record['editability']}",
            )
            for expected in expected_notes:
                if expected not in note_text:
                    raise ValueError(f"slide {index} notes/provenance are stale for {component_id}: missing {expected}")
            if component_id == PERSON_SLOT_ID:
                person_slide_entry = slide_entry
                person_relationships = relationships
                pictures = slide.findall(f".//{{{PML_NS}}}pic")
                picture_names = {
                    node.attrib.get("name", "")
                    for picture in pictures
                    for node in picture.findall(f".//{{{PML_NS}}}cNvPr")
                }
                if PERSON_SLOT_NAME not in picture_names:
                    raise ValueError("person component is missing its named image-slot p:pic")
                if f"{PERSON_SLOT_NAME}:label" not in object_names or "图片槽" not in slide_text:
                    raise ValueError("person component is missing its visible native image-slot label")
        if person_slide_entry is None:
            raise ValueError("editable component PPTX is missing the person image-slot slide")
        image_entries = [
            _relationship_target(person_slide_entry, relationship["Target"])
            for relationship in person_relationships
            if relationship.get("Type", "").endswith("/image") and relationship.get("Target")
        ]
        svg_entry = next((entry for entry in image_entries if entry.endswith(".svg")), None)
        if not svg_entry:
            raise ValueError("person image-slot has no embedded neutral SVG media")
        try:
            svg = ET.fromstring(archive.read(svg_entry))
        except (KeyError, ET.ParseError) as error:
            raise ValueError("person image-slot neutral SVG is missing or invalid") from error
        svg_title = next((node.text for node in svg.iter() if node.tag.endswith("}title")), None)
        svg_description = next((node.text for node in svg.iter() if node.tag.endswith("}desc")), None)
        if svg_title != "可替换人物图片槽" or svg_description != "中性占位图，无真实人物":
            raise ValueError("person image-slot SVG must preserve fixed title/description semantics")
    finally:
        archive.close()


def _audit_template_deck(path: Path, expected_slides: int) -> None:
    archive = _open_and_crc_check(path, "page template")
    try:
        _assert_no_external_relationships(archive)
        slide_entries = _presentation_slide_order(archive)
        if len(slide_entries) != expected_slides:
            raise ValueError(
                f"page template PPTX must contain {expected_slides} ordered slides; found {len(slide_entries)}"
            )
        for index, entry in enumerate(slide_entries, 1):
            _xml(archive, entry, f"template slide {index}")
    finally:
        archive.close()


def _require_deck_manifests(
    library: Path,
    *,
    expected_components: int,
    expected_templates: int,
) -> tuple[dict[str, Any], dict[str, Any]]:
    component_manifest = _load_json(
        library / "editable-components.manifest.json", "editable-components.manifest.json"
    )
    template_manifest = _load_json(library / "page-templates.manifest.json", "page-templates.manifest.json")
    for filename in ("editable-components.pptx", "page-templates.pptx"):
        path = library / filename
        if not path.is_file():
            raise ValueError(f"missing deck: {path}")
    if component_manifest.get("slideCount") != expected_components:
        raise ValueError(f"editable component manifest must report exactly {expected_components} slides")
    if component_manifest.get("artifactReimportSlideCount") != expected_components:
        raise ValueError(
            f"editable component manifest must report a {expected_components}-slide artifact-tool reimport"
        )
    if component_manifest.get("provenanceNotesVerified") != expected_components:
        raise ValueError(f"editable component manifest must verify all {expected_components} provenance notes")
    if component_manifest.get("externalRelationshipCount") != 0:
        raise ValueError("editable component deck must not contain external relationships")
    if template_manifest.get("slideCount") != expected_templates:
        raise ValueError(f"page template manifest must report exactly {expected_templates} slides")
    if template_manifest.get("artifactReimportSlideCount") != expected_templates:
        raise ValueError(
            f"page template manifest must report a {expected_templates}-slide artifact-tool reimport"
        )
    return component_manifest, template_manifest


def _index_manifest_slides(manifest: Mapping[str, Any], id_key: str, expected: int) -> dict[str, dict[str, Any]]:
    slides = manifest.get("slides")
    if not isinstance(slides, list) or len(slides) != expected:
        raise ValueError(f"deck manifest must contain exactly {expected} slide records")
    result: dict[str, dict[str, Any]] = {}
    for index, slide in enumerate(slides):
        identifier = slide.get(id_key) if isinstance(slide, Mapping) else None
        if not isinstance(identifier, str) or not identifier:
            raise ValueError(f"deck manifest slide {index + 1} is missing {id_key}")
        if identifier in result:
            raise ValueError(f"duplicate {id_key} in deck manifest: {identifier}")
        result[identifier] = dict(slide)
    return result


def _relative_library_path(library: Path, value: str, label: str) -> tuple[str, Path]:
    if not isinstance(value, str) or not value:
        raise ValueError(f"missing {label}")
    candidate = Path(value)
    if candidate.is_absolute() or ".." in candidate.parts:
        raise ValueError(f"{label} must be relative to the library: {value}")
    normalized = Path(*[part for part in candidate.parts if part not in ("", ".")])
    path = (library / normalized).resolve()
    try:
        path.relative_to(library.resolve())
    except ValueError as error:
        raise ValueError(f"{label} escapes the library: {value}") from error
    if not path.is_file():
        raise ValueError(f"missing {label}: {path}")
    return normalized.as_posix(), path


def _template_layout_path(library: Path, value: str, template_id: str, output_slide: int) -> tuple[str, Path]:
    source: Path | None = None
    try:
        _, source = _relative_library_path(library, value, f"layout for {template_id}")
    except ValueError as original_error:
        candidates = [
            PROJECT_ROOT / "work" / "page-templates" / value,
            PROJECT_ROOT / "work" / "page-templates" / "layout" / f"slide-{output_slide:02}.layout.json",
        ]
        for candidate in candidates:
            if candidate.is_file():
                source = candidate
                break
        if source is None:
            raise original_error
    relative = Path("layouts") / "templates" / f"{template_id}.layout.json"
    destination = library / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    if source.resolve() != destination.resolve():
        shutil.copyfile(source, destination)
    return relative.as_posix(), destination


def _provenance(record: Mapping[str, Any]) -> dict[str, Any]:
    label = (
        f"来源：《{record['source_deck_title']}》｜{record['source_filename']}｜"
        f"第 {record['source_slide_number']} 页｜{record['source_slide_title']}"
    )
    return {
        "source_deck_title": record["source_deck_title"],
        "source_filename": record["source_filename"],
        "source_slide_number": record["source_slide_number"],
        "source_slide_title": record["source_slide_title"],
        "source_file_hash": record["source_file_hash"],
        "import_batch": record["import_batch"],
        "label": label,
    }


def _build_record(
    source: Mapping[str, Any],
    *,
    version: str,
    preview_path: str,
    preview_file: Path,
    layout_path: str,
    layout_file: Path,
    deck: str,
    slide_number: int,
) -> dict[str, Any]:
    layout = _load_json(layout_file, f"layout for {source.get('component_id') or source.get('template_id')}")
    result = deepcopy(dict(source))
    provenance = _provenance(source)
    result.update(
        {
            "version": version,
            "deck_path": deck,
            "deck_slide_number": slide_number,
            "preview_path": preview_path,
            "layout_path": layout_path,
            "structural_fingerprint": structural_fingerprint(layout),
            "visual_fingerprint": difference_hash(preview_file),
            "provenance": provenance,
            "provenance_label": provenance["label"],
            "provenance_history": [provenance],
            "introduced_in": source.get("introduced_in") or version,
            "status": source.get("status") or "selected",
            "editability": source.get("editability") or "native-editable",
            "compatibility": source.get("compatibility") or "pending-validation",
        }
    )
    if source.get("component_id") == PERSON_SLOT_ID:
        result["alt_text"] = source.get("alt_text") or PERSON_SLOT_ALT_TEXT
        result["compatibility_limitation"] = ARTIFACT_TOOL_LIMITATION
    return result


def _gallery_card(record: Mapping[str, Any], id_key: str, kind_zh: str) -> str:
    keywords = " · ".join(str(value) for value in record.get("keywords", []))
    return f"""
      <article class="card" data-category="{escape(str(record['category']))}">
        <img src="{escape(str(record['preview_path']))}" alt="{escape(str(record['name_zh']))}预览">
        <div class="card-body">
          <p class="kind">{escape(kind_zh)} · {escape(str(record['category']))}</p>
          <h2>{escape(str(record['name_zh']))}</h2>
          <code>{escape(str(record[id_key]))}</code>
          <p class="keywords">{escape(keywords)}</p>
          <dl>
            <div><dt>可编辑性</dt><dd>{escape(str(record['editability']))}</dd></div>
            <div><dt>兼容性</dt><dd>{escape(str(record['compatibility']))}</dd></div>
          </dl>
          <p class="source">{escape(str(record['provenance_label']))}</p>
        </div>
      </article>"""


def _gallery_html(components: list[dict[str, Any]], templates: list[dict[str, Any]], version: str) -> str:
    cards = "\n".join(
        [_gallery_card(record, "component_id", "组件") for record in components]
        + [_gallery_card(record, "template_id", "整页模板") for record in templates]
    )
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>数智化 PPT 组件库 v{escape(version)}</title>
  <style>
    :root {{ color-scheme: light; font-family: "微软雅黑", "Microsoft YaHei", Arial, sans-serif; color: #2e2e38; background: #f5f8fc; }}
    * {{ box-sizing: border-box; }} body {{ margin: 0; }}
    header {{ padding: 40px clamp(24px, 6vw, 88px) 24px; background: #006eff; color: white; }}
    header h1 {{ margin: 0 0 8px; font-size: clamp(28px, 4vw, 46px); }} header p {{ margin: 0; opacity: .88; }}
    main {{ padding: 30px clamp(20px, 5vw, 72px) 64px; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(310px, 1fr)); gap: 24px; max-width: 1600px; margin: 0 auto; }}
    .card {{ overflow: hidden; border: 1px solid #d8e2f0; border-radius: 16px; background: white; box-shadow: 0 8px 24px rgba(0,72,191,.08); }}
    .card img {{ display: block; width: 100%; aspect-ratio: 16/9; object-fit: contain; background: white; border-bottom: 1px solid #d8e2f0; }}
    .card-body {{ padding: 20px; }} .kind {{ margin: 0 0 8px; color: #197ed9; font-weight: 700; }}
    h2 {{ margin: 0 0 8px; font-size: 24px; }} code {{ color: #0048bf; overflow-wrap: anywhere; }}
    .keywords {{ color: #697386; }} dl {{ margin: 16px 0; }} dl div {{ display: grid; grid-template-columns: 78px 1fr; gap: 12px; margin: 6px 0; }}
    dt {{ color: #697386; }} dd {{ margin: 0; }} .source {{ margin: 16px 0 0; padding-top: 14px; border-top: 1px solid #e7edf6; font-size: 14px; line-height: 1.6; }}
  </style>
</head>
<body>
  <header><h1>数智化 PPT 组件库</h1><p>v{escape(version)} · {len(components)} 个可编辑组件 · {len(templates)} 个整页模板</p></header>
  <main><section class="grid">{cards}</section></main>
</body>
</html>
"""


def build_catalog(config: Path, library: Path, version: str) -> dict[str, Any]:
    config = config.resolve()
    library = library.resolve()
    release = _load_json(config, "release config")
    _validate_release(release, version)
    component_manifest, template_manifest = _require_deck_manifests(
        library,
        expected_components=len(release["components"]),
        expected_templates=len(release["templates"]),
    )
    component_slides = _index_manifest_slides(component_manifest, "componentId", len(release["components"]))
    template_slides = _index_manifest_slides(template_manifest, "templateId", len(release["templates"]))
    _audit_component_deck(library / "editable-components.pptx", release["components"])
    _audit_template_deck(library / "page-templates.pptx", len(release["templates"]))

    components: list[dict[str, Any]] = []
    for record in release["components"]:
        component_id = record["component_id"]
        if component_id not in component_slides:
            raise ValueError(f"component deck manifest is missing {component_id}")
        slide = component_slides[component_id]
        preview_path, preview_file = _relative_library_path(
            library, slide.get("previewPath"), f"preview for {component_id}"
        )
        layout_path, layout_file = _relative_library_path(
            library, slide.get("layoutPath"), f"layout for {component_id}"
        )
        components.append(
            _build_record(
                record,
                version=version,
                preview_path=preview_path,
                preview_file=preview_file,
                layout_path=layout_path,
                layout_file=layout_file,
                deck="editable-components.pptx",
                slide_number=int(slide.get("slideNumber", len(components) + 1)),
            )
        )

    templates: list[dict[str, Any]] = []
    for record in release["templates"]:
        template_id = record["template_id"]
        if template_id not in template_slides:
            raise ValueError(f"page template manifest is missing {template_id}")
        slide = template_slides[template_id]
        output_slide = int(slide.get("outputSlide", len(templates) + 1))
        preview_path, preview_file = _relative_library_path(
            library, slide.get("previewPath"), f"preview for {template_id}"
        )
        layout_path, layout_file = _template_layout_path(
            library, slide.get("layoutPath"), template_id, output_slide
        )
        templates.append(
            _build_record(
                record,
                version=version,
                preview_path=preview_path,
                preview_file=preview_file,
                layout_path=layout_path,
                layout_file=layout_file,
                deck="page-templates.pptx",
                slide_number=output_slide,
            )
        )

    all_ids = [record["component_id"] for record in components] + [record["template_id"] for record in templates]
    if len(all_ids) != len(set(all_ids)):
        raise ValueError("duplicate IDs remain after catalog build")
    registry = {
        "schema_version": 1,
        "version": version,
        "component_count": len(components),
        "template_count": len(templates),
        "components": components,
        "templates": templates,
    }
    _write_atomic(
        library / "component-registry.yaml",
        f"{json.dumps(registry, ensure_ascii=False, indent=2)}\n",
    )
    _write_atomic(library / "index.html", _gallery_html(components, templates, version))
    return registry


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--library", required=True, type=Path)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    try:
        registry = build_catalog(args.config, args.library, args.version)
    except ValueError as error:
        parser.exit(1, f"catalog build failed: {error}\n")
    print(
        json.dumps(
            {
                "registry": str(args.library / "component-registry.yaml"),
                "gallery": str(args.library / "index.html"),
                "components": registry["component_count"],
                "templates": registry["template_count"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
