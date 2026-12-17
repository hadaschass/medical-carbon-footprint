# Inputs

Everything the agent may rely on lives in this folder. It never invents
facts, results or references that are not here or in `../literature/`.

| Path | What to put there |
|---|---|
| `instructions.md` | The venue's author guidelines: paste them, or the parts that matter (length, structure, abstract format, citation style, figures, ethics statements, reporting guideline). Add the URL. |
| `template/` | The venue's template, as given: `.tex` + `.cls`/`.bst`, `.docx`, or `.md`. If there is none, leave it empty and the agent follows `instructions.md`. |
| `focus.md` | What this paper is about: research question, contributions, audience, key message. |
| `content/` | Your material: notes, methods, results, tables (CSV), figure files and captions, earlier drafts, reviewer comments. Name files after the chapter they belong to when you can (`methods.md`, `results-table1.csv`). |

Then fill in `../manuscript.config.json` (word limits, required sections,
format) from the instructions, or let `/draft-manuscript` do it for you.
