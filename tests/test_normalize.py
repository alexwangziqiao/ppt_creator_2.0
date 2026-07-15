import os
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZIP_STORED, ZipFile

import pytest

from ppt_components.normalize import build_soffice_command, normalize_pptx


def _converted_path(command: list[str]) -> Path:
    target_format = command[command.index("--convert-to") + 1]
    input_path = Path(command[-1])
    return Path(command[-2]) / input_path.with_suffix(f".{target_format}").name


def _corrupt_stored_member_data(path: Path, member: str) -> None:
    with ZipFile(path) as package:
        info = package.getinfo(member)
    assert info.compress_type == ZIP_STORED
    contents = bytearray(path.read_bytes())
    header = info.header_offset
    assert contents[header : header + 4] == b"PK\x03\x04"
    name_length = int.from_bytes(contents[header + 26 : header + 28], "little")
    extra_length = int.from_bytes(contents[header + 28 : header + 30], "little")
    data_offset = header + 30 + name_length + extra_length
    contents[data_offset] ^= 0x01
    path.write_bytes(contents)


def test_soffice_command_uses_isolated_writable_profile(tmp_path):
    command, env = build_soffice_command(
        source=tmp_path / "source.pptx",
        out_dir=tmp_path / "out",
        profile_dir=tmp_path / "profile",
        cache_dir=tmp_path / "cache",
    )
    assert any(arg.startswith("-env:UserInstallation=file://") for arg in command)
    assert command[-3:] == [
        "--outdir",
        str(tmp_path / "out"),
        str(tmp_path / "source.pptx"),
    ]
    assert env["XDG_CACHE_HOME"] == str(tmp_path / "cache")


def test_soffice_command_accepts_odp_as_an_intermediate_format(tmp_path):
    command, _ = build_soffice_command(
        source=tmp_path / "source.pptx",
        out_dir=tmp_path / "out",
        profile_dir=tmp_path / "profile",
        cache_dir=tmp_path / "cache",
        target_format="odp",
    )

    assert command[command.index("--convert-to") + 1] == "odp"


def test_normalize_pptx_converts_through_odp(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())
    formats: list[str] = []

    def fake_run(command, **kwargs):
        target_format = command[command.index("--convert-to") + 1]
        formats.append(target_format)
        input_path = Path(command[-1])
        output_path = Path(command[-2]) / input_path.with_suffix(
            f".{target_format}"
        ).name
        shutil.copyfile(input_path, output_path)
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    normalized = normalize_pptx(source, tmp_path / "normalized")

    assert formats == ["odp", "pptx"]
    assert normalized.read_bytes() == source.read_bytes()


def test_normalize_pptx_rejects_a_missing_intermediate_odp(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    monkeypatch.setattr(
        "ppt_components.normalize.subprocess.run",
        lambda command, **kwargs: subprocess.CompletedProcess(command, 0),
    )

    with pytest.raises(ValueError, match="intermediate ODP.*missing"):
        normalize_pptx(source, tmp_path / "normalized")


def test_normalize_pptx_counts_only_slides_referenced_by_presentation(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())
    with ZipFile(source, "a") as package:
        package.writestr(
            "ppt/slides/slide99.xml",
            package.read("ppt/slides/slide1.xml"),
        )

    def fake_run(command, **kwargs):
        output = _converted_path(command)
        if output.suffix == ".odp":
            shutil.copyfile(source, output)
        else:
            with ZipFile(source) as source_package, ZipFile(output, "w") as final:
                for item in source_package.infolist():
                    if item.filename != "ppt/slides/slide99.xml":
                        final.writestr(item, source_package.read(item.filename))
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    normalized = normalize_pptx(source, tmp_path / "normalized")

    assert normalized.exists()


def test_normalize_pptx_fails_closed_for_invalid_output_slide_relationships(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    def fake_run(command, **kwargs):
        output = _converted_path(command)
        input_path = Path(command[-1])
        if output.suffix == ".odp":
            shutil.copyfile(input_path, output)
        else:
            with ZipFile(input_path) as source_package, ZipFile(output, "w") as final:
                for item in source_package.infolist():
                    if item.filename != "ppt/_rels/presentation.xml.rels":
                        final.writestr(item, source_package.read(item.filename))
                final.writestr(
                    "ppt/_rels/presentation.xml.rels",
                    """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>
""",
                )
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    with pytest.raises(ValueError, match="missing presentation relationship"):
        normalize_pptx(source, tmp_path / "normalized")

    assert not (tmp_path / "normalized" / "normalized.pptx").exists()


def test_normalize_pptx_rejects_bad_crc_before_publish(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    def fake_run(command, **kwargs):
        output = _converted_path(command)
        input_path = Path(command[-1])
        if output.suffix == ".odp":
            shutil.copyfile(input_path, output)
        else:
            with ZipFile(input_path) as source_package, ZipFile(
                output, "w", compression=ZIP_STORED
            ) as final:
                for item in source_package.infolist():
                    final.writestr(item.filename, source_package.read(item.filename))
            _corrupt_stored_member_data(output, "ppt/slides/slide1.xml")
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    with pytest.raises(ValueError, match="CRC.*ppt/slides/slide1.xml"):
        normalize_pptx(source, tmp_path / "normalized")

    assert not (tmp_path / "normalized" / "normalized.pptx").exists()


def test_normalize_pptx_publishes_a_distinct_valid_copy(
    tmp_path: Path, pptx_fixture: Path
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())
    source_before = source.read_bytes()
    fake_soffice = tmp_path / "fake-soffice"
    fake_soffice.write_text(
        """#!/usr/bin/env python3
import shutil
import sys
from pathlib import Path

arguments = sys.argv[1:]
out_dir = Path(arguments[arguments.index("--outdir") + 1])
source = Path(arguments[-1])
target_format = arguments[arguments.index("--convert-to") + 1]
out_dir.mkdir(parents=True, exist_ok=True)
shutil.copyfile(source, out_dir / source.with_suffix(f".{target_format}").name)
""",
        encoding="utf-8",
    )
    fake_soffice.chmod(0o755)

    normalized = normalize_pptx(
        source,
        tmp_path / "normalized",
        soffice=str(fake_soffice),
    )

    assert normalized == tmp_path / "normalized" / "normalized.pptx"
    assert normalized.read_bytes() == source_before
    assert source.read_bytes() == source_before
    assert not list((tmp_path / "normalized").glob(".normalize-*"))


@pytest.mark.parametrize(
    ("output_bytes", "message"),
    [
        (None, "missing"),
        (b"", "empty"),
        (b"not a ZIP package", "ZIP"),
    ],
)
def test_normalize_pptx_rejects_missing_empty_or_non_zip_output(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
    output_bytes: bytes | None,
    message: str,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    def fake_run(command, **kwargs):
        target_format = command[command.index("--convert-to") + 1]
        input_path = Path(command[-1])
        output_path = Path(command[-2]) / input_path.with_suffix(
            f".{target_format}"
        ).name
        if target_format == "odp":
            shutil.copyfile(input_path, output_path)
        elif output_bytes is not None:
            output_path.write_bytes(output_bytes)
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    with pytest.raises(ValueError, match=message):
        normalize_pptx(source, tmp_path / "normalized")

    assert not (tmp_path / "normalized" / "normalized.pptx").exists()


def test_normalize_pptx_rejects_a_different_slide_count(
    tmp_path: Path,
    pptx_fixture: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    def fake_run(command, **kwargs):
        target_format = command[command.index("--convert-to") + 1]
        input_path = Path(command[-1])
        output = Path(command[-2]) / input_path.with_suffix(
            f".{target_format}"
        ).name
        if target_format == "odp":
            shutil.copyfile(input_path, output)
            return subprocess.CompletedProcess(command, 0)
        with ZipFile(source) as source_package, ZipFile(output, "w") as output_package:
            for item in source_package.infolist():
                if item.filename not in {
                    "ppt/presentation.xml",
                    "ppt/_rels/presentation.xml.rels",
                }:
                    output_package.writestr(item, source_package.read(item.filename))
            output_package.writestr(
                "ppt/slides/slide2.xml",
                source_package.read("ppt/slides/slide1.xml"),
            )
            output_package.writestr(
                "ppt/presentation.xml",
                """<?xml version="1.0" encoding="UTF-8"?>
<p:presentation
    xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
    xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
  </p:sldIdLst>
</p:presentation>
""",
            )
            output_package.writestr(
                "ppt/_rels/presentation.xml.rels",
                """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
    Target="slides/slide1.xml"/>
  <Relationship Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
    Target="slides/slide2.xml"/>
</Relationships>
""",
            )
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    with pytest.raises(ValueError, match="slide count"):
        normalize_pptx(source, tmp_path / "normalized")


def test_normalize_pptx_rejects_an_invalid_source_before_running_soffice(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    source = tmp_path / "source.pptx"
    source.write_bytes(b"not a ZIP package")
    ran_soffice = False

    def fake_run(command, **kwargs):
        nonlocal ran_soffice
        ran_soffice = True
        return subprocess.CompletedProcess(command, 0)

    monkeypatch.setattr("ppt_components.normalize.subprocess.run", fake_run)

    with pytest.raises(ValueError, match="source.*ZIP"):
        normalize_pptx(source, tmp_path / "normalized")

    assert not ran_soffice


def test_normalize_pptx_never_uses_the_source_as_its_destination(
    tmp_path: Path, pptx_fixture: Path
):
    source = tmp_path / "normalized.pptx"
    source.write_bytes(pptx_fixture.read_bytes())

    with pytest.raises(ValueError, match="overwrite the source"):
        normalize_pptx(source, tmp_path)


def test_normalize_cli_writes_and_prints_normalized_path(
    tmp_path: Path, pptx_fixture: Path
):
    fake_soffice = tmp_path / "soffice"
    fake_soffice.write_text(
        """#!/usr/bin/env python3
import shutil
import sys
from pathlib import Path

arguments = sys.argv[1:]
out_dir = Path(arguments[arguments.index("--outdir") + 1])
source = Path(arguments[-1])
target_format = arguments[arguments.index("--convert-to") + 1]
shutil.copyfile(source, out_dir / source.with_suffix(f".{target_format}").name)
""",
        encoding="utf-8",
    )
    fake_soffice.chmod(0o755)
    out_dir = tmp_path / "out"
    env = os.environ.copy()
    env["PATH"] = f"{tmp_path}{os.pathsep}{env['PATH']}"

    result = subprocess.run(
        [
            sys.executable,
            "scripts/normalize_wps.py",
            str(pptx_fixture),
            "--out-dir",
            str(out_dir),
        ],
        capture_output=True,
        text=True,
        env=env,
    )

    assert result.returncode == 0, result.stderr
    assert Path(result.stdout.strip()) == out_dir / "normalized.pptx"
    assert (out_dir / "normalized.pptx").exists()


def test_artifact_import_smoke_requires_an_input_path():
    result = subprocess.run(
        ["node", "scripts/artifact_import_smoke.mjs"],
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "Usage:" in result.stderr
