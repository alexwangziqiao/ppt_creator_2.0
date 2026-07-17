# Maintainer final-fix report

## Outcome

Status: DONE after independent re-review remediation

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

## Independent re-review TDD cycle

The independent review found four remaining contract gaps. New tests were added before the second fix.

Second RED result: 4 failed, 14 passed. The failures independently locked:

- the complete 28-component plus 10-template registry and unified `existing_id` rule;
- collision checks for release config, template-rules config, frame-map config, and versioned outputs;
- full Python/Node suites plus project-level release validation before publication;
- post-publication consumer quick/package validation ordering.

The added executable CLI anti-drift checks already passed during RED: six Python entry points ran live `--help` smoke checks and cross-checked documented flags, while both Node builders cross-checked required arguments from their live sources and failed closed when invoked without them.

Second GREEN and final results:

- Focused maintainer contract tests: 18 passed.
- Full Python suite: 121 passed.
- Full Node suite: 41 passed, 0 failed.
- Both active-toolchain quick validators: passed.
- Consumer packaged validator: `status=ok`, 28 components, 10 templates, 0 external relationships.
- `git diff --check`: passed.

## Validator evidence

- Active skill-creator `quick_validate.py` on `skill/digital-business-ppt-library-maintainer`: `Skill is valid!`
- Active skill-creator `quick_validate.py` on `skill/digital-business-ppt-components`: `Skill is valid!`
- Published consumer packaged validator: `status=ok`, 28 components, 10 templates, 28 component slides, 10 template slides, 0 external relationships.

## Fix summary

- Default template input is the archived original; it switches only after conditional normalization produces a non-empty, structurally valid OOXML PPTX.
- Dedupe compares all 38 current registry records (28 components plus 10 templates), computes future counts dynamically, unifies `component_id`/`template_id` as `existing_id`, and uses that ID as the final stable tie-break.
- Canonical reports retain comparison count, winning sort key, and nearest-selection rationale.
- Phase 2 requires both explicit non-empty selection and explicit continue.
- Existing release, template-rules, and frame-map configs plus versioned release/report directories fail closed instead of being overwritten.
- Full Python/Node tests and project-level release validation run before publication; the new consumer Skill is quick-validated and package-validated only after publishing.
- Contract tests now execute Python `--help` and Node missing-argument smoke checks against the real CLI surfaces.
- Formal snapshots are described accurately as tracked plus non-ignored untracked content; ignored files are explicitly outside the gate.

## Self-review

- Scope: only `tests/test_maintainer_skill.py`, the maintainer Skill, its two references, and this report changed.
- Portability: no current worktree, username, or personal runtime path was added to the maintained contract.
- CLI consistency: executable smoke and source cross-checks prove documented flags match the existing archive, normalize, inspect, component/template build, catalog, publish, release-validation, and packaged consumer-validation entry points.
- Ordering: full suites, project release validation, quick-validator availability, and maintainer validation precede publication; consumer validation is explicit afterward.
- Commit history: `de34abd` was the first final-review fix; this report is updated in `fix: harden maintainer release contract` (final hash is reported in the handoff because a commit cannot embed its own hash).
- Concerns: none.
