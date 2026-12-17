---
name: lit-search
description: Search scholarly databases for state-of-the-art literature on a manuscript or a topic, screen it, verify it, and add it to the project's literature library. Use when the user asks for literature, references, related work, or to update the state of the art.
argument-hint: <slug> [topic or chapter]
---

# Literature search

Arguments: `$ARGUMENTS`: the slug, optionally a topic or chapter to focus on.

Run the **literature-scout** agent with the slug and, if given, the topic/chapter.
Then show the user: queries run, records added per topic (key, year, title, venue),
verification results, and the 5-10 papers the manuscript must engage with, from
`literature/screening.md`. Point out topics where little recent work was found.

To add a specific paper the user names: find its DOI / PMID / arXiv id, search for it
with `node tools/lit.mjs search "<title>" --out <file>`, add the matching result
with `--pick`, and run `node tools/lit.mjs verify <slug>`.
