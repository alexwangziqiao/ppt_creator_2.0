from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import re
import shutil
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
    sha256 = _sha256(source)
    slide_count, title = _read_source_metadata(source)
    resolved_deck_id = deck_id or _derive_deck_id(source)

    source_deck = SourceDeck(
        deck_id=resolved_deck_id,
        title=title,
        filename=source.name,
        sha256=sha256,
        import_batch=import_batch,
        slide_count=slide_count,
    )
    destination_dir = archive_root / resolved_deck_id / sha256[:12]
    destination_dir.mkdir(parents=True, exist_ok=True)
    archived_path = destination_dir / "original.pptx"
    if not archived_path.exists():
        shutil.copyfile(source, archived_path)

    manifest_path = destination_dir / "source-manifest.json"
    manifest_path.write_text(
        json.dumps(asdict(source_deck), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return source_deck, archived_path
