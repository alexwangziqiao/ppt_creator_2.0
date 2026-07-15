from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import xml.etree.ElementTree as ET
from zipfile import ZipFile

from ppt_components.models import SourceDeck


_APP_PROPERTIES_NS = (
    "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
)
_PRESENTATION_NS = (
    "http://schemas.openxmlformats.org/presentationml/2006/main"
)
_DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _derive_deck_id(source: Path) -> str:
    deck_id = re.sub(r"[\W_]+", "-", source.stem.casefold()).strip("-")
    if not deck_id:
        raise ValueError("source filename must contain letters or numbers")
    return deck_id


def _validate_deck_id(deck_id: str) -> str:
    deck_path = Path(deck_id)
    if (
        not deck_id
        or deck_path.is_absolute()
        or deck_id in {".", ".."}
        or "/" in deck_id
        or "\\" in deck_id
    ):
        raise ValueError("deck_id must be a safe single path component")
    return deck_id


def _ensure_within_archive_root(path: Path, archive_root: Path) -> None:
    try:
        path.resolve().relative_to(archive_root.resolve())
    except ValueError as error:
        raise ValueError("deck_id resolves outside archive_root") from error


def _new_temporary_path(destination: Path, label: str) -> Path:
    temporary_file = tempfile.NamedTemporaryFile(
        dir=destination.parent,
        prefix=f".{destination.name}.{label}.",
        suffix=".tmp",
        delete=False,
    )
    temporary_path = Path(temporary_file.name)
    temporary_file.close()
    return temporary_path


def _stage_verified_copy(
    source: Path, destination: Path, sha256: str
) -> Path | None:
    if destination.exists() and _sha256(destination) == sha256:
        return None

    temporary_path = _new_temporary_path(destination, "staged")
    try:
        shutil.copyfile(source, temporary_path)
        if _sha256(temporary_path) != sha256:
            raise ValueError("source changed while it was being archived")
        return temporary_path
    except BaseException:
        temporary_path.unlink(missing_ok=True)
        raise


def _stage_manifest(destination: Path, contents: str) -> Path:
    temporary_path = _new_temporary_path(destination, "staged")
    try:
        temporary_path.write_text(contents, encoding="utf-8")
        return temporary_path
    except BaseException:
        temporary_path.unlink(missing_ok=True)
        raise


def _path_exists(path: Path) -> bool:
    return path.exists() or path.is_symlink()


def _publish_staged_files(staged_files: list[tuple[Path, Path]]) -> None:
    backups: dict[Path, Path] = {}
    published: list[Path] = []
    backups_to_preserve: set[Path] = set()
    try:
        for _, destination in staged_files:
            if _path_exists(destination):
                backup = _new_temporary_path(destination, "backup")
                try:
                    destination.replace(backup)
                except BaseException:
                    backup.unlink(missing_ok=True)
                    raise
                backups[destination] = backup

        for staged, destination in staged_files:
            staged.replace(destination)
            published.append(destination)
    except BaseException:
        rollback_error: BaseException | None = None
        for destination in reversed(published):
            try:
                destination.unlink(missing_ok=True)
            except BaseException as error:
                rollback_error = rollback_error or error
        for destination, backup in backups.items():
            try:
                destination.unlink(missing_ok=True)
                backup.replace(destination)
            except BaseException as error:
                rollback_error = rollback_error or error
                backups_to_preserve.add(backup)
        if rollback_error is not None:
            recovery_paths = ", ".join(
                str(backup.parent.resolve() / backup.name)
                for backup in sorted(backups_to_preserve)
            )
            message = "archive rollback failed"
            if recovery_paths:
                message += f"; backups preserved at: {recovery_paths}"
            raise RuntimeError(message) from rollback_error
        raise
    finally:
        for backup in backups.values():
            if backup not in backups_to_preserve:
                backup.unlink(missing_ok=True)


def _read_source_metadata(source: Path) -> tuple[int, str]:
    with ZipFile(source) as package:
        app_properties = ET.fromstring(package.read("docProps/app.xml"))
        slide_count_element = app_properties.find(f"{{{_APP_PROPERTIES_NS}}}Slides")
        if slide_count_element is None or slide_count_element.text is None:
            raise ValueError("PPTX does not report a slide count")
        slide_count = int(slide_count_element.text)

        first_slide = ET.fromstring(package.read("ppt/slides/slide1.xml"))

    for shape in first_slide.iter(f"{{{_PRESENTATION_NS}}}sp"):
        title = "".join(
            text.text or "" for text in shape.iter(f"{{{_DRAWING_NS}}}t")
        ).strip()
        if title:
            return slide_count, title
    raise ValueError("slide 1 does not contain a title")


def archive_source(
    source: Path,
    archive_root: Path,
    import_batch: str,
    deck_id: str | None = None,
) -> tuple[SourceDeck, Path]:
    source = Path(source)
    archive_root = Path(archive_root)
    resolved_deck_id = _validate_deck_id(
        _derive_deck_id(source) if deck_id is None else deck_id
    )
    sha256 = _sha256(source)
    slide_count, title = _read_source_metadata(source)

    source_deck = SourceDeck(
        deck_id=resolved_deck_id,
        title=title,
        filename=source.name,
        sha256=sha256,
        import_batch=import_batch,
        slide_count=slide_count,
    )
    destination_dir = archive_root / resolved_deck_id / sha256[:12]
    archived_path = destination_dir / "original.pptx"
    _ensure_within_archive_root(archived_path, archive_root)
    manifest_path = destination_dir / "source-manifest.json"
    _ensure_within_archive_root(manifest_path.parent, archive_root)
    destination_dir.mkdir(parents=True, exist_ok=True)

    staged_paths: list[Path] = []
    try:
        staged_pptx = _stage_verified_copy(source, archived_path, sha256)
        if staged_pptx is not None:
            staged_paths.append(staged_pptx)
        staged_manifest = _stage_manifest(
            manifest_path,
            json.dumps(asdict(source_deck), ensure_ascii=False, indent=2) + "\n",
        )
        staged_paths.append(staged_manifest)

        staged_files: list[tuple[Path, Path]] = []
        if staged_pptx is not None:
            staged_files.append((staged_pptx, archived_path))
        staged_files.append((staged_manifest, manifest_path))
        _publish_staged_files(staged_files)
    finally:
        for staged_path in staged_paths:
            staged_path.unlink(missing_ok=True)
    return source_deck, archived_path
