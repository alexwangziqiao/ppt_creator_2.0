#!/usr/bin/env python3
import argparse
from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
from zipfile import BadZipFile


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ppt_components.models import SourceDeck  # noqa: E402
from ppt_components.scan import scan_deck  # noqa: E402


def _parse_selected_slides(value: str) -> list[int]:
    if not value.strip():
        return []
    numbers = [int(item.strip()) for item in value.split(",")]
    if any(number < 1 for number in numbers):
        raise ValueError("selected slide numbers must be positive")
    if len(numbers) != len(set(numbers)):
        raise ValueError("selected slide numbers must not contain duplicates")
    return numbers


def _load_source_deck(pptx: Path) -> SourceDeck:
    manifest_path = pptx.parent / "source-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    return SourceDeck(**manifest)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _write_json(path: Path, value: object) -> None:
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Inspect an archived PPTX using read-only OOXML scanning"
    )
    parser.add_argument("pptx", type=Path)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--selected-slides", default="")
    args = parser.parse_args()

    try:
        selected_numbers = _parse_selected_slides(args.selected_slides)
        source_deck = _load_source_deck(args.pptx)
        if _sha256(args.pptx) != source_deck.sha256:
            raise ValueError("source manifest sha256 does not match the PPTX")
        inventory = scan_deck(args.pptx)
        if inventory["slide_count"] != source_deck.slide_count:
            raise ValueError(
                "source manifest slide count does not match the PPTX inventory"
            )

        slides_by_number = {
            slide["number"]: slide for slide in inventory["slides"]
        }
        missing = [
            number for number in selected_numbers if number not in slides_by_number
        ]
        if missing:
            raise ValueError(
                "selected slide numbers are outside the deck: "
                + ",".join(str(number) for number in missing)
            )

        source_manifest = asdict(source_deck)
        inventory = {"source_deck": source_manifest, **inventory}
        candidates = {
            "source_deck": source_manifest,
            "selected_slide_numbers": selected_numbers,
            "selected_slide_count": len(selected_numbers),
            "slides": [slides_by_number[number] for number in selected_numbers],
        }

        args.out_dir.mkdir(parents=True, exist_ok=True)
        inventory_path = args.out_dir / "deck-inventory.json"
        candidates_path = args.out_dir / "candidate-slides.json"
        _write_json(inventory_path, inventory)
        _write_json(candidates_path, candidates)
    except (
        BadZipFile,
        ET.ParseError,
        json.JSONDecodeError,
        KeyError,
        OSError,
        TypeError,
        ValueError,
    ) as error:
        parser.exit(1, f"error: {error}\n")

    print(inventory_path)
    print(candidates_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
