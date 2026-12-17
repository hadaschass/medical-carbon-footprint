# Manuscript review report

- **Manuscript:** {title}
- **Venue:** {venue} ({article type})
- **Manuscript version reviewed:** {file}, {date}, {git commit if any}
- **Literature basis:** {n} verified references, searched {date range} in {databases}; queries in `literature/searches/`

## 1. Summary assessment

{3-6 sentences: what the paper does, its main strength, the most important
problems, and overall readiness for submission to this venue.}

**Readiness:** Ready · Minor revision · Major revision · Not ready
<!-- keep one -->

## 2. Priority fixes

The fixes that matter most, across chapters, in the order to do them.

| # | Severity | Chapter | Fix |
|---|---|---|---|
| 1 | Critical | ... | ... |

Severity: **Critical** (blocks submission or acceptance: missing required
element, unsupported main claim, wrong numbers, failed reference) · **Major**
(a reviewer would likely require it) · **Minor** (clarity, style, small
gaps) · **Suggestion** (optional improvement).

## 3. Compliance with the venue

Output of `node tools/ms.mjs check`, plus items from the instructions the
tool cannot check (abstract structure, mandatory statements, anonymisation,
reporting guideline items).

| Requirement | Status | Note |
|---|---|---|
| Word limit | ✅ / ⚠️ / ❌ | |

## 4. Chapter-by-chapter review

### 4.x {Chapter title}

**Role of this chapter:** {one line}
**Assessment:** {2-4 sentences}

| ID | Severity | Location | Issue | Suggested fix | Evidence / literature |
|---|---|---|---|---|---|
| {CH}-1 | Major | ¶2, "…quoted text…" | ... | Concrete rewrite or action. | [@key] (DOI) — why it matters |

**Missing state of the art:** recent work this chapter should engage with,
each with a one-line reason and its library key.

## 5. Position against the state of the art

{How the contribution compares with the most relevant recent work: what is
genuinely new, what is already done, which comparisons a reviewer will ask
for. Each claim cites library keys.}

## 6. References

- Cited in manuscript: {n} · in library: {n} · verified: {n} · failed: {list}
- Outdated or weak citations and suggested replacements.
- Suggested additions (verified), with the chapter they belong to.

## 7. Open items for the authors

Things only the authors can supply (`[[AUTHOR: ...]]` items, data, approvals).

---
*Every reference cited in this report is in `literature/library.json` and was
checked against Crossref, PubMed or arXiv on {date}. The review is a
draft for the authors' judgment; it does not replace peer review.*
