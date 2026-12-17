import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  countWords, findPlaceholders, findCitations, parseChapters, checkProject, countFloats,
} from '../tools/lib/manuscript.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MD = `---
title: Test
---
# A test paper

## Abstract
Gloves matter a lot here.

## Introduction
Healthcare emits carbon [@smith2023carbon; @doe2021life]. Email me at a@b.org.
[[CITE: gowns are worse]]

## Methods
We used \`@notakey\` code. [[AUTHOR: ethics number]]

### Data
Table 1 shows data. See Figure 1 and Fig. 2.

## Results
Results here [[TODO: write results]] and @smith2023carbon said so.

## References
`;

test('countWords ignores markup, citations and placeholders', () => {
  assert.equal(countWords('Hello **world** [@a; @b] [[TODO: lots of words here]] ![x](y.png)'), 2);
  assert.equal(countWords('\\section{Intro} Some \\textbf{bold} text \\cite{a}.', 'latex'), 4);
});

test('findPlaceholders and findCitations', () => {
  const ph = findPlaceholders(MD);
  assert.deepEqual(ph.map((p) => p.type), ['CITE', 'AUTHOR', 'TODO']);
  assert.equal(ph[1].text, 'ethics number');
  assert.deepEqual(findCitations(MD), ['smith2023carbon', 'doe2021life', 'smith2023carbon']);
  assert.deepEqual(findCitations('as \\citep[p.~3]{a, b} and \\cite{c}', 'latex'), ['a', 'b', 'c']);
});

test('parseChapters splits at the repeated heading level, keeping subsections inside', () => {
  const ch = parseChapters(MD);
  assert.deepEqual(ch.map((c) => c.title), ['Front matter', 'Abstract', 'Introduction', 'Methods', 'Results', 'References']);
  const methods = ch.find((c) => c.title === 'Methods');
  assert.match(methods.text, /### Data/);
  assert.equal(methods.placeholders[0].type, 'AUTHOR');
  assert.equal(ch.find((c) => c.title === 'Abstract').words, 5);
});

test('parseChapters handles LaTeX sections and the abstract environment', () => {
  const tex = '\\documentclass{article}\n\\begin{document}\n\\begin{abstract}\nShort abstract.\n\\end{abstract}\n\\section{Introduction}\nText \\cite{k1}.\n\\section{Methods}\nMore.\n\\bibliography{refs}\n\\end{document}\n';
  const ch = parseChapters(tex, 'latex');
  assert.deepEqual(ch.map((c) => c.title), ['Front matter', 'Abstract', 'Introduction', 'Methods', 'References']);
  assert.deepEqual(ch[2].citations, ['k1']);
});

test('countFloats counts distinct figure and table numbers', () => {
  assert.deepEqual(countFloats(MD), { figures: 2, tables: 1 });
});

function makeProject(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-'));
  fs.mkdirSync(path.join(dir, 'draft'));
  fs.mkdirSync(path.join(dir, 'literature'));
  fs.writeFileSync(path.join(dir, 'draft', 'manuscript.md'), MD);
  fs.writeFileSync(path.join(dir, 'manuscript.config.json'), JSON.stringify({
    manuscriptFile: 'draft/manuscript.md',
    requiredSections: ['Abstract', 'Introduction', 'Methods', 'Results', 'Discussion'],
    limits: { totalWords: 100, abstractWords: 3, references: 5, figures: 1 },
    ...overrides,
  }));
  fs.writeFileSync(path.join(dir, 'literature', 'library.json'), JSON.stringify({
    records: [
      { key: 'smith2023carbon', title: 'x', verification: { status: 'verified' } },
      { key: 'unused2020', title: 'y' },
    ],
  }));
  return dir;
}

test('checkProject reports limits, missing sections, unknown citations and placeholders', () => {
  const res = checkProject(makeProject());
  const all = res.errors.join('\n');
  assert.match(all, /Required section missing: Discussion/);
  assert.match(all, /Abstract is 5 words, limit 3/);
  assert.match(all, /not in literature\/library.json: doe2021life/);
  assert.match(all, /2 figures, limit 1/);
  assert.doesNotMatch(all, /Main text/);
  assert.match(res.warnings.join('\n'), /Open placeholders: 1 CITE, 1 AUTHOR, 1 TODO/);
  assert.match(res.info.join('\n'), /1 library entries are not cited/);
});

test('ms.mjs check exits 1 on errors; ms.mjs split writes chapter files', () => {
  const dir = makeProject();
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'ms.mjs'), 'check', dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /ERROR {4}Required section missing: Discussion/);
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'ms.mjs'), 'split', dir]);
  const files = fs.readdirSync(path.join(dir, 'draft', 'chapters'));
  assert.deepEqual(files, ['00-front-matter.md', '01-abstract.md', '02-introduction.md', '03-methods.md', '04-results.md', '05-references.md']);
});

test('the project scaffold is a valid project', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', 'project', 'manuscript.config.json'), 'utf8'));
  assert.equal(cfg.manuscriptFile, 'draft/manuscript.md');
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', 'project', 'literature', 'library.json'), 'utf8'));
  assert.deepEqual(lib.records, []);
});

test('lit.mjs add and bib work offline on a saved search', () => {
  const dir = makeProject();
  const results = path.join(dir, 'search.json');
  fs.writeFileSync(results, JSON.stringify({ query: 'q', results: [
    { key: 'doe2021life', doi: '10.1000/xyz', title: 'Life cycle of gowns', authors: ['Cy Doe'], year: 2021, venue: 'LCA J', sources: ['crossref'] },
    { key: 'smith2023carbon', doi: '10.1000/abc', title: 'Other paper same key', authors: ['Ada Smith'], year: 2023, sources: ['crossref'] },
  ] }));
  const lit = path.join(ROOT, 'tools', 'lit.mjs');
  const out = execFileSync(process.execPath, [lit, 'add', dir, results, '--pick', '1,2', '--tag', 'Introduction'], { encoding: 'utf8' });
  assert.match(out, /added doe2021life/);
  assert.match(out, /added smith2023other/);
  const lib = JSON.parse(fs.readFileSync(path.join(dir, 'literature', 'library.json'), 'utf8'));
  assert.equal(lib.records.length, 4);
  assert.deepEqual(lib.records[2].tags, ['Introduction']);
  execFileSync(process.execPath, [lit, 'bib', dir, '--cited']);
  const bib = fs.readFileSync(path.join(dir, 'literature', 'references.bib'), 'utf8');
  assert.match(bib, /@article\{smith2023carbon,/);
  assert.match(bib, /@article\{doe2021life,/);
  assert.doesNotMatch(bib, /smith2023other/);
});
