# Candidate report contract

Write Phase 1 results to `work/inspection/<deck-id>/candidate-report.md` with a machine-readable companion at `work/inspection/<deck-id>/candidate-slides.json`. The report is a selection interface and an audit record, not merely a visual shortlist.

## Report envelope

Require these top-level fields:

```json
{
  "deck_id": "content-derived-deck-id",
  "source_deck_title": "来源PPT标题",
  "source_filename": "source.pptx",
  "source_file_hash": "64-character-sha256",
  "import_batch": "YYYY-MM-DD",
  "categories": {
    "architecture-relations": [],
    "process-evolution": [],
    "data-operations": []
  },
  "contact_sheet_path": "work/qa/<deck-id>/contact-sheet.png",
  "formal_directories_unchanged": true
}
```

All three category keys are mandatory even when a category contains no candidates. `contact_sheet_path` must point to the contact sheet composed from actual rendered candidate previews, not placeholders. Set `formal_directories_unchanged` to `true` only when both the before/after formal status outputs and the before/after content-sensitive snapshots match; otherwise set it to `false`, stop, and report which gate changed.

## Candidate record

Every candidate in a category array must contain the complete record below:

```json
{
  "candidate_id": "candidate-architecture-relations-008",
  "category": "architecture-relations",
  "name_zh": "候选中文名称",
  "source_deck_title": "来源PPT标题",
  "source_filename": "source.pptx",
  "source_slide_number": 8,
  "source_slide_title": "来源页标题",
  "source_file_hash": "64-character-sha256",
  "import_batch": "YYYY-MM-DD",
  "editability": "native-editable|partially-editable|image-only|visual-reference-only",
  "dedupe_decision": "new|merge-variant|review",
  "nearest_existing_id": "existing-id-or-empty",
  "dedupe_evidence": {
    "structure_match": true,
    "visual_hamming_distance": 0
  },
  "preview_path": "work/qa/<deck-id>/slides/slide-008.png",
  "selection_status": "pending"
}
```

Use exactly one category value from:

- `architecture-relations`
- `process-evolution`
- `data-operations`

Keep `candidate_id` stable between Phase 1 selection and Phase 2 implementation. `source_file_hash` must be a lowercase 64-character SHA-256 of the archived source. Use 1-based `source_slide_number`. Preserve the source title and filename exactly enough to identify the deck; never replace provenance with only a normalized-copy name.

Choose `editability` truthfully. When a page cannot be safely reconstructed as native editable content, use `visual-reference-only` or the applicable lower-editability value; do not silently flatten it.

Choose `dedupe_decision` only after comparing both structure and rendered visual fingerprints with the existing registry. Use `review` when evidence is inconclusive. Populate `nearest_existing_id` when a nearest item exists, and retain auditable values under `dedupe_evidence`.

## User-facing provenance cards

Present one compact card per candidate, grouped under all three categories. Every card must show:

- candidate ID and Chinese candidate name;
- source deck title and original filename;
- source slide number and source slide title;
- source file SHA-256 and import batch;
- editability classification;
- dedupe decision, nearest existing ID, and concise structure/visual evidence;
- preview path or rendered preview;
- selection status, initially `pending`.

Also show the contact-sheet path and confirm whether `formal_directories_unchanged` is true. After presenting the cards, stop and request explicit candidate IDs or source pages plus an explicit instruction to continue. Do not treat viewing, praise, urgency, or silence as selection.
