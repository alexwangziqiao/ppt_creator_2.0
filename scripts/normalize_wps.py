#!/usr/bin/env python3
import argparse
from pathlib import Path
import subprocess
import sys


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ppt_components.normalize import normalize_pptx  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Normalize a WPS-authored PPTX through isolated LibreOffice"
    )
    parser.add_argument("source", type=Path)
    parser.add_argument("--out-dir", type=Path, required=True)
    args = parser.parse_args()

    try:
        normalized = normalize_pptx(args.source, args.out_dir)
    except (OSError, subprocess.CalledProcessError, ValueError) as error:
        parser.exit(1, f"error: {error}\n")

    print(normalized)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
