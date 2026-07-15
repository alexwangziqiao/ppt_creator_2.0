#!/usr/bin/env python3
"""Build the portable component registry and static preview gallery."""

from __future__ import annotations

import argparse
from copy import deepcopy
from html import escape
import json
import os
from pathlib import Path
import sys
import tempfile
from typing import Any, Mapping

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ppt_components.registry import difference_hash, structural_fingerprint


PROJECT_ROOT = Path(__file__).resolve().parents[1]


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
    if not isinstance(components, list) or len(components) != 28:
        raise ValueError("release config must contain exactly 28 components")
    if not isinstance(templates, list) or len(templates) != 10:
        raise ValueError("release config must contain exactly 10 templates")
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


def _require_deck_manifests(library: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    component_manifest = _load_json(
        library / "editable-components.manifest.json", "editable-components.manifest.json"
    )
    template_manifest = _load_json(library / "page-templates.manifest.json", "page-templates.manifest.json")
    for filename in ("editable-components.pptx", "page-templates.pptx"):
        path = library / filename
        if not path.is_file():
            raise ValueError(f"missing deck: {path}")
    if component_manifest.get("slideCount") != 28:
        raise ValueError("editable component manifest must report exactly 28 slides")
    if component_manifest.get("artifactReimportSlideCount") != 28:
        raise ValueError("editable component manifest must report a 28-slide artifact-tool reimport")
    if component_manifest.get("provenanceNotesVerified") != 28:
        raise ValueError("editable component manifest must verify all 28 provenance notes")
    if component_manifest.get("externalRelationshipCount") != 0:
        raise ValueError("editable component deck must not contain external relationships")
    if template_manifest.get("slideCount") != 10:
        raise ValueError("page template manifest must report exactly 10 slides")
    if template_manifest.get("artifactReimportSlideCount") != 10:
        raise ValueError("page template manifest must report a 10-slide artifact-tool reimport")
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
    try:
        return _relative_library_path(library, value, f"layout for {template_id}")
    except ValueError as original_error:
        candidates = [
            PROJECT_ROOT / "work" / "page-templates" / value,
            PROJECT_ROOT / "work" / "page-templates" / "layout" / f"slide-{output_slide:02}.layout.json",
        ]
        for candidate in candidates:
            if candidate.is_file():
                return f"work/page-templates/layout/slide-{output_slide:02}.layout.json", candidate
        raise original_error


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
  <header><h1>数智化 PPT 组件库</h1><p>v{escape(version)} · 28 个可编辑组件 · 10 个整页模板</p></header>
  <main><section class="grid">{cards}</section></main>
</body>
</html>
"""


def build_catalog(config: Path, library: Path, version: str) -> dict[str, Any]:
    config = config.resolve()
    library = library.resolve()
    release = _load_json(config, "release config")
    _validate_release(release, version)
    component_manifest, template_manifest = _require_deck_manifests(library)
    component_slides = _index_manifest_slides(component_manifest, "componentId", 28)
    template_slides = _index_manifest_slides(template_manifest, "templateId", 10)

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
