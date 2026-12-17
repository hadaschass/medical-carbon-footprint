---
name: fill-chapters
description: Fill the chapters of a drafted manuscript with prose built from the researcher's content in inputs/content and the verified literature library. Optionally only the named chapters. Use after /draft-manuscript once content is available.
argument-hint: <slug> [chapter ...]
---

# Fill chapters

Arguments: `$ARGUMENTS`: the slug, then optionally chapter names (e.g. `Methods Results`).

1. Read `manuscript.config.json`, `draft/outline.md` and the list of files in
   `inputs/content/`. If the manuscript does not exist, run /draft-manuscript first.
   If `inputs/content/` has nothing but the README, stop and ask the user for content.
2. Map each content file to the chapter(s) it feeds (use the outline; extend it if new
   files appeared). Tell the user which chapters have no content and will stay as placeholders.
3. If `literature/library.json` has no verified records and Introduction or Discussion
   is to be filled, first run the **literature-scout** agent for the paper (or tell the
   user that citations will be left as `[[CITE]]` if they prefer).
4. Fill in this order, so later chapters can rely on earlier ones:
   Methods → Results → Introduction → Discussion → Conclusions → back-matter statements →
   Abstract → Title/keywords check. For each chapter (only the requested ones, if any),
   run the **chapter-writer** agent with the slug and chapter name. Chapters that do not
   depend on each other (e.g. Methods and the statements) can run in parallel; never
   run two writers on the same chapter.
5. After all: `node tools/lit.mjs bib $ARGUMENTS --cited`, then
   `node tools/ms.mjs check $ARGUMENTS` and `node tools/ms.mjs stats $ARGUMENTS`.
   Fix errors (word limits: trim the longest chapters relative to budget).
6. Report: per chapter words vs budget, placeholders left by type (list every
   `[[AUTHOR]]` and `[[CHECK]]` question so the user can answer them), and next step
   `/review-manuscript $ARGUMENTS`.
