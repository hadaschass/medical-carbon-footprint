---
name: new-manuscript
description: Start a new manuscript project in projects/<slug> from the scaffold, and collect the venue instructions, template, focus and content from the researcher. Use when the user wants to begin a new paper.
argument-hint: <slug> ["working title"]
---

# New manuscript

Arguments: `$ARGUMENTS` (a slug like `glove-lca-2027`, optionally a title).

1. If no slug was given, derive one from the title or ask for it. Run
   `node tools/ms.mjs new <slug> --title "<title>"`.
2. Collect the four inputs. For each, if the user attached or pasted it, or gave a
   path or URL, put it in place; otherwise tell them exactly where to put it:
   - venue instructions → `projects/<slug>/inputs/instructions.md` (paste text; if a URL,
     fetch it and save the relevant parts with the URL and date)
   - template → `projects/<slug>/inputs/template/`
   - focus → `projects/<slug>/inputs/focus.md` (if the user describes the focus in chat,
     fill the form with their words and show it to them for confirmation)
   - content → `projects/<slug>/inputs/content/`
   Writing into `inputs/` is allowed only here, and only with material the user gave.
3. Set `venue.name`, `venue.type` (journal | conference) and `format` in
   `manuscript.config.json` if known.
4. Finish with a short checklist of what is present / missing and the next command:
   `/draft-manuscript <slug>`.
