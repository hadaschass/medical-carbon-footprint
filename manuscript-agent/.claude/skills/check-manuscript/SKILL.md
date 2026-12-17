---
name: check-manuscript
description: Quick compliance check of a manuscript in this workplace (word/abstract/reference/figure limits, required sections, open placeholders, citation keys and their verification). Use when the user asks for a status, word count, or check.
argument-hint: <slug>
---

# Check manuscript

Run `node tools/ms.mjs check $ARGUMENTS` and `node tools/ms.mjs stats $ARGUMENTS`.
Report errors first, then warnings, then the per-chapter table (words, citations,
open placeholders). For each error, say the fix in one line. List open
`[[AUTHOR]]` / `[[CHECK]]` placeholders with their line numbers
(`grep -n "\[\[\(AUTHOR\|CHECK\)" <manuscript file>`).
