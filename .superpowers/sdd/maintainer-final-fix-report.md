# Maintainer final-fix report

## Outcome

Status: DONE

All final-review Important findings were fixed in the project-local maintainer Skill contract. No consumer Skill content, formal library asset, production library code, or personal Skill installation was changed.

## TDD evidence

RED command:

```text
uv run --no-project --with pytest --with pyyaml python -m pytest tests/test_maintainer_skill.py -q
```

RED result: 6 failed, 9 passed. The failures covered:

- missing conditional `TEMPLATE_INPUT_PPTX` default/switch contract;
- missing full-registry deterministic nearest-selection evidence;
- missing explicit-selection-AND-explicit-continue and version collision gates;
- missing maintainer plus published-consumer validation steps;
- inaccurate formal snapshot scope wording;
- missing replay fields in the canonical candidate report.

The host `python3` lacked pytest, so the recorded RED and all Python GREEN runs used the existing isolated runner. Final full runs used Python 3.12, satisfying the project's Python 3.11+ requirement. No project dependency or lock file was created.

GREEN results:

- Focused contract tests: 15 passed.
- Full Python suite: 118 passed.
- Full Node suite: 41 passed, 0 failed.
- `git diff --check`: passed.

## Validator evidence

- Active skill-creator `quick_validate.py` on `skill/digital-business-ppt-library-maintainer`: `Skill is valid!`
- Active skill-creator `quick_validate.py` on `skill/digital-business-ppt-components`: `Skill is valid!`
- Published consumer packaged validator: `status=ok`, 28 components, 10 templates, 28 component slides, 10 template slides, 0 external relationships.

## Fix summary

- Default template input is the archived original; it switches only after conditional normalization produces a non-empty, structurally valid OOXML PPTX.
- Dedupe compares every registry record and uses a replayable stable key: decision-risk rank, visual Hamming distance, structure match, then lexicographic component ID.
- Canonical reports retain comparison count, winning sort key, and nearest-selection rationale.
- Phase 2 requires both explicit non-empty selection and explicit continue.
- Existing configs and versioned release/report directories fail closed instead of being overwritten.
- Publication validates the project-local maintainer Skill before publishing, then quick-validates and package-validates the new consumer Skill after publishing.
- Formal snapshots are described accurately as tracked plus non-ignored untracked content; ignored files are explicitly outside the gate.

## Self-review

- Scope: only `tests/test_maintainer_skill.py`, the maintainer Skill, its two references, and this report changed.
- Portability: no current worktree, username, or personal runtime path was added to the maintained contract.
- CLI consistency: documented flags match the existing archive, normalize, inspect, component/template build, catalog, publish, release-validation, and packaged consumer-validation entry points.
- Ordering: quick-validator availability and maintainer validation are checked before publication; consumer validation is explicit after publication.
- Commit: `fix: close final maintainer contract gaps` (final commit hash is reported in the handoff; a commit cannot embed its own hash).
- Concerns: none.
