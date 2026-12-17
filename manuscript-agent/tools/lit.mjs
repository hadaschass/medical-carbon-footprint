#!/usr/bin/env node
// Literature tool: search scholarly databases, keep a per-project library of
// real, verified references, and export BibTeX.
//
//   node tools/lit.mjs search "<query>" [--from 2021] [--limit 25]
//        [--sources openalex,crossref,pubmed,semanticscholar,arxiv] [--out file.json]
//   node tools/lit.mjs add <project> <results.json> --pick 1,4,7 [--tag "Introduction"]
//   node tools/lit.mjs verify <project>           exit 1 if any record fails
//   node tools/lit.mjs list <project> [--tag X]
//   node tools/lit.mjs bib <project> [--cited] [--out refs.bib]
//
// Environment (optional): OPENALEX_MAILTO, NCBI_API_KEY, S2_API_KEY.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, resolveProject, fail } from './lib/cli.mjs';
import { search, verifyRecord, makeKey, toBibtex, normalizeDoi, normalizeTitle, SOURCES } from './lib/literature.mjs';
import { loadProject, parseChapters, detectFormat } from './lib/manuscript.mjs';

const short = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

function libPath(dir) { return path.join(dir, 'literature', 'library.json'); }

function saveLibrary(dir, lib) {
  fs.mkdirSync(path.dirname(libPath(dir)), { recursive: true });
  fs.writeFileSync(libPath(dir), JSON.stringify(lib, null, 2) + '\n');
}

function printList(records) {
  records.forEach((r, i) => {
    const id = r.doi ? `doi:${r.doi}` : r.arxiv ? `arXiv:${r.arxiv}` : r.pmid ? `PMID:${r.pmid}` : 'no id';
    const v = r.verification ? ` [${r.verification.status}]` : '';
    console.log(`${String(i + 1).padStart(3)}. ${r.key}  ${r.year || '----'}  cites:${r.citations ?? '?'}  ${short(r.venue, 40)}${v}`);
    console.log(`     ${short(r.title, 110)}`);
    console.log(`     ${id}  (${(r.sources || []).join(', ')})`);
  });
}

async function cmdSearch(query, opts) {
  if (!query) throw new Error('give a query in quotes');
  const sources = opts.sources ? String(opts.sources).split(',') : ['openalex', 'crossref', 'pubmed'];
  const bad = sources.filter((s) => !SOURCES.includes(s));
  if (bad.length) throw new Error(`unknown source(s): ${bad.join(', ')}; choose from ${SOURCES.join(', ')}`);
  const res = await search(query, { sources, from: opts.from ? Number(opts.from) : null, limit: Number(opts.limit || 25) });
  for (const e of res.errors) console.error(`warning: ${e}`);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(opts.out, JSON.stringify(res, null, 2) + '\n');
  }
  console.log(`${res.results.length} results for "${query}"${res.from ? ` since ${res.from}` : ''}${opts.out ? ` → ${opts.out}` : ''}\n`);
  printList(res.results);
  if (!res.results.length && res.errors.length === sources.length) process.exitCode = 3;
}

function cmdAdd(project, file, opts) {
  const dir = resolveProject(project);
  const res = JSON.parse(fs.readFileSync(file, 'utf8'));
  const results = res.results || res;
  const picks = String(opts.pick || '').split(',').map((s) => parseInt(s, 10)).filter(Number.isFinite);
  if (!picks.length) throw new Error('--pick 1,3,5 (numbers from the search listing)');
  const lib = loadProject(dir).library;
  lib.records = lib.records || [];
  const taken = new Set(lib.records.map((r) => r.key));
  for (const n of picks) {
    const r = results[n - 1];
    if (!r) { console.error(`warning: no result #${n}`); continue; }
    const dup = lib.records.find((x) => (r.doi && normalizeDoi(x.doi) === r.doi) || normalizeTitle(x.title) === normalizeTitle(r.title));
    const tag = opts.tag ? String(opts.tag) : null;
    if (dup) {
      if (tag && !(dup.tags || []).includes(tag)) dup.tags = [...(dup.tags || []), tag];
      console.log(`already in library: ${dup.key}`);
      continue;
    }
    const { score, ...rec } = r;
    rec.key = taken.has(rec.key) || !rec.key ? makeKey(rec, taken) : (taken.add(rec.key), rec.key);
    rec.tags = tag ? [tag] : [];
    rec.foundBy = res.query || null;
    rec.added = new Date().toISOString().slice(0, 10);
    lib.records.push(rec);
    console.log(`added ${rec.key}: ${short(rec.title, 90)}`);
  }
  saveLibrary(dir, lib);
}

async function cmdVerify(project) {
  const dir = resolveProject(project);
  const lib = loadProject(dir).library;
  let bad = 0;
  for (const r of lib.records || []) {
    const v = await verifyRecord(r);
    r.verification = { status: v.status, note: v.note, checked: new Date().toISOString().slice(0, 10) };
    if (v.status === 'verified' && v.registered) {
      for (const f of ['year', 'venue']) if (!r[f] && v.registered[f]) r[f] = v.registered[f];
      if ((v.registered.authors || []).length > (r.authors || []).length) r.authors = v.registered.authors;
    }
    if (v.status === 'mismatch' || v.status === 'not_found') bad++;
    console.log(`${v.status.padEnd(12)} ${r.key}  ${v.note}`);
  }
  saveLibrary(dir, lib);
  console.log(`\n${(lib.records || []).length} checked, ${bad} failed.`);
  process.exitCode = bad ? 1 : 0;
}

function cmdList(project, opts) {
  const lib = loadProject(resolveProject(project)).library;
  const recs = (lib.records || []).filter((r) => !opts.tag || (r.tags || []).includes(opts.tag));
  printList(recs);
}

function cmdBib(project, opts) {
  const dir = resolveProject(project);
  const { library, file, config } = loadProject(dir);
  let recs = library.records || [];
  if (opts.cited) {
    const text = fs.readFileSync(file, 'utf8');
    const keys = new Set(parseChapters(text, config.format || detectFormat(file, text)).flatMap((c) => c.citations));
    recs = recs.filter((r) => keys.has(r.key));
  }
  const out = opts.out ? path.resolve(opts.out) : path.join(dir, 'literature', 'references.bib');
  fs.writeFileSync(out, toBibtex(recs));
  console.log(`${recs.length} entries → ${path.relative(process.cwd(), out)}`);
}

try {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const [cmd, a, b] = pos;
  if (cmd === 'search') await cmdSearch(a, opts);
  else if (cmd === 'add') cmdAdd(a, b, opts);
  else if (cmd === 'verify') await cmdVerify(a);
  else if (cmd === 'list') cmdList(a, opts);
  else if (cmd === 'bib') cmdBib(a, opts);
  else {
    console.log('usage: node tools/lit.mjs <search|add|verify|list|bib> ... (see header of tools/lit.mjs)');
    process.exitCode = cmd ? 2 : 0;
  }
} catch (e) { fail(e); }
