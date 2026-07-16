#!/usr/bin/env python3
"""Run every non-PowerPoint release gate and write the 0.1.0 report."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Any, Mapping, Sequence

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from ppt_components.validate import DECKS, VISUAL_CONDITIONS, validate_release  # noqa: E402


DEFAULT_NODE = Path(
    "/Users/alexwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
)
PRIMARY_PYTHON_SITE = (
    Path.home()
    / ".cache"
    / "codex-runtimes"
    / "codex-primary-runtime"
    / "dependencies"
    / "python"
    / "lib"
    / "python3.12"
    / "site-packages"
)


def _command_text(command: Sequence[str]) -> str:
    return " ".join(str(part) for part in command)


def _run(
    command: Sequence[str],
    *,
    cwd: Path,
    env: Mapping[str, str] | None = None,
    timeout: int = 900,
) -> dict[str, Any]:
    result = subprocess.run(
        [str(part) for part in command],
        cwd=cwd,
        env=dict(env) if env is not None else None,
        capture_output=True,
        text=True,
        check=False,
        timeout=timeout,
    )
    return {
        "command": _command_text(command),
        "exit_code": result.returncode,
        "stdout": result.stdout.strip(),
        "stderr": result.stderr.strip(),
    }


def _status_from_runs(runs: list[dict[str, Any]]) -> str:
    return "pass" if runs and all(run.get("exit_code") == 0 for run in runs) else "fail"


def _node_binary(explicit: Path | None) -> Path:
    if explicit:
        return explicit
    if DEFAULT_NODE.is_file():
        return DEFAULT_NODE
    found = shutil.which("node")
    if not found:
        raise FileNotFoundError("Node.js is unavailable")
    return Path(found)


def _resolve_artifact_module(node: Path, root: Path) -> tuple[str | None, dict[str, Any]]:
    code = (
        "import {resolveArtifactToolModule} from './scripts/resolve_artifact_tool.mjs';"
        "console.log(await resolveArtifactToolModule({projectRoot:process.cwd()}));"
    )
    run = _run([node, "--input-type=module", "-e", code], cwd=root)
    module_url = run["stdout"].splitlines()[-1] if run["exit_code"] == 0 and run["stdout"] else None
    return module_url, run


def _artifact_evidence(root: Path, library: Path, node: Path, qa_dir: Path) -> dict[str, Any]:
    module_url, resolve_run = _resolve_artifact_module(node, root)
    runs = [resolve_run]
    imports: dict[str, int] = {}
    if module_url:
        env = {**os.environ, "ARTIFACT_TOOL_MODULE": module_url}
        for deck_name, expected in DECKS.items():
            run = _run(
                [
                    node,
                    root / "scripts" / "artifact_import_smoke.mjs",
                    library / deck_name,
                    "--expected-slides",
                    str(expected),
                ],
                cwd=root,
                env=env,
            )
            runs.append(run)
            if run["exit_code"] == 0:
                try:
                    imports[deck_name] = int(json.loads(run["stdout"])["slideCount"])
                except (ValueError, KeyError, json.JSONDecodeError):
                    pass

        cycle_output = qa_dir / "artifact-cycle.pptx"
        code = """
const {FileBlob, PresentationFile} = await import(process.env.ARTIFACT_TOOL_MODULE);
const input = process.argv[1];
const output = process.argv[2];
const expected = Number(process.argv[3]);
const imported = await PresentationFile.importPptx(await FileBlob.load(input));
await (await PresentationFile.exportPptx(imported)).save(output);
const reopened = await PresentationFile.importPptx(await FileBlob.load(output));
console.log(JSON.stringify({before: imported.slides.items.length, after: reopened.slides.items.length}));
if (imported.slides.items.length !== expected || reopened.slides.items.length !== expected) process.exitCode = 2;
"""
        cycle_run = _run(
            [
                node,
                "--input-type=module",
                "-e",
                code,
                library / "page-templates.pptx",
                cycle_output,
                "10",
            ],
            cwd=root,
            env=env,
        )
        runs.append(cycle_run)
    status = _status_from_runs(runs)
    return {
        "status": status,
        "command": " && ".join(run["command"] for run in runs),
        "imports": imports,
        "export_import_cycle": "pass" if status == "pass" and len(runs) == 4 else "fail",
        "runs": runs,
    }


def _render_with_libreoffice(
    root: Path,
    library: Path,
    qa_dir: Path,
    soffice: Path,
) -> tuple[dict[str, Any], dict[tuple[str, int], str]]:
    render_root = qa_dir / "libreoffice"
    profile = qa_dir / "libreoffice-profile"
    shutil.rmtree(render_root, ignore_errors=True)
    shutil.rmtree(profile, ignore_errors=True)
    profile.mkdir(parents=True, exist_ok=True)
    runs: list[dict[str, Any]] = []
    rendered_paths: dict[tuple[str, int], str] = {}
    for deck_name, expected in DECKS.items():
        deck_dir = render_root / deck_name.removesuffix(".pptx")
        deck_dir.mkdir(parents=True, exist_ok=True)
        convert = _run(
            [
                soffice,
                f"-env:UserInstallation={profile.resolve().as_uri()}",
                "--headless",
                "--convert-to",
                "pdf",
                "--outdir",
                deck_dir,
                library / deck_name,
            ],
            cwd=root,
        )
        runs.append(convert)
        pdf = deck_dir / f"{deck_name.removesuffix('.pptx')}.pdf"
        raster = _run(
            ["pdftoppm", "-png", "-r", "144", pdf, deck_dir / "slide"],
            cwd=root,
        )
        runs.append(raster)
        images = sorted(deck_dir.glob("slide-*.png"), key=lambda path: int(path.stem.split("-")[-1]))
        if len(images) != expected:
            runs.append(
                {
                    "command": f"count {deck_dir}/slide-*.png",
                    "exit_code": 2,
                    "stdout": str(len(images)),
                    "stderr": f"expected {expected} rendered slides",
                }
            )
        for slide_number, path in enumerate(images, start=1):
            rendered_paths[(deck_name, slide_number)] = path.relative_to(root).as_posix()
    return (
        {
            "status": _status_from_runs(runs),
            "command": " && ".join(run["command"] for run in runs),
            "rendered_slides": len(rendered_paths),
            "runs": runs,
        },
        rendered_paths,
    )


def _visual_qa_evidence(
    visual_qa_input: Path | None,
    rendered_paths: Mapping[tuple[str, int], str],
) -> list[dict[str, Any]]:
    if visual_qa_input is None or not visual_qa_input.is_file():
        return []
    raw = json.loads(visual_qa_input.read_text(encoding="utf-8"))
    records = raw.get("visual_qa", raw) if isinstance(raw, dict) else raw
    if not isinstance(records, list):
        return []
    result: list[dict[str, Any]] = []
    for record in records:
        if not isinstance(record, dict):
            continue
        deck = record.get("deck")
        slide = record.get("slide_number")
        result.append(
            {
                **record,
                "rendered_path": rendered_paths.get((deck, slide), ""),
                "checked_conditions": record.get("checked_conditions", sorted(VISUAL_CONDITIONS)),
            }
        )
    return result


def _find_overflow_script() -> Path:
    candidates = sorted(
        Path.home().glob(
            ".codex/plugins/cache/openai-primary-runtime/presentations/*/skills/presentations/container_tools/slides_test.py"
        )
    )
    if not candidates:
        raise FileNotFoundError("presentation overflow checker is unavailable")
    return candidates[-1]


def _overflow_evidence(root: Path, library: Path) -> dict[str, Any]:
    script = _find_overflow_script()
    python_path = str(PRIMARY_PYTHON_SITE)
    if os.environ.get("PYTHONPATH"):
        python_path = f"{python_path}{os.pathsep}{os.environ['PYTHONPATH']}"
    runtime_env = {**os.environ, "PYTHONPATH": python_path}
    runs: list[dict[str, Any]] = []
    decks: dict[str, str] = {}
    for deck_name in DECKS:
        run = _run(
            [sys.executable, script, library / deck_name],
            cwd=root,
            env=runtime_env,
            timeout=1800,
        )
        passed = run["exit_code"] == 0 and "Test passed. No overflow detected." in run["stdout"]
        if not passed and run["exit_code"] == 0:
            run["exit_code"] = 2
        runs.append(run)
        decks[deck_name] = "pass" if passed else "fail"
    return {
        "status": _status_from_runs(runs),
        "command": " && ".join(run["command"] for run in runs),
        "decks": decks,
        "runs": runs,
    }


def _skill_evidence(root: Path, skill: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    quick_validate = Path.home() / ".codex" / "skills" / ".system" / "skill-creator" / "scripts" / "quick_validate.py"
    uv = Path.home() / ".local" / "bin" / "uv"
    if not uv.is_file():
        found = shutil.which("uv")
        if not found:
            raise FileNotFoundError("uv is required for the official Skill quick validator")
        uv = Path(found)
    quick_run = _run(
        [uv, "run", "--no-project", "--with", "pyyaml", "python", quick_validate, skill],
        cwd=root,
    )
    packaged_run = _run(
        [sys.executable, skill / "scripts" / "validate_library.py", "--skill-root", skill],
        cwd=root,
    )
    return (
        {
            "status": "pass" if quick_run["exit_code"] == 0 else "fail",
            "command": quick_run["command"],
            "run": quick_run,
        },
        {
            "status": "pass" if packaged_run["exit_code"] == 0 else "fail",
            "command": packaged_run["command"],
            "run": packaged_run,
        },
    )


def _suite_evidence(root: Path, node: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    python_run = _run(
        [sys.executable, "-m", "pytest", "-v"],
        cwd=root,
        env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
        timeout=3600,
    )
    node_tests = [str(path) for path in sorted((root / "tests").glob("*.test.mjs"))]
    node_run = _run([node, "--test", *node_tests], cwd=root, timeout=3600)
    return (
        {
            "status": "pass" if python_run["exit_code"] == 0 else "fail",
            "command": python_run["command"],
            "exit_code": python_run["exit_code"],
            "summary": python_run["stdout"].splitlines()[-1] if python_run["stdout"] else "",
            "stderr": python_run["stderr"],
        },
        {
            "status": "pass" if node_run["exit_code"] == 0 else "fail",
            "command": node_run["command"],
            "exit_code": node_run["exit_code"],
            "summary": node_run["stdout"].splitlines()[-1] if node_run["stdout"] else "",
            "stderr": node_run["stderr"],
        },
    )


def _git_evidence(root: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    diff = _run(["git", "diff", "--check"], cwd=root)
    tag = _run(["git", "tag", "--list", "ppt-components-v0.1.0"], cwd=root)
    tag_exists = bool(tag["stdout"].strip())
    return (
        {
            "status": "pass" if diff["exit_code"] == 0 else "fail",
            "command": diff["command"],
            "run": diff,
        },
        {
            "status": "pass" if tag["exit_code"] == 0 and not tag_exists else "fail",
            "command": tag["command"],
            "exists": tag_exists,
            "run": tag,
        },
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--library", type=Path, default=Path("library"))
    parser.add_argument(
        "--skill",
        type=Path,
        default=Path("skill/digital-business-ppt-components"),
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("reports/release-0.1.0/validation-report.json"),
    )
    parser.add_argument("--visual-qa-input", type=Path)
    parser.add_argument("--qa-dir", type=Path, default=Path(".superpowers/sdd/task-12-qa"))
    parser.add_argument("--node", type=Path)
    parser.add_argument("--soffice", type=Path, default=Path("/opt/homebrew/bin/soffice"))
    args = parser.parse_args(argv)

    root = PROJECT_ROOT
    library = (root / args.library).resolve() if not args.library.is_absolute() else args.library.resolve()
    skill = (root / args.skill).resolve() if not args.skill.is_absolute() else args.skill.resolve()
    output = (root / args.output).resolve() if not args.output.is_absolute() else args.output.resolve()
    qa_dir = (root / args.qa_dir).resolve() if not args.qa_dir.is_absolute() else args.qa_dir.resolve()
    visual_input = None
    if args.visual_qa_input:
        visual_input = (
            (root / args.visual_qa_input).resolve()
            if not args.visual_qa_input.is_absolute()
            else args.visual_qa_input.resolve()
        )
    qa_dir.mkdir(parents=True, exist_ok=True)
    node = _node_binary(args.node)

    evidence: dict[str, Any] = {}
    evidence["artifact_tool"] = _artifact_evidence(root, library, node, qa_dir)
    evidence["libreoffice"], rendered_paths = _render_with_libreoffice(
        root, library, qa_dir, args.soffice
    )
    evidence["visual_qa"] = _visual_qa_evidence(visual_input, rendered_paths)
    evidence["overflow"] = _overflow_evidence(root, library)
    evidence["skill_quick_validate"], evidence["skill_packaged_validator"] = _skill_evidence(
        root, skill
    )
    evidence["python_tests"], evidence["node_tests"] = _suite_evidence(root, node)
    evidence["git_diff_check"], evidence["release_tag"] = _git_evidence(root)

    report = validate_release(
        root,
        evidence=evidence,
        powerpoint_available=Path("/Applications/Microsoft PowerPoint.app").exists(),
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(report.to_dict(), ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({"status": report.status, "output": str(output)}, ensure_ascii=False))
    return 0 if report.status in {"pass", "pass-with-manual-powerpoint-check"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
