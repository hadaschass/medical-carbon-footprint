# Manuscript agent workplace

A Claude Code workplace that helps researchers write papers for a journal
or conference. It does three things:

1. **Draft.** Give it the venue's author instructions, its template and the
   focus of the paper. It writes a compliance table, an outline with word
   budgets, and a manuscript skeleton in the venue's structure.
2. **Fill.** Give it your content (notes, methods, results, tables, figures).
   It writes each chapter from that content only, and logs which input each
   paragraph came from. Anything missing becomes a question for you.
3. **Review.** It searches current literature, verifies every reference,
   reviews the manuscript chapter by chapter, and writes a dated report of
   suggested fixes ranked by severity.

It never invents results or references. Every citation must be in the
project's literature library and checked against Crossref, PubMed or
arXiv. Gaps are marked, not filled with guesses.

## Start

Requires [Claude Code](https://code.claude.com) and Node.js ≥ 18 (no packages to install).

```bash
cd manuscript-agent
claude
```

Start Claude Code **inside this folder**: that is where it finds the
agents, slash commands and rules (`CLAUDE.md`, `.claude/`).

## Workflow

| Step | Command | You provide | You get |
|---|---|---|---|
| 1 | `/new-manuscript my-paper "Working title"` | instructions, template, focus, content (paste, attach, path or URL) | `projects/my-paper/` with your inputs in place |
| 2 | `/draft-manuscript my-paper` | | `draft/compliance.md`, `draft/outline.md`, `draft/manuscript.md` (or `.tex`), updated config |
| 3 | `/lit-search my-paper` | optional seed papers in `focus.md` | `literature/library.json` (verified), `screening.md` with a state-of-the-art synthesis |
| 4 | `/fill-chapters my-paper [Methods Results …]` | answers to `[[AUTHOR]]` questions | filled chapters, `draft/fill-log.md` |
| 5 | `/review-manuscript my-paper` | | `review/review-YYYY-MM-DD.md` |
| any | `/check-manuscript my-paper` | | limits, missing sections, placeholders, citation problems |

Revise and repeat steps 4-5. Ask in plain words to apply fixes from a review
("apply INT-1, MET-3 and RES-2").

A worked example is in `projects/example-glove-footprint/` (a carbon
footprint study using the calculator in this repository, written for a
fictitious journal). Try `/draft-manuscript example-glove-footprint`.

## Project layout

```
projects/<slug>/
  manuscript.config.json   venue, format (markdown | latex), limits, required sections, literature settings
  inputs/                  yours: instructions.md, template/, focus.md, content/  (the agent does not edit these)
  literature/              library.json, searches/, screening.md, references.bib
  draft/                   manuscript, outline, compliance table, fill log, chapters/ (for review)
  review/                  dated reports + per-chapter working notes
```

## Placeholders in drafts

| Marker | Meaning |
|---|---|
| `[[TODO: …]]` | what this part must still contain |
| `[[AUTHOR: …]]` | a question only you can answer |
| `[[CITE: …]]` | a claim that needs a reference not yet in the library |
| `[[CHECK: …]]` | something in your inputs looks inconsistent |

## Agents

| Agent | Role |
|---|---|
| `manuscript-drafter` | venue requirements → compliance table, outline, skeleton |
| `chapter-writer` | one chapter from your content + verified literature |
| `literature-scout` | searches, screens, verifies, synthesises the state of the art |
| `chapter-reviewer` | one chapter's findings: role, correctness, state of the art, compliance, clarity |

The slash commands coordinate them; chapter reviews run in parallel.

## Tools (usable without Claude)

```bash
node tools/ms.mjs new <slug> --title "..."      # scaffold a project
node tools/ms.mjs stats <slug>                  # words, citations, placeholders per chapter
node tools/ms.mjs check <slug>                  # venue compliance; exit 1 on errors
node tools/ms.mjs split <slug>                  # one file per chapter in draft/chapters/
node tools/lit.mjs search "query" --from 2021 --sources openalex,crossref,pubmed --out s.json
node tools/lit.mjs add <slug> s.json --pick 1,3,5 --tag Introduction
node tools/lit.mjs verify <slug>                # check every record against Crossref / PubMed / arXiv
node tools/lit.mjs list <slug> [--tag X]
node tools/lit.mjs bib <slug> [--cited]         # literature/references.bib
npm test                                        # tool tests (network mocked)
```

Literature sources: OpenAlex, Crossref, PubMed, Semantic Scholar, arXiv.
Optional environment variables: `OPENALEX_MAILTO` (polite pool),
`NCBI_API_KEY`, `S2_API_KEY`. Behind an HTTPS proxy, run Node with
`NODE_USE_ENV_PROXY=1`. If the databases are unreachable, the agent falls
back to web search and still verifies each reference before it can be cited.

## Exporting

Markdown manuscripts convert with [Pandoc](https://pandoc.org):

```bash
node tools/lit.mjs bib my-paper --cited
cd projects/my-paper
pandoc draft/manuscript.md --citeproc --bibliography literature/references.bib \
  --csl vancouver.csl --reference-doc inputs/template/template.docx -o manuscript.docx
```

LaTeX manuscripts (`"format": "latex"`) keep the venue's class and
bibliography style; build them as the template says, with
`literature/references.bib`.

## Limits

- Reviews are drafts for the authors' judgment, not a substitute for peer review or co-author reading.
- Reference verification checks that a paper exists and matches its title and year; it does not prove that the paper supports the sentence. The agents check abstracts for that, and you should read the papers you cite.
- Venue requirements are read from what you provide; check `draft/compliance.md` against the current guidelines before submitting.
- Disclose AI assistance as the venue requires.
