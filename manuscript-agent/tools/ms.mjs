#!/usr/bin/env node
// Manuscript tool: scaffold projects, show structure, split into chapters, check compliance.
//
//   node tools/ms.mjs new <slug> [--title "..."]
//   node tools/ms.mjs stats <project|file>
//   node tools/ms.mjs split <project>          writes draft/chapters/NN-<name>.md|tex
//   node tools/ms.mjs check <project> [--json]  exit 1 if any error

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, resolveProject, fail, ROOT } from './lib/cli.mjs';
import { parseChapters, detectFormat, checkProject, loadProject, slugify } from './lib/manuscript.mjs';

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

function cmdNew(slug, opts) {
  if (!slug || slugify(slug) !== slug) throw new Error(`Slug must be lowercase letters, digits and dashes, e.g. "${slugify(slug || 'my-paper')}"`);
  const dst = path.join(ROOT, 'projects', slug);
  if (fs.existsSync(dst)) throw new Error(`projects/${slug} already exists`);
  copyDir(path.join(ROOT, 'templates', 'project'), dst);
  const cfgFile = path.join(dst, 'manuscript.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  if (opts.title) cfg.title = opts.title;
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`Created projects/${slug}/`);
  console.log('Next: put the venue instructions, template, focus and your content into its inputs/ folder,');
  console.log('fill in manuscript.config.json, then run /draft-manuscript ' + slug);
}

function loadText(arg) {
  if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
    const text = fs.readFileSync(arg, 'utf8');
    return { file: arg, text, format: detectFormat(arg, text) };
  }
  const { config, file } = loadProject(resolveProject(arg));
  if (!fs.existsSync(file)) throw new Error(`Manuscript not found: ${file}`);
  const text = fs.readFileSync(file, 'utf8');
  return { file, text, format: config.format || detectFormat(file, text) };
}

function cmdStats(arg) {
  const { file, text, format } = loadText(arg);
  const chapters = parseChapters(text, format);
  console.log(`${path.relative(process.cwd(), file)} (${format})\n`);
  console.log('line  words  cites  open  chapter');
  for (const c of chapters) {
    console.log(`${String(c.startLine).padStart(4)}  ${String(c.words).padStart(5)}  ${String(new Set(c.citations).size).padStart(5)}  ${String(c.placeholders.length).padStart(4)}  ${c.title}`);
  }
}

function cmdSplit(arg) {
  const dir = resolveProject(arg);
  const { file, text, format } = loadText(dir);
  const out = path.join(dir, 'draft', 'chapters');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const ext = format === 'latex' ? 'tex' : 'md';
  parseChapters(text, format).forEach((c, i) => {
    const name = `${String(i).padStart(2, '0')}-${slugify(c.title)}.${ext}`;
    fs.writeFileSync(path.join(out, name), c.text.trimEnd() + '\n');
    console.log(`${path.relative(dir, path.join(out, name))}  (${c.words} words, from line ${c.startLine} of ${path.basename(file)})`);
  });
}

function cmdCheck(arg, opts) {
  const res = checkProject(resolveProject(arg));
  if (opts.json) {
    const { chapters, ...rest } = res;
    console.log(JSON.stringify({ ...rest, chapters: chapters.map(({ text, ...c }) => c) }, null, 2));
  } else {
    for (const e of res.errors) console.log(`ERROR    ${e}`);
    for (const w of res.warnings) console.log(`WARNING  ${w}`);
    for (const i of res.info) console.log(`info     ${i}`);
    console.log(res.errors.length ? `\n${res.errors.length} error(s).` : '\nNo errors.');
  }
  process.exitCode = res.errors.length ? 1 : 0;
}

try {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const [cmd, arg] = pos;
  if (cmd === 'new') cmdNew(arg, opts);
  else if (cmd === 'stats') cmdStats(arg);
  else if (cmd === 'split') cmdSplit(arg);
  else if (cmd === 'check') cmdCheck(arg, opts);
  else {
    console.log('usage: node tools/ms.mjs <new|stats|split|check> <project> [options]');
    process.exitCode = cmd ? 2 : 0;
  }
} catch (e) { fail(e); }
