import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

from ppt_components.scan import presentation_slide_names


def _validate_zip(path: Path, label: str) -> None:
    if not path.exists():
        raise ValueError(f"{label} is missing: {path}")
    if path.stat().st_size == 0:
        raise ValueError(f"{label} is empty: {path}")
    if not zipfile.is_zipfile(path):
        raise ValueError(f"{label} is not a ZIP package: {path}")
    with zipfile.ZipFile(path) as package:
        bad_member = package.testzip()
    if bad_member is not None:
        raise ValueError(f"{label} CRC check failed for entry: {bad_member}")


def _slide_count(path: Path, label: str) -> int:
    _validate_zip(path, label)
    with zipfile.ZipFile(path) as package:
        count = len(presentation_slide_names(package))
    if count == 0:
        raise ValueError(f"{label} does not contain any slides: {path}")
    return count


def build_soffice_command(
    source: Path,
    out_dir: Path,
    profile_dir: Path,
    cache_dir: Path,
    soffice: str = "soffice",
    *,
    target_format: str = "pptx",
) -> tuple[list[str], dict[str, str]]:
    source = Path(source)
    out_dir = Path(out_dir)
    profile_dir = Path(profile_dir)
    cache_dir = Path(cache_dir)
    command = [
        soffice,
        f"-env:UserInstallation={profile_dir.resolve().as_uri()}",
        "--headless",
        "--convert-to",
        target_format,
        "--outdir",
        str(out_dir),
        str(source),
    ]
    env = os.environ.copy()
    env["XDG_CACHE_HOME"] = str(cache_dir)
    return command, env


def normalize_pptx(
    source: Path,
    out_dir: Path,
    *,
    soffice: str = "soffice",
) -> Path:
    source = Path(source)
    out_dir = Path(out_dir)
    destination = out_dir / "normalized.pptx"
    if source.resolve() == destination.resolve():
        raise ValueError("normalization would overwrite the source PPTX")
    source_slide_count = _slide_count(source, "source PPTX")
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix=".normalize-", dir=out_dir) as work:
        work_dir = Path(work)
        intermediate_dir = work_dir / "intermediate"
        final_dir = work_dir / "final"
        intermediate_profile = work_dir / "profile-odp"
        intermediate_cache = work_dir / "cache-odp"
        final_profile = work_dir / "profile-pptx"
        final_cache = work_dir / "cache-pptx"
        for directory in (
            intermediate_dir,
            final_dir,
            intermediate_profile,
            intermediate_cache,
            final_profile,
            final_cache,
        ):
            directory.mkdir()
        command, env = build_soffice_command(
            source,
            intermediate_dir,
            intermediate_profile,
            intermediate_cache,
            soffice,
            target_format="odp",
        )
        subprocess.run(command, env=env, check=True)
        intermediate = intermediate_dir / source.with_suffix(".odp").name
        _validate_zip(intermediate, "intermediate ODP")

        command, env = build_soffice_command(
            intermediate,
            final_dir,
            final_profile,
            final_cache,
            soffice,
            target_format="pptx",
        )
        subprocess.run(command, env=env, check=True)
        converted = final_dir / intermediate.with_suffix(".pptx").name
        converted_slide_count = _slide_count(converted, "normalized PPTX")
        if converted_slide_count != source_slide_count:
            raise ValueError(
                "normalized PPTX slide count differs from source: "
                f"{converted_slide_count} != {source_slide_count}"
            )
        converted.replace(destination)

    return destination
