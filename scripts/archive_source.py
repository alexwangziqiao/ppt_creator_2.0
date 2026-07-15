#!/usr/bin/env python3
import argparse
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
from zipfile import BadZipFile


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ppt_components.archive import archive_source  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Archive a source PPTX with provenance")
    parser.add_argument("source", type=Path)
    parser.add_argument("--archive-root", type=Path, required=True)
    parser.add_argument("--import-batch", required=True)
    parser.add_argument("--deck-id")
    args = parser.parse_args()

    try:
        _, archived_path = archive_source(
            args.source,
            args.archive_root,
            args.import_batch,
            args.deck_id,
        )
    except (OSError, BadZipFile, KeyError, ET.ParseError, ValueError) as error:
        parser.exit(1, f"error: {error}\n")

    print(archived_path.parent / "source-manifest.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
