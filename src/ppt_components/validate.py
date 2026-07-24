"""Fail-closed release validation for the PPT component library."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import subprocess
from typing import Any, Callable, Mapping
import zipfile
from xml.etree import ElementTree as ET


REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

COMPONENT_DECK = "editable-components.pptx"
TEMPLATE_DECK = "page-templates.pptx"


@dataclass(frozen=True)
class ReleaseExpectations:
    """Authoritative release shape derived from a versioned release config."""

    release_version: str
    component_ids: frozenset[str]
    template_ids: frozenset[str]
    decks: Mapping[str, int]

    @property
    def total_slides(self) -> int:
        return sum(self.decks.values())


def _config_ids(records: object, key: str, label: str, source: str) -> list[str]:
    if not isinstance(records, list) or not records:
        raise ValueError(f"{source} must list at least one {label}")
    ids: list[str] = []
    for index, record in enumerate(records):
        value = record.get(key) if isinstance(record, Mapping) else None
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{source} {label}[{index}].{key} must be a non-empty string")
        ids.append(value)
    duplicates = sorted({value for value in ids if ids.count(value) > 1})
    if duplicates:
        raise ValueError(f"{source} contains duplicate {label} IDs: {', '.join(duplicates)}")
    return ids


def expectations_from_config(config: Mapping[str, Any], *, source: str = "release config") -> ReleaseExpectations:
    """Derive fail-closed release expectations from a release config mapping."""

    if not isinstance(config, Mapping):
        raise ValueError(f"{source} must contain one object")
    version = config.get("version")
    if not isinstance(version, str) or not version.strip():
        raise ValueError(f"{source} must declare a non-empty version")
    component_ids = _config_ids(config.get("components"), "component_id", "component", source)
    template_ids = _config_ids(config.get("templates"), "template_id", "template", source)
    overlap = sorted(set(component_ids) & set(template_ids))
    if overlap:
        raise ValueError(f"{source} reuses IDs across components and templates: {', '.join(overlap)}")
    return ReleaseExpectations(
        release_version=version,
        component_ids=frozenset(component_ids),
        template_ids=frozenset(template_ids),
        decks={
            COMPONENT_DECK: len(component_ids),
            TEMPLATE_DECK: len(template_ids),
        },
    )


def load_release_expectations(config_path: Path | str) -> ReleaseExpectations:
    """Load release expectations from a JSON-subset release config, failing closed."""

    path = Path(config_path)
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise ValueError(f"missing release config: {path}") from error
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f"invalid release config {path}: {error}") from error
    return expectations_from_config(config, source=f"release config {path}")
REQUIRED_RELEASE_FILES = (
    "library/editable-components.pptx",
    "library/page-templates.pptx",
    "library/component-registry.yaml",
    "library/editable-components.manifest.json",
    "library/page-templates.manifest.json",
    "skill/digital-business-ppt-components/SKILL.md",
    "skill/digital-business-ppt-components/references/component-registry.yaml",
    "skill/digital-business-ppt-components/scripts/validate_library.py",
)
FORBIDDEN_VISIBLE_TEXT = (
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
)
FORBIDDEN_PATH_PARTS = {
    "source-deck",
    "source-decks",
    "source-preview",
    "source-previews",
    "source-archive",
    "source-archives",
    "work",
    "archive",
    "archives",
    "normalized",
    "original",
}
ALLOWED_SKILL_PRESENTATIONS = {
    "assets/editable-components.pptx",
    "assets/page-templates.pptx",
}
PROVENANCE_FIELDS = (
    "source_deck_title",
    "source_filename",
    "source_slide_number",
    "source_slide_title",
    "import_batch",
    "source_file_hash",
)
VISUAL_CONDITIONS = {
    "clipping",
    "overlap",
    "font-fallback",
    "connectors",
    "chart-table-content",
    "source-brand-person-text",
    "legibility",
}
EXTERNAL_GATES = (
    "artifact_tool",
    "libreoffice",
    "overflow",
    "skill_quick_validate",
    "skill_packaged_validator",
    "python_tests",
    "node_tests",
    "git_diff_check",
    "release_tag",
)


@dataclass
class ReleaseValidationReport:
    release_version: str
    validated_at: str
    git_commit_under_validation: str
    status: str = "fail"
    errors: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    counts: dict[str, int] = field(default_factory=dict)
    gates: list[dict[str, Any]] = field(default_factory=list)
    decks: dict[str, dict[str, Any]] = field(default_factory=dict)
    visual_qa: list[dict[str, Any]] = field(default_factory=list)
    powerpoint_open_check: str = "not-run"
    powerpoint_open_check_reason: str = ""
    manual_actions_required: list[str] = field(default_factory=list)
    tag_created: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _normalise_part(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _is_forbidden_path(relative: PurePosixPath) -> bool:
    for raw in relative.parts:
        part = _normalise_part(raw)
        stem = _normalise_part(PurePosixPath(raw).stem)
        for candidate in (part, stem):
            if candidate in FORBIDDEN_PATH_PARTS:
                return True
            if candidate.startswith(("source-deck-", "source-preview-", "source-archive-", "original-")):
                return True
    return False


def _safe_path(value: object) -> str | None:
    if not isinstance(value, str) or not value or "\\" in value:
        return None
    path = PurePosixPath(value)
    if path.is_absolute() or ".." in path.parts or "." in path.parts:
        return None
    return path.as_posix()


def _text(root: ET.Element) -> str:
    return " ".join(part.strip() for part in root.itertext() if part.strip())


def _relationships(package: zipfile.ZipFile, rels_part: str) -> list[ET.Element]:
    if rels_part not in package.namelist():
        return []
    root = ET.fromstring(package.read(rels_part))
    return list(root.findall(f"{{{REL_NS}}}Relationship"))


def _resolve(source_part: str, target: str) -> str:
    if target.startswith("/"):
        return posixpath.normpath(target.lstrip("/"))
    return posixpath.normpath(posixpath.join(posixpath.dirname(source_part), target))


def _presentation_slides(package: zipfile.ZipFile) -> list[str]:
    presentation = ET.fromstring(package.read("ppt/presentation.xml"))
    relationships = {
        item.attrib["Id"]: item.attrib["Target"]
        for item in _relationships(package, "ppt/_rels/presentation.xml.rels")
        if item.attrib.get("TargetMode") != "External"
    }
    slides: list[str] = []
    for item in presentation.findall(f".//{{{P_NS}}}sldId"):
        rel_id = item.attrib.get(f"{{{R_NS}}}id")
        if not rel_id or rel_id not in relationships:
            raise ValueError(f"presentation slide relationship is missing: {rel_id}")
        target = _resolve("ppt/presentation.xml", relationships[rel_id])
        if target not in package.namelist():
            raise ValueError(f"presentation slide target is missing: {target}")
        slides.append(target)
    return slides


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
            if item.strip().split(" as ")[-1].strip() == export_name:
                return True
    return False


def _git_commit(root: Path) -> str:
    result = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout.strip() if result.returncode == 0 else "unknown"


def _audit_deck(
    path: Path,
    expected_slides: int,
    gate: str,
    fail: Callable[[str, str], None],
) -> tuple[dict[str, Any], list[str], list[str]]:
    audit: dict[str, Any] = {
        "path": path.as_posix(),
        "expected_slide_count": expected_slides,
        "slide_count": 0,
        "zip_crc": "not-run",
        "external_relationship_count": 0,
        "notes_verified": 0,
        "visible_forbidden_matches": [],
    }
    slide_texts: list[str] = []
    notes_texts: list[str] = []
    if not path.is_file():
        return audit, slide_texts, notes_texts
    try:
        with zipfile.ZipFile(path) as package:
            corrupt = package.testzip()
            audit["zip_crc"] = "pass" if corrupt is None else "fail"
            if corrupt:
                fail(gate, f"bad CRC in {path.name}: {corrupt}")
            slides = _presentation_slides(package)
            audit["slide_count"] = len(slides)
            if len(slides) != expected_slides:
                fail(gate, f"wrong slide count in {path.name}: {len(slides)} != {expected_slides}")

            external: list[str] = []
            for name in package.namelist():
                if not name.endswith(".rels"):
                    continue
                for relationship in _relationships(package, name):
                    if relationship.attrib.get("TargetMode") == "External":
                        external.append(f"{name}:{relationship.attrib.get('Target', '')}")
            audit["external_relationship_count"] = len(external)
            if external:
                fail(gate, f"external relationship in {path.name}: {external[0]}")

            visible_matches: list[str] = []
            for name in package.namelist():
                if not name.endswith(".xml") or not (
                    name.startswith("ppt/slides/") or name.startswith("ppt/charts/")
                ):
                    continue
                text = _text(ET.fromstring(package.read(name)))
                for pattern in FORBIDDEN_VISIBLE_TEXT:
                    if pattern in text:
                        visible_matches.append(f"{pattern}:{name}")
            audit["visible_forbidden_matches"] = visible_matches
            if visible_matches:
                fail(gate, f"forbidden brand/person text in {path.name}: {visible_matches[0]}")

            for slide_part in slides:
                slide_texts.append(_text(ET.fromstring(package.read(slide_part))))
                slide_name = PurePosixPath(slide_part).name
                rels_part = f"ppt/slides/_rels/{slide_name}.rels"
                notes_relationships = [
                    item
                    for item in _relationships(package, rels_part)
                    if item.attrib.get("Type", "").endswith("/notesSlide")
                    and item.attrib.get("TargetMode") != "External"
                ]
                if len(notes_relationships) != 1:
                    fail(gate, f"slide must have exactly one notes relationship: {slide_part}")
                    notes_texts.append("")
                    continue
                notes_target = _resolve(slide_part, notes_relationships[0].attrib["Target"])
                if notes_target not in package.namelist():
                    fail(gate, f"notes target is missing: {notes_target}")
                    notes_texts.append("")
                    continue
                notes_text = _text(ET.fromstring(package.read(notes_target)))
                notes_texts.append(notes_text)
                notes_name = PurePosixPath(notes_target).name
                notes_rels = f"ppt/notesSlides/_rels/{notes_name}.rels"
                slide_backlinks = [
                    item
                    for item in _relationships(package, notes_rels)
                    if item.attrib.get("Type", "").endswith("/slide")
                    and item.attrib.get("TargetMode") != "External"
                ]
                if len(slide_backlinks) != 1 or _resolve(notes_target, slide_backlinks[0].attrib["Target"]) != slide_part:
                    fail(gate, f"stale notes-to-slide relationship for {slide_part}")
                if not notes_text.strip():
                    fail(gate, f"empty speaker-note provenance for {slide_part}")
            audit["notes_verified"] = sum(bool(value.strip()) for value in notes_texts)
    except (OSError, zipfile.BadZipFile, ET.ParseError, KeyError, ValueError) as exc:
        fail(gate, f"invalid PPTX {path.name}: {exc}")
    return audit, slide_texts, notes_texts


def _validate_registry(
    registry: Mapping[str, Any],
    *,
    asset_base: Path,
    module_base: Path,
    decks: Mapping[str, tuple[list[str], list[str]]],
    expected: ReleaseExpectations | None,
    packaged: bool,
    gate: str,
    fail: Callable[[str, str], None],
) -> tuple[int, int]:
    components = registry.get("components")
    templates = registry.get("templates")
    if not isinstance(components, list):
        fail(gate, "registry components must be a list")
        components = []
    if not isinstance(templates, list):
        fail(gate, "registry templates must be a list")
        templates = []

    component_ids = [item.get("component_id") for item in components if isinstance(item, dict)]
    template_ids = [item.get("template_id") for item in templates if isinstance(item, dict)]
    if len(set(component_ids)) != len(component_ids) or any(not isinstance(value, str) for value in component_ids):
        fail(gate, "registry component IDs must be unique non-empty strings")
    if len(set(template_ids)) != len(template_ids) or any(not isinstance(value, str) for value in template_ids):
        fail(gate, "registry template IDs must be unique non-empty strings")
    if expected is not None:
        missing_components = sorted(expected.component_ids - set(component_ids))
        extra_components = sorted(set(component_ids) - expected.component_ids)
        if missing_components or extra_components:
            fail(
                gate,
                "registry component IDs do not match the release config: "
                f"missing {missing_components or 'none'}, unexpected {extra_components or 'none'}",
            )
        missing_templates = sorted(expected.template_ids - set(template_ids))
        extra_templates = sorted(set(template_ids) - expected.template_ids)
        if missing_templates or extra_templates:
            fail(
                gate,
                "registry template IDs do not match the release config: "
                f"missing {missing_templates or 'none'}, unexpected {extra_templates or 'none'}",
            )
    if registry.get("component_count") != len(component_ids):
        fail(gate, "registry declared component_count must equal its component records")
    if registry.get("template_count") != len(template_ids):
        fail(gate, "registry declared template_count must equal its template records")

    deck_assignments: dict[str, list[int]] = {COMPONENT_DECK: [], TEMPLATE_DECK: []}
    for record in [*components, *templates]:
        if isinstance(record, dict) and isinstance(record.get("deck_slide_number"), int):
            deck_path = record.get("deck_path")
            if deck_path in deck_assignments:
                deck_assignments[deck_path].append(record["deck_slide_number"])
    for deck_name, slide_numbers in deck_assignments.items():
        expected_count = expected.decks.get(deck_name, len(slide_numbers)) if expected else len(slide_numbers)
        if sorted(slide_numbers) != list(range(1, expected_count + 1)):
            fail(
                gate,
                f"registry records must cover each deck slide exactly once in {deck_name}: "
                f"expected slides 1..{expected_count}",
            )

    for index, record in enumerate([*components, *templates]):
        if not isinstance(record, dict):
            fail(gate, f"registry record {index} is not an object")
            continue
        record_id = record.get("component_id") or record.get("template_id") or f"record-{index}"
        provenance = record.get("provenance")
        top_complete = all(record.get(field) not in (None, "") for field in PROVENANCE_FIELDS)
        nested_complete = isinstance(provenance, dict) and all(
            provenance.get(field) not in (None, "") for field in PROVENANCE_FIELDS
        )
        hashes = [record.get("source_file_hash")]
        if isinstance(provenance, dict):
            hashes.append(provenance.get("source_file_hash"))
        if not top_complete or not nested_complete or any(
            not isinstance(value, str) or re.fullmatch(r"[0-9a-f]{64}", value) is None for value in hashes
        ):
            fail(gate, f"incomplete provenance for {record_id}; title/filename/slide/batch/hash are required")

        resolved_paths: dict[str, str] = {}
        for field_name in ("preview_path", "layout_path", "deck_path"):
            relative = _safe_path(record.get(field_name))
            if relative is None:
                fail(gate, f"unsafe registry path for {record_id}: {field_name}")
                continue
            resolved_paths[field_name] = relative
            if not (asset_base / relative).is_file():
                fail(gate, f"missing registry path for {record_id}: {relative}")

        deck_path = resolved_paths.get("deck_path")
        slide_number = record.get("deck_slide_number")
        if deck_path not in decks or not isinstance(slide_number, int):
            fail(gate, f"invalid deck reference for {record_id}")
        else:
            slide_texts, notes_texts = decks[deck_path]
            if not 1 <= slide_number <= len(notes_texts):
                fail(gate, f"invalid deck slide number for {record_id}: {slide_number}")
            elif isinstance(provenance, dict):
                note = notes_texts[slide_number - 1]
                if any(str(provenance.get(field, "")) not in note for field in PROVENANCE_FIELDS[:4]):
                    fail(gate, f"speaker-note provenance mismatch for {record_id}")
                if "component_id" in record:
                    visible = slide_texts[slide_number - 1]
                    if str(record_id) not in visible or str(record.get("name_zh", "")) not in visible:
                        fail(gate, f"visible component label mismatch for {record_id}")

        if "component_id" in record:
            module = _safe_path(record.get("target_module"))
            export = record.get("target_export")
            if module is None or not module.startswith("components/"):
                fail(gate, f"unsafe target_module for {record_id}")
                continue
            module_path = module_base / module
            if not module_path.is_file():
                fail(gate, f"missing target_module for {record_id}: {module}")
                continue
            if not isinstance(export, str) or not _declares_export(module_path.read_text(encoding="utf-8"), export):
                fail(gate, f"target_export is not declared for {record_id}: {export}")
            if record.get("target_module_export") != f"{module}#{export}":
                fail(gate, f"target_module_export mismatch for {record_id}")
        elif packaged and any(
            field_name in record for field_name in ("target_module", "target_export", "target_module_export")
        ):
            fail(gate, f"template has stale runtime target fields: {record_id}")
    return len(components), len(templates)


def _validate_evidence(
    root: Path,
    evidence: Mapping[str, Any],
    decks: Mapping[str, int],
    fail: Callable[[str, str], None],
) -> list[dict[str, Any]]:
    total_slides = sum(decks.values())
    for gate in EXTERNAL_GATES:
        item = evidence.get(gate)
        if not isinstance(item, Mapping):
            fail(gate, f"missing validation evidence: {gate}")
            continue
        if item.get("status") != "pass":
            fail(gate, f"non-PowerPoint gate failed: {gate}")
        if not isinstance(item.get("command"), str) or not item.get("command"):
            fail(gate, f"missing command evidence: {gate}")

    artifact = evidence.get("artifact_tool", {})
    if isinstance(artifact, Mapping):
        if artifact.get("imports") != dict(decks) or artifact.get("export_import_cycle") != "pass":
            fail("artifact_tool", "artifact import/export evidence is inconsistent")
    libreoffice = evidence.get("libreoffice", {})
    if isinstance(libreoffice, Mapping) and libreoffice.get("rendered_slides") != total_slides:
        fail("libreoffice", f"LibreOffice rendered slide count must be {total_slides}")
    overflow = evidence.get("overflow", {})
    if isinstance(overflow, Mapping):
        overflow_decks = overflow.get("decks")
        if (
            not isinstance(overflow_decks, Mapping)
            or set(overflow_decks) != set(decks)
            or any(value != "pass" for value in overflow_decks.values())
        ):
            fail("overflow", "overflow evidence must pass for both released decks")
    release_tag = evidence.get("release_tag", {})
    if isinstance(release_tag, Mapping) and release_tag.get("exists") is not False:
        fail("release_tag", "release tag must not exist before manual PowerPoint approval")

    visual_qa = evidence.get("visual_qa")
    if not isinstance(visual_qa, list):
        fail("visual_qa", "missing validation evidence: visual_qa")
        return []
    expected = {(deck, slide) for deck, count in decks.items() for slide in range(1, count + 1)}
    actual: set[tuple[str, int]] = set()
    for record in visual_qa:
        if not isinstance(record, Mapping):
            fail("visual_qa", "visual QA record is not an object")
            continue
        deck = record.get("deck")
        slide = record.get("slide_number")
        if isinstance(deck, str) and isinstance(slide, int):
            actual.add((deck, slide))
        if record.get("status") != "pass":
            fail("visual_qa", f"visual QA failed: {deck} slide {slide}")
        if not VISUAL_CONDITIONS.issubset(set(record.get("checked_conditions", []))):
            fail("visual_qa", f"visual QA conditions incomplete: {deck} slide {slide}")
        rendered = _safe_path(record.get("rendered_path"))
        if rendered is None:
            fail("visual_qa", f"unsafe rendered_path: {deck} slide {slide}")
        elif not (root / rendered).is_file():
            fail("visual_qa", f"rendered slide evidence missing: {rendered}")
    if len(visual_qa) != total_slides or actual != expected:
        fail("visual_qa", f"release requires exactly {total_slides} visual QA records, one per slide")
    return [dict(record) for record in visual_qa if isinstance(record, Mapping)]


def validate_release(
    root: Path | str,
    *,
    evidence: Mapping[str, Any] | None = None,
    powerpoint_available: bool | None = None,
    git_commit: str | None = None,
    expectations: ReleaseExpectations | None = None,
    release_version: str | None = None,
    validated_at: str | None = None,
) -> ReleaseValidationReport:
    """Validate actual release assets plus independently captured gate evidence."""

    root = Path(root).resolve()
    gate_errors: dict[str, list[str]] = {}

    def fail(gate: str, message: str) -> None:
        gate_errors.setdefault(gate, []).append(message)

    registry_path = root / "library" / "component-registry.yaml"
    registry: Mapping[str, Any] | None = None
    if registry_path.is_file():
        try:
            loaded = json.loads(registry_path.read_text(encoding="utf-8"))
            if isinstance(loaded, Mapping):
                registry = loaded
            else:
                fail("library_registry", "component registry must contain one object")
        except (OSError, json.JSONDecodeError) as exc:
            fail("library_registry", f"invalid component registry: {exc}")

    registry_decks: dict[str, int] | None = None
    if registry is not None and isinstance(registry.get("components"), list) and isinstance(registry.get("templates"), list):
        registry_decks = {
            COMPONENT_DECK: len(registry["components"]),
            TEMPLATE_DECK: len(registry["templates"]),
        }
    decks = dict(expectations.decks) if expectations is not None else registry_decks
    if decks is None:
        decks = {}
        fail(
            "library_registry",
            "cannot derive release expectations: provide a release config or a valid component registry",
        )

    resolved_version = (
        release_version
        or (expectations.release_version if expectations is not None else None)
        or (str(registry.get("version")) if isinstance(registry, Mapping) and registry.get("version") else None)
        or "unknown"
    )
    report = ReleaseValidationReport(
        release_version=resolved_version,
        validated_at=validated_at or datetime.now(timezone.utc).isoformat(),
        git_commit_under_validation=git_commit or _git_commit(root),
    )
    for relative in REQUIRED_RELEASE_FILES:
        if not (root / relative).is_file():
            report.missing.append(relative)
            fail("required_assets", f"missing required release asset: {relative}")

    library_decks: dict[str, tuple[list[str], list[str]]] = {}
    for deck_name, expected_count in decks.items():
        audit, slide_texts, notes_texts = _audit_deck(
            root / "library" / deck_name,
            expected_count,
            f"library_{deck_name}",
            fail,
        )
        report.decks[deck_name] = audit
        library_decks[deck_name] = (slide_texts, notes_texts)

    component_count = template_count = 0
    if registry is not None:
        component_count, template_count = _validate_registry(
            registry,
            asset_base=root / "library",
            module_base=root,
            decks=library_decks,
            expected=expectations,
            packaged=False,
            gate="library_registry",
            fail=fail,
        )

    skill_root = root / "skill" / "digital-business-ppt-components"
    if skill_root.is_dir():
        for path in skill_root.rglob("*"):
            relative = PurePosixPath(path.relative_to(skill_root).as_posix())
            if _is_forbidden_path(relative):
                fail("skill_package", f"source material leaked into skill: {relative.as_posix()}")
            if path.is_symlink():
                fail("skill_package", f"non-portable symlink in skill: {relative.as_posix()}")
            if path.is_file() and path.suffix.lower() in {".ppt", ".pptx", ".odp"}:
                if relative.as_posix() not in ALLOWED_SKILL_PRESENTATIONS:
                    fail("skill_package", f"source material leaked into skill: {relative.as_posix()}")

        packaged_decks: dict[str, tuple[list[str], list[str]]] = {}
        for deck_name, expected_count in decks.items():
            audit, slide_texts, notes_texts = _audit_deck(
                skill_root / "assets" / deck_name,
                expected_count,
                f"skill_{deck_name}",
                fail,
            )
            packaged_decks[deck_name] = (slide_texts, notes_texts)
            library_path = root / "library" / deck_name
            packaged_path = skill_root / "assets" / deck_name
            if library_path.is_file() and packaged_path.is_file() and library_path.read_bytes() != packaged_path.read_bytes():
                fail("skill_package", f"packaged deck differs from released library deck: {deck_name}")
        packaged_registry_path = skill_root / "references" / "component-registry.yaml"
        if packaged_registry_path.is_file():
            try:
                packaged_registry = json.loads(packaged_registry_path.read_text(encoding="utf-8"))
                _validate_registry(
                    packaged_registry,
                    asset_base=skill_root / "assets",
                    module_base=skill_root / "assets",
                    decks=packaged_decks,
                    expected=expectations,
                    packaged=True,
                    gate="skill_registry",
                    fail=fail,
                )
            except (OSError, json.JSONDecodeError) as exc:
                fail("skill_registry", f"invalid packaged component registry: {exc}")

    report.visual_qa = _validate_evidence(root, evidence or {}, decks, fail)
    report.counts = {
        "components": component_count,
        "templates": template_count,
        "component_slides": int(report.decks.get(COMPONENT_DECK, {}).get("slide_count", 0)),
        "template_slides": int(report.decks.get(TEMPLATE_DECK, {}).get("slide_count", 0)),
        "visual_qa_slides": len(report.visual_qa),
    }
    report.errors = list(dict.fromkeys(error for errors in gate_errors.values() for error in errors))

    gate_names = [
        "required_assets",
        *[f"library_{deck_name}" for deck_name in decks],
        "library_registry",
        "skill_package",
        *[f"skill_{deck_name}" for deck_name in decks],
        "skill_registry",
        *EXTERNAL_GATES,
        "visual_qa",
    ]
    for gate_name in dict.fromkeys(gate_names):
        evidence_item = (evidence or {}).get(gate_name, {})
        command = evidence_item.get("command", "independent ZIP/registry/path audit") if isinstance(evidence_item, Mapping) else ""
        report.gates.append(
            {
                "name": gate_name,
                "status": "fail" if gate_errors.get(gate_name) else "pass",
                "command": command,
                "evidence": dict(evidence_item) if isinstance(evidence_item, Mapping) else evidence_item,
                "errors": gate_errors.get(gate_name, []),
            }
        )

    if powerpoint_available is None:
        powerpoint_available = Path("/Applications/Microsoft PowerPoint.app").exists()
    report.powerpoint_open_check = "not-run"
    if powerpoint_available:
        powerpoint = (evidence or {}).get("powerpoint_open_check")
        if not isinstance(powerpoint, Mapping) or powerpoint.get("status") != "pass":
            fail("powerpoint_open_check", "PowerPoint is available but open/no-repair evidence is missing")
            report.errors.append("PowerPoint is available but open/no-repair evidence is missing")
        else:
            report.powerpoint_open_check = "pass"
    else:
        report.powerpoint_open_check_reason = "Microsoft PowerPoint and WPS Office are unavailable in this environment"
        report.manual_actions_required = [
            f"Open library/{COMPONENT_DECK} in Microsoft PowerPoint; confirm no repair prompt, "
            f"all {decks.get(COMPONENT_DECK, 0)} slides render correctly, and representative "
            "text/shapes/charts remain editable.",
            f"Open library/{TEMPLATE_DECK} in Microsoft PowerPoint; confirm no repair prompt, "
            f"all {decks.get(TEMPLATE_DECK, 0)} slides render correctly, and representative "
            "template elements remain editable.",
        ]

    if report.errors:
        report.status = "fail"
    elif report.powerpoint_open_check == "pass":
        report.status = "pass"
    else:
        report.status = "pass-with-manual-powerpoint-check"
    report.tag_created = False
    return report
