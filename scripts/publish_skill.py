#!/usr/bin/env python3
"""Publish the validated library into a self-contained workspace skill."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


SKILL_NAME = "digital-business-ppt-components"
FORBIDDEN_PARTS = {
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
ALLOWED_LIBRARY_PRESENTATIONS = {"editable-components.pptx", "page-templates.pptx"}
RELEASED_LIBRARY_PRESENTATION = re.compile(
    r"^releases/\d+\.\d+\.\d+/(?:editable-components|page-templates)\.pptx$"
)
AUTHORING_FILES = (
    "SKILL.md",
    "agents/openai.yaml",
    "scripts/validate_library.py",
)
LIBRARY_FILES = (
    "editable-components.pptx",
    "page-templates.pptx",
    "editable-components.manifest.json",
    "page-templates.manifest.json",
    "index.html",
)
STYLE_TOKENS = {
    "slide": {"width": 1280, "height": 720},
    "colors": {
        "primary": "006EFF",
        "secondary": "197ED9",
        "darkBlue": "0048BF",
        "accent": "ED7D31",
        "cyan": "00CCE2",
        "text": "2E2E38",
        "mutedText": "697386",
        "white": "FFFFFF",
        "background": "F5F8FC",
        "lightBlue": "EAF3FF",
        "border": "D8E2F0",
    },
    "typeface": "微软雅黑",
    "fontSizes": {
        "deckTitle": 50,
        "title": 35,
        "subtitle": 24,
        "body": 16,
        "caption": 14,
        "metric": 40,
        "minimum": 16,
    },
    "margins": {"left": 72, "right": 72, "top": 56, "bottom": 56, "gutter": 24},
    "radii": {"small": 6, "medium": 12, "large": 20, "pill": 999},
    "lineWidths": {"hairline": 1, "regular": 2, "strong": 4},
}
COMPATIBILITY = """# Compatibility and safe reuse

## Known exporter limitation

artifact-tool 2.8.22 does not preserve native PowerPoint cNvPr descr Alt Text.
Never represent this as a native PowerPoint Alt Text capability. The neutral person
slot instead exposes equivalent semantics through its embedded SVG
`<title>/<desc>`, named picture object, visible native label, and registry
`alt_text`.

## Native editability

- Prefer `assets/editable-components.pptx` for individual components.
- Use `assets/page-templates.pptx` only for whole-page reuse.
- Use `assets/components/` when node, stage, category, series, or row counts
  change. Preserve native text, shapes, charts, and tables.
- Report a compatibility blocker instead of flattening a slide or component.

## Brand and person safety

Remove source logos, bank/product names, personal names, portraits, personal
performance data, and person stories from customer-visible slides. Replace
business values with example data. For a strict no-person request, omit or
redesign neutral person/image slots as organization-level KPI content. Preserve
the source PPT title, filename, slide number, and slide title only in notes or
metadata.
"""


def _copy_file(source: Path, destination: Path) -> None:
    if not source.is_file():
        raise ValueError(f"missing publish source: {source}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)


def _copy_tree(source: Path, destination: Path) -> None:
    if not source.is_dir():
        raise ValueError(f"missing publish source directory: {source}")
    shutil.copytree(
        source,
        destination,
        copy_function=shutil.copy2,
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store"),
    )


def _normalized_parts(relative: Path) -> set[str]:
    return {part.lower().replace("_", "-").replace(" ", "-") for part in relative.parts}


def _reject_source_leaks(library: Path, components: Path) -> None:
    for root, allowed_presentations in (
        (library, ALLOWED_LIBRARY_PRESENTATIONS),
        (components, set()),
    ):
        for path in root.rglob("*"):
            relative = path.relative_to(root)
            if _normalized_parts(relative) & FORBIDDEN_PARTS:
                raise ValueError(f"forbidden source material in {root.name}: {path}")
            if (
                path.is_file()
                and path.suffix.lower() in PRESENTATION_SUFFIXES
                and relative.as_posix() not in allowed_presentations
                and not (
                    root == library
                    and RELEASED_LIBRARY_PRESENTATION.fullmatch(relative.as_posix())
                )
            ):
                raise ValueError(f"forbidden source material in {root.name}: {path}")


def _is_global_skill_path(destination: Path) -> bool:
    global_roots = {
        (Path.home() / ".codex" / "skills").resolve(),
        (Path.home() / ".agents" / "skills").resolve(),
    }
    codex_home = os.environ.get("CODEX_HOME")
    if codex_home:
        global_roots.add((Path(codex_home).expanduser() / "skills").resolve())
    resolved = destination.resolve()
    for global_root in global_roots:
        try:
            resolved.relative_to(global_root)
            return True
        except ValueError:
            continue
    return False


def _write_text(path: Path, value: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value, encoding="utf-8", newline="\n")


def _write_packaged_registry(source: Path, destination: Path) -> None:
    registry = json.loads(source.read_text(encoding="utf-8"))
    for record in registry.get("templates", []):
        for field in ("target_module", "target_export", "target_module_export"):
            record.pop(field, None)
    _write_text(destination, json.dumps(registry, ensure_ascii=False, indent=2) + "\n")


def _build_stage(project_root: Path, stage: Path) -> None:
    canonical = project_root / "skill" / SKILL_NAME
    library = project_root / "library"
    components = project_root / "components"
    _reject_source_leaks(library, components)
    for relative in AUTHORING_FILES:
        _copy_file(canonical / relative, stage / relative)
    _write_packaged_registry(
        library / "component-registry.yaml",
        stage / "references" / "component-registry.yaml",
    )
    _write_text(stage / "references" / "style-tokens.json", json.dumps(STYLE_TOKENS, ensure_ascii=False, indent=2) + "\n")
    _write_text(stage / "references" / "compatibility.md", COMPATIBILITY)
    for relative in LIBRARY_FILES:
        _copy_file(library / relative, stage / "assets" / relative)
    _copy_tree(library / "previews", stage / "assets" / "previews")
    _copy_tree(library / "layouts", stage / "assets" / "layouts")
    _copy_tree(components, stage / "assets" / "components")


def _validate_stage(stage: Path) -> dict:
    result = subprocess.run(
        [sys.executable, str(stage / "scripts" / "validate_library.py"), "--skill-root", str(stage)],
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise ValueError(f"published skill failed validation:\n{result.stderr.strip()}")
    return json.loads(result.stdout)


def publish_skill(project_root: Path, destination: Path | None = None) -> dict:
    project_root = project_root.resolve()
    destination = (destination or project_root / "skill" / SKILL_NAME).resolve()
    if _is_global_skill_path(destination):
        raise ValueError("global skill installation is forbidden; publish to the workspace package")
    destination.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix=f".{SKILL_NAME}-", dir=destination.parent))
    backup = destination.parent / f".{destination.name}.backup"
    if backup.exists():
        shutil.rmtree(backup)
    try:
        _build_stage(project_root, stage)
        report = _validate_stage(stage)
        if destination.exists():
            os.replace(destination, backup)
        os.replace(stage, destination)
        if backup.exists():
            shutil.rmtree(backup)
    except Exception:
        if stage.exists():
            shutil.rmtree(stage)
        if backup.exists() and not destination.exists():
            os.replace(backup, destination)
        raise
    return {**report, "destination": str(destination)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project-root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--destination", type=Path)
    args = parser.parse_args(argv)
    try:
        report = publish_skill(args.project_root, args.destination)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(json.dumps(report, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
