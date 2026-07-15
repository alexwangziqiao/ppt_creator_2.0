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


def _copy_verified_atomic(source: Path, destination: Path, sha256: str) -> None:
    if destination.exists() and _sha256(destination) == sha256:
        return

    temporary_file = tempfile.NamedTemporaryFile(
        dir=destination.parent,
        prefix=f".{destination.name}.",
        suffix=".tmp",
        delete=False,
    )
    temporary_path = Path(temporary_file.name)
    temporary_file.close()
    try:
        shutil.copyfile(source, temporary_path)
        if _sha256(temporary_path) != sha256:
            raise ValueError("source changed while it was being archived")
        temporary_path.replace(destination)
    finally:
        temporary_path.unlink(missing_ok=True)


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
    destination_dir.mkdir(parents=True, exist_ok=True)
    _copy_verified_atomic(source, archived_path, sha256)

    manifest_path = destination_dir / "source-manifest.json"
    manifest_path.write_text(
        json.dumps(asdict(source_deck), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return source_deck, archived_path
