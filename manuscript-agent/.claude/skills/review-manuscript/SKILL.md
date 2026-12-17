---
name: review-manuscript
description: Review a manuscript chapter by chapter against the venue rules and current state-of-the-art literature and write a dated report of suggested fixes in review/. Use when the user asks to review, critique, or assess readiness of a manuscript in this workplace.
argument-hint: <slug> [chapter ...]
---

# Review manuscript

Arguments: `$ARGUMENTS`: slug, optionally chapters to limit the review to.
Today's date `<date>` = `date +%F`. The review never edits the manuscript.

1. **Snapshot.** Run `node tools/ms.mjs check <slug> --json` (save the output to
   `review/work-<date>/check.json`) and `node tools/ms.mjs split <slug>`, which writes
   one file per chapter in `draft/chapters/`. Record the git commit (`git rev-parse --short HEAD`) if any.
2. **State of the art.** Run the **literature-scout** agent for the whole manuscript:
   refresh searches from `literature.fromYear` to today, verify the library, and update
   `literature/screening.md`. The reviewers may only cite verified library records.
3. **Chapter reviews.** For each chapter file (skip "Front matter" unless it holds the
   title/abstract, and skip References), run a **chapter-reviewer** agent with the slug,
   chapter file, date and output path `review/work-<date>/<chapter-file-name>`.
   Run them in parallel (they only read the manuscript).
4. **Literature requests.** If reviewers asked for searches, run the literature-scout on
   those topics, then re-run only the affected chapter reviewers.
5. **Cross-chapter pass (you).** Read all chapter findings and check what no single
   reviewer could: abstract ↔ results numbers, aims (Introduction) ↔ conclusions,
   terminology consistency, duplicated content, overall storyline vs `draft/outline.md`,
   position of the contribution against the state of the art.
6. **Write the report** `review/review-<date>.md` (if it exists, add `-2`, …) following
   `templates/review-report.md`: summary and readiness, priority fixes (top 5-15, across
   chapters, ordered), compliance table, chapter sections (merged reviewer output),
   state-of-the-art positioning, references status, open items for the authors.
   Every reference mentioned must be a verified library key, shown with its DOI.
7. Run `node tools/lit.mjs bib <slug>` so the suggested references are exportable.
8. Tell the user: readiness verdict, counts by severity, the top 5 fixes in one line
   each, and the report path. Offer to apply chosen fixes with `/fill-chapters`
   (the fix IDs are the handles).
