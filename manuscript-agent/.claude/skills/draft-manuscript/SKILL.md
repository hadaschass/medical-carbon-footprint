---
name: draft-manuscript
description: Generate the draft skeleton of a manuscript (compliance table, outline, sectioned manuscript with guidance placeholders) from the venue instructions, template and focus. Use after /new-manuscript, or to redo the structure for a different venue.
argument-hint: <slug>
---

# Draft manuscript

Project: `projects/$ARGUMENTS`.

1. Check the inputs exist and are not still the empty scaffold:
   `inputs/instructions.md` and `inputs/focus.md` must have real content. If either is
   empty, stop and tell the user what to add. A missing template is fine.
2. If `draft/manuscript.*` already has filled text (not only `[[TODO]]`s), do not
   overwrite it: copy it to `draft/archive/manuscript-<date>.<ext>` first and say so.
3. Delegate to the **manuscript-drafter** agent with the slug. Wait for it.
4. Run `node tools/ms.mjs check $ARGUMENTS` and `node tools/ms.mjs stats $ARGUMENTS`.
5. Report to the user:
   - the venue requirements found (from `draft/compliance.md`), especially limits and
     anything "not stated" they should confirm;
   - the outline: chapters with word budgets;
   - the questions for them (`[[AUTHOR]]` items);
   - next step: add content to `inputs/content/`, then `/lit-search $ARGUMENTS` and
     `/fill-chapters $ARGUMENTS`.
