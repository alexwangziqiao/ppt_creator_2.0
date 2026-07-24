#!/usr/bin/env python3
"""Validate the self-contained digital-business PPT skill package."""

from __future__ import annotations

import argparse
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import sys
import zipfile
from xml.etree import ElementTree as ET


REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
EXPECTED_SHORT_DESCRIPTION = "检索并复用可编辑的数智化业务 PPT 组件与版式库"
ALT_LIMITATION = "artifact-tool 2.8.22 does not preserve native PowerPoint cNvPr descr Alt Text"
FORBIDDEN_PATH_PARTS = {
    "source-deck",
    "source-decks",
    "source-preview",
    "source-previews",
    "work",
    "archive",
    "archives",
    "normalized",
    "original",
}
PRESENTATION_SUFFIXES = {".ppt", ".pptx", ".odp"}
ALLOWED_PRESENTATIONS = {
    "assets/editable-components.pptx",
    "assets/page-templates.pptx",
}
FORBIDDEN_VISIBLE_TEXT = {
    "南京银行",
    "总行零售金融部",
    "南京",
    "徐小锋",
    "鑫星榜",
    "魔数师",
    "代发锦囊",
    "叶淑臣",
    "韩轩",
    "勇瑜峥",
    "江丽妮",
}
REQUIRED_FILES = {
    "SKILL.md",
    "agents/openai.yaml",
    "references/component-registry.yaml",
    "references/style-tokens.json",
    "references/compatibility.md",
    "assets/editable-components.pptx",
    "assets/page-templates.pptx",
    "assets/index.html",
    "assets/editable-components.manifest.json",
    "assets/page-templates.manifest.json",
    "assets/components/shared/tokens.mjs",
    "assets/components/architecture/dual-flywheel.mjs",
    "assets/components/evolution/four-stage.mjs",
    "assets/components/data/ranking-comparison.mjs",
    "scripts/validate_library.py",
}


def _text(root: ET.Element) -> str:
    return " ".join(part.strip() for part in root.itertext() if part.strip())


def _resolve(source_part: str, target: str) -> str:
    if target.startswith("/"):
        return posixpath.normpath(target.lstrip("/"))
    return posixpath.normpath(posixpath.join(posixpath.dirname(source_part), target))


def _relationships(package: zipfile.ZipFile, rels_part: str) -> list[ET.Element]:
    if rels_part not in package.namelist():
        return []
    root = ET.fromstring(package.read(rels_part))
    return list(root.findall(f"{{{REL_NS}}}Relationship"))


def _presentation_slides(package: zipfile.ZipFile) -> list[str]:
    presentation = ET.fromstring(package.read("ppt/presentation.xml"))
    relationships = {
        item.attrib["Id"]: item.attrib["Target"]
        for item in _relationships(package, "ppt/_rels/presentation.xml.rels")
        if item.attrib.get("TargetMode") != "External"
    }
    slides = []
    for item in presentation.findall(f".//{{{P_NS}}}sldId"):
        rel_id = item.attrib.get(f"{{{R_NS}}}id")
        if not rel_id or rel_id not in relationships:
            raise ValueError(f"presentation slide relationship is missing: {rel_id}")
        target = _resolve("ppt/presentation.xml", relationships[rel_id])
        if target not in package.namelist():
            raise ValueError(f"presentation slide target is missing: {target}")
        slides.append(target)
    return slides


def _notes_for_slide(package: zipfile.ZipFile, slide_part: str) -> str:
    slide_name = PurePosixPath(slide_part).name
    rels_part = f"ppt/slides/_rels/{slide_name}.rels"
    notes = [
        item
        for item in _relationships(package, rels_part)
        if item.attrib.get("Type", "").endswith("/notesSlide")
        and item.attrib.get("TargetMode") != "External"
    ]
    if len(notes) != 1:
        raise ValueError(f"slide must have exactly one notes relationship: {slide_part}")
    target = _resolve(slide_part, notes[0].attrib["Target"])
    if target not in package.namelist():
        raise ValueError(f"notes target is missing: {target}")
    return _text(ET.fromstring(package.read(target)))


def _audit_deck(path: Path, expected_slides: int | None, errors: list[str]) -> tuple[int, int, list[str], list[str]]:
    try:
        with zipfile.ZipFile(path) as package:
            corrupt = package.testzip()
            if corrupt:
                errors.append(f"bad CRC in {path.name}: {corrupt}")
            slides = _presentation_slides(package)
            if expected_slides is not None and len(slides) != expected_slides:
                errors.append(f"wrong slide count in {path.name}: {len(slides)} != {expected_slides}")
            external = []
            for name in package.namelist():
                if not name.endswith(".rels"):
                    continue
                for item in _relationships(package, name):
                    if item.attrib.get("TargetMode") == "External":
                        external.append(f"{name}:{item.attrib.get('Target', '')}")
            if external:
                errors.append(f"external relationship in {path.name}: {external[0]}")
            visible = []
            for name in package.namelist():
                if not (name.startswith("ppt/slides/") or name.startswith("ppt/charts/")):
                    continue
                if not name.endswith(".xml"):
                    continue
                text = _text(ET.fromstring(package.read(name)))
                for pattern in FORBIDDEN_VISIBLE_TEXT:
                    if pattern in text:
                        visible.append(f"{pattern}:{name}")
            if visible:
                errors.append(f"forbidden brand/person text in {path.name}: {visible[0]}")
            notes = []
            for slide in slides:
                try:
                    notes.append(_notes_for_slide(package, slide))
                except ValueError as exc:
                    errors.append(str(exc))
                    notes.append("")
            return len(slides), len(external), slides, notes
    except (OSError, zipfile.BadZipFile, ET.ParseError, KeyError, ValueError) as exc:
        errors.append(f"invalid PPTX {path.name}: {exc}")
        return 0, 0, [], []


def _safe_registry_path(value: object) -> str | None:
    if not isinstance(value, str) or not value:
        return None
    pure = PurePosixPath(value)
    if pure.is_absolute() or ".." in pure.parts or "\\" in value:
        return None
    return pure.as_posix()


def _declares_export(module_text: str, export_name: str) -> bool:
    if not re.fullmatch(r"[A-Za-z_$][A-Za-z0-9_$]*", export_name):
        return False
    declaration = re.compile(
        rf"\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+{re.escape(export_name)}\b"
    )
    if declaration.search(module_text):
        return True
    for match in re.finditer(r"\bexport\s*\{([^}]*)\}", module_text, re.DOTALL):
        for item in match.group(1).split(","):
            exported = item.strip().split(" as ")[-1].strip()
            if exported == export_name:
                return True
    return False


def _validate_registry(skill_root: Path, registry: dict, decks: dict[str, tuple[list[str], list[str]]], errors: list[str]) -> None:
    components = registry.get("components")
    templates = registry.get("templates")
    if not isinstance(components, list) or not components:
        errors.append("registry must contain a non-empty component list")
        components = components if isinstance(components, list) else []
    if not isinstance(templates, list) or not templates:
        errors.append("registry must contain a non-empty template list")
        templates = templates if isinstance(templates, list) else []
    if registry.get("component_count") != len(components):
        errors.append("declared component_count does not match registry component records")
    if registry.get("template_count") != len(templates):
        errors.append("declared template_count does not match registry template records")
    records = [*components, *templates]
    seen: set[str] = set()
    for index, record in enumerate(records):
        if not isinstance(record, dict):
            errors.append(f"registry record {index} is not an object")
            continue
        record_id = record.get("component_id") or record.get("template_id")
        if not isinstance(record_id, str) or not record_id:
            errors.append(f"registry record {index} is missing an ID")
        elif record_id in seen:
            errors.append(f"duplicate registry ID: {record_id}")
        else:
            seen.add(record_id)
        for field in ("preview_path", "layout_path", "deck_path"):
            relative = _safe_registry_path(record.get(field))
            if relative is None:
                errors.append(f"unsafe registry path for {record_id}: {field}")
                continue
            if not (skill_root / "assets" / relative).is_file():
                errors.append(f"missing registry path for {record_id}: {relative}")
        provenance = record.get("provenance")
        required = ("source_deck_title", "source_filename", "source_slide_number", "source_slide_title")
        if not isinstance(provenance, dict) or any(provenance.get(field) in (None, "") for field in required):
            errors.append(f"incomplete provenance for {record_id}")
            continue
        deck_path = record.get("deck_path")
        slide_number = record.get("deck_slide_number")
        if deck_path not in decks or not isinstance(slide_number, int):
            errors.append(f"invalid deck reference for {record_id}")
            continue
        slides, notes = decks[deck_path]
        if not 1 <= slide_number <= len(slides):
            errors.append(f"invalid deck slide number for {record_id}: {slide_number}")
            continue
        note = notes[slide_number - 1]
        expected = (
            str(provenance["source_deck_title"]),
            str(provenance["source_filename"]),
            str(provenance["source_slide_number"]),
            str(provenance["source_slide_title"]),
        )
        if any(value not in note for value in expected):
            errors.append(f"speaker-note provenance mismatch for {record_id}")
        if "component_id" in record:
            target_module = _safe_registry_path(record.get("target_module"))
            target_export = record.get("target_export")
            if target_module is None or not target_module.startswith("components/"):
                errors.append(f"unsafe component target_module for {record_id}")
                continue
            module_path = skill_root / "assets" / target_module
            if not module_path.is_file():
                errors.append(f"missing component target_module for {record_id}: {target_module}")
                continue
            if not isinstance(target_export, str) or not target_export:
                errors.append(f"missing component target_export for {record_id}")
                continue
            module_text = module_path.read_text(encoding="utf-8")
            if not _declares_export(module_text, target_export):
                errors.append(f"target_export is not declared for {record_id}: {target_export}")
            combined = record.get("target_module_export")
            if combined != f"{target_module}#{target_export}":
                errors.append(f"target_module_export mismatch for {record_id}")
        elif any(field in record for field in ("target_module", "target_export", "target_module_export")):
            errors.append(f"template has stale runtime target fields: {record_id}")


def validate(skill_root: Path) -> dict[str, int | str]:
    skill_root = skill_root.resolve()
    errors: list[str] = []
    for relative in sorted(REQUIRED_FILES):
        if not (skill_root / relative).is_file():
            errors.append(f"missing required file: {relative}")
    for path in skill_root.rglob("*"):
        relative = path.relative_to(skill_root)
        lowered = {part.lower().replace("_", "-").replace(" ", "-") for part in relative.parts}
        if lowered & FORBIDDEN_PATH_PARTS:
            errors.append(f"forbidden source material: {relative.as_posix()}")
        if (
            path.is_file()
            and path.suffix.lower() in PRESENTATION_SUFFIXES
            and relative.as_posix() not in ALLOWED_PRESENTATIONS
        ):
            errors.append(f"unapproved presentation asset: {relative.as_posix()}")
        name = path.name
        if any(pattern in name for pattern in FORBIDDEN_VISIBLE_TEXT):
            errors.append(f"forbidden brand/person text in path: {relative.as_posix()}")
        if path.is_symlink():
            errors.append(f"symlink is not portable: {relative.as_posix()}")
    skill_file = skill_root / "SKILL.md"
    if skill_file.is_file():
        skill_text = skill_file.read_text(encoding="utf-8")
        if "TODO" in skill_text or len(skill_text.splitlines()) >= 500:
            errors.append("SKILL.md contains TODO text or exceeds 499 lines")
    openai_file = skill_root / "agents" / "openai.yaml"
    if openai_file.is_file():
        openai_text = openai_file.read_text(encoding="utf-8")
        if f'short_description: "{EXPECTED_SHORT_DESCRIPTION}"' not in openai_text:
            errors.append("agents/openai.yaml short_description is not the approved value")
        if "$digital-business-ppt-components" not in openai_text:
            errors.append("agents/openai.yaml default_prompt does not mention the skill")
    compatibility_file = skill_root / "references" / "compatibility.md"
    if compatibility_file.is_file():
        compatibility = compatibility_file.read_text(encoding="utf-8")
        if ALT_LIMITATION not in compatibility:
            errors.append("compatibility statement is missing the artifact-tool 2.8.22 limitation")
        if "native PowerPoint Alt Text is preserved" in compatibility:
            errors.append("compatibility statement falsely claims native PowerPoint Alt Text")
    tokens_file = skill_root / "references" / "style-tokens.json"
    if tokens_file.is_file():
        try:
            tokens = json.loads(tokens_file.read_text(encoding="utf-8"))
            if tokens.get("slide") != {"width": 1280, "height": 720} or tokens.get("typeface") != "微软雅黑":
                errors.append("style tokens do not match the approved slide size/typeface")
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"invalid style-tokens.json: {exc}")
    component_path = skill_root / "assets" / "editable-components.pptx"
    template_path = skill_root / "assets" / "page-templates.pptx"
    registry_file = skill_root / "references" / "component-registry.yaml"
    registry: dict | None = None
    if registry_file.is_file():
        try:
            loaded = json.loads(registry_file.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                registry = loaded
            else:
                errors.append("invalid component registry: expected one object")
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"invalid component registry: {exc}")
    expected_components = (
        len(registry["components"])
        if isinstance(registry, dict) and isinstance(registry.get("components"), list) and registry["components"]
        else None
    )
    expected_templates = (
        len(registry["templates"])
        if isinstance(registry, dict) and isinstance(registry.get("templates"), list) and registry["templates"]
        else None
    )
    component_count, component_external, component_slides, component_notes = _audit_deck(
        component_path, expected_components, errors
    )
    template_count, template_external, template_slides, template_notes = _audit_deck(
        template_path, expected_templates, errors
    )
    components = templates = 0
    if registry is not None:
        components = len(registry.get("components", []))
        templates = len(registry.get("templates", []))
        if components != component_count:
            errors.append(
                "registry component records must match editable-components.pptx slide count: "
                f"{components} != {component_count}"
            )
        if templates != template_count:
            errors.append(
                "registry template records must match page-templates.pptx slide count: "
                f"{templates} != {template_count}"
            )
        _validate_registry(
            skill_root,
            registry,
            {
                "editable-components.pptx": (component_slides, component_notes),
                "page-templates.pptx": (template_slides, template_notes),
            },
            errors,
        )
    if errors:
        raise ValueError("\n".join(dict.fromkeys(errors)))
    return {
        "status": "ok",
        "components": components,
        "templates": templates,
        "component_slides": component_count,
        "template_slides": template_count,
        "external_relationships": component_external + template_external,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skill-root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args(argv)
    try:
        report = validate(args.skill_root)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(json.dumps(report, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
