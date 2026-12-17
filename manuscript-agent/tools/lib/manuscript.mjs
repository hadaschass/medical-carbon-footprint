// Parse a manuscript (Markdown or LaTeX) into chapters and check it against
// the venue limits in manuscript.config.json and the verified literature library.

import fs from 'node:fs';
import path from 'node:path';

export const PLACEHOLDER_RE = /\[\[(TODO|AUTHOR|CITE|CHECK)(?::\s*([^\]]*))?\]\]/g;

const DEFAULT_EXCLUDED = [
  'abstract', 'references', 'bibliography', 'acknowledgements', 'acknowledgments', 'funding',
  'declarations', 'conflicts of interest', 'competing interests', 'data availability',
  'author contributions', 'keywords', 'highlights', 'supplementary material', 'appendix',
];

const SYNONYMS = {
  methods: ['methods', 'materials and methods', 'methodology', 'method'],
  conclusions: ['conclusions', 'conclusion', 'concluding remarks'],
  'related work': ['related work', 'background', 'literature review', 'state of the art'],
  results: ['results', 'findings', 'results and discussion', 'experiments', 'evaluation'],
  discussion: ['discussion', 'results and discussion'],
};

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
}

function normName(s) {
  return String(s).toLowerCase().replace(/^\s*(\d+(\.\d+)*|[ivx]+)[.)]?\s+/i, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function detectFormat(file, text) {
  if (/\.tex$/i.test(file)) return 'latex';
  if (/\\section\{/.test(text) && !/^#{1,6}\s/m.test(text)) return 'latex';
  return 'markdown';
}

/** Words of prose: markup, citations, comments and placeholders removed. */
export function countWords(text, format = 'markdown') {
  let t = String(text);
  if (format === 'latex') {
    t = t.replace(/(^|[^\\])%.*$/gm, '$1')
      .replace(/\\begin\{(figure|table|equation|align)\*?\}[\s\S]*?\\end\{\1\*?\}/g, ' ')
      .replace(/\\(cite\w*|ref|eqref|label|includegraphics)\*?(\[[^\]]*\])*\{[^}]*\}/g, ' ')
      .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')
      .replace(/\$[^$]*\$/g, ' ')
      .replace(/[{}]/g, ' ');
  } else {
    t = t.replace(/```[\s\S]*?```/g, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[[^\]]*@[^\]]*\]/g, ' ')
      .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, ' ')
      .replace(/^#{1,6}\s.*$/gm, ' ')
      .replace(/[*_`>#|]/g, ' ');
  }
  t = t.replace(PLACEHOLDER_RE, ' ');
  return (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;
}

export function findPlaceholders(text) {
  const out = [];
  const lines = String(text).split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(PLACEHOLDER_RE)) out.push({ type: m[1], text: (m[2] || '').trim(), line: i + 1 });
  });
  return out;
}

export function findCitations(text, format = 'markdown') {
  const keys = [];
  if (format === 'latex') {
    for (const m of String(text).matchAll(/\\(?:cite|citep|citet|parencite|textcite|autocite)\w*\*?(?:\[[^\]]*\])*\{([^}]+)\}/g)) {
      keys.push(...m[1].split(',').map((k) => k.trim()).filter(Boolean));
    }
  } else {
    const noCode = String(text).replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    for (const m of noCode.matchAll(/(?:^|[\s[;(-])-?@([A-Za-z0-9_][\w:.#$%&+?<>~/-]*)/g)) {
      keys.push(m[1].replace(/[.:,;]+$/, ''));
    }
  }
  return keys;
}

function stripFrontMatter(text) {
  return text.replace(/^---\n[\s\S]*?\n---\n/, (m) => '\n'.repeat(m.split('\n').length - 1));
}

/**
 * Split into chapters. Markdown: the shallowest heading level used more than
 * once (so a single "# Title" is not a chapter). LaTeX: \section plus the
 * abstract environment. Text before the first chapter is the "Front matter".
 */
export function parseChapters(text, format = 'markdown') {
  const src = format === 'markdown' ? stripFrontMatter(String(text)) : String(text);
  const lines = src.split('\n');
  const heads = [];
  if (format === 'latex') {
    lines.forEach((l, i) => {
      const s = l.match(/^\s*\\section\*?\{(.+?)\}\s*$/);
      if (s) heads.push({ line: i, title: s[1] });
      if (/\\begin\{abstract\}/.test(l)) heads.push({ line: i, title: 'Abstract' });
      if (/\\(bibliography|printbibliography)\b/.test(l)) heads.push({ line: i, title: 'References' });
    });
  } else {
    let inCode = false;
    const all = [];
    lines.forEach((l, i) => {
      if (/^```/.test(l)) inCode = !inCode;
      const m = !inCode && l.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m) all.push({ line: i, level: m[1].length, title: m[2].trim() });
    });
    const counts = {};
    for (const h of all) counts[h.level] = (counts[h.level] || 0) + 1;
    const level = Object.keys(counts).map(Number).sort((a, b) => a - b).find((lv) => counts[lv] > 1)
      ?? (all[0] && all[0].level);
    for (const h of all) if (h.level === level) heads.push(h);
  }
  heads.sort((a, b) => a.line - b.line);
  const chapters = [];
  const pre = lines.slice(0, heads.length ? heads[0].line : lines.length).join('\n');
  if (pre.trim()) chapters.push({ title: 'Front matter', startLine: 1, text: pre });
  heads.forEach((h, idx) => {
    const end = idx + 1 < heads.length ? heads[idx + 1].line : lines.length;
    chapters.push({ title: h.title, startLine: h.line + 1, text: lines.slice(h.line, end).join('\n') });
  });
  for (const c of chapters) {
    c.words = countWords(format === 'latex' ? c.text : c.text.replace(/^#{1,6}\s.*$/m, ''), format);
    c.placeholders = findPlaceholders(c.text).map((p) => ({ ...p, line: p.line + c.startLine - 1 }));
    c.citations = findCitations(c.text, format);
  }
  return chapters;
}

export function countFloats(text) {
  const figs = new Set();
  const tabs = new Set();
  for (const m of String(text).matchAll(/\b(Fig(?:ure)?s?\.?|Tables?)\s+(\d+)/gi)) {
    (/^t/i.test(m[1]) ? tabs : figs).add(m[2]);
  }
  for (const m of String(text).matchAll(/\\begin\{(figure|table)\*?\}/g)) (m[1] === 'figure' ? figs : tabs).add(`env${figs.size + tabs.size}`);
  return { figures: figs.size, tables: tabs.size };
}

function matchesSection(required, titles) {
  const want = normName(required);
  const options = SYNONYMS[want] || [want];
  return titles.some((t) => options.some((o) => normName(t) === o || normName(t).startsWith(o + ' ')));
}

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw new Error(`${file}: ${e.message}`);
  }
}

export function loadProject(dir) {
  const config = readJson(path.join(dir, 'manuscript.config.json'));
  const file = path.join(dir, config.manuscriptFile || 'draft/manuscript.md');
  const library = readJson(path.join(dir, 'literature', 'library.json'), { records: [] });
  return { dir, config, file, library };
}

/** All checks for a project. Returns { errors, warnings, info, chapters }. */
export function checkProject(dir) {
  const { config, file, library } = loadProject(dir);
  const errors = [];
  const warnings = [];
  const info = [];
  if (!fs.existsSync(file)) {
    errors.push(`Manuscript not found: ${path.relative(dir, file)} (run /draft-manuscript first)`);
    return { errors, warnings, info, chapters: [] };
  }
  const text = fs.readFileSync(file, 'utf8');
  const format = config.format || detectFormat(file, text);
  const chapters = parseChapters(text, format);
  const limits = config.limits || {};
  const titles = chapters.map((c) => c.title);
  const excluded = new Set([...(config.countExcluded || DEFAULT_EXCLUDED)].map(normName));
  excluded.add('front matter');

  for (const req of config.requiredSections || []) {
    if (!matchesSection(req, titles)) errors.push(`Required section missing: ${req}`);
  }

  const body = chapters.filter((c) => !excluded.has(normName(c.title)));
  const total = body.reduce((s, c) => s + c.words, 0);
  info.push(`Main text: ${total} words${limits.totalWords ? ` (limit ${limits.totalWords})` : ''}`);
  if (limits.totalWords) {
    if (total > limits.totalWords) errors.push(`Main text is ${total} words, over the ${limits.totalWords}-word limit by ${total - limits.totalWords}`);
    else if (total > 0.95 * limits.totalWords) warnings.push(`Main text is ${total} words, within 5% of the ${limits.totalWords}-word limit`);
  }
  const abstract = chapters.find((c) => normName(c.title) === 'abstract');
  if (limits.abstractWords && abstract && abstract.words > limits.abstractWords) {
    errors.push(`Abstract is ${abstract.words} words, limit ${limits.abstractWords}`);
  }
  for (const [name, max] of Object.entries(limits.sections || {})) {
    const c = chapters.find((ch) => matchesSection(name, [ch.title]));
    if (c && c.words > max) errors.push(`${c.title} is ${c.words} words, limit ${max}`);
  }

  const floats = countFloats(text);
  if (limits.figures != null && floats.figures > limits.figures) errors.push(`${floats.figures} figures, limit ${limits.figures}`);
  if (limits.tables != null && floats.tables > limits.tables) errors.push(`${floats.tables} tables, limit ${limits.tables}`);

  const ph = chapters.flatMap((c) => c.placeholders);
  const byType = {};
  for (const p of ph) byType[p.type] = (byType[p.type] || 0) + 1;
  if (ph.length) warnings.push(`Open placeholders: ${Object.entries(byType).map(([k, v]) => `${v} ${k}`).join(', ')}`);

  const records = library.records || [];
  const byKey = new Map(records.map((r) => [r.key, r]));
  const cited = [...new Set(chapters.flatMap((c) => c.citations))];
  const missing = cited.filter((k) => !byKey.has(k));
  if (missing.length) errors.push(`Cited but not in literature/library.json: ${missing.join(', ')}`);
  for (const k of cited) {
    const r = byKey.get(k);
    if (!r) continue;
    const st = r.verification && r.verification.status;
    if (st === 'mismatch' || st === 'not_found') errors.push(`Cited reference failed verification: ${k} (${r.verification.note})`);
    else if (st !== 'verified') warnings.push(`Cited reference not yet verified: ${k} (run: node tools/lit.mjs verify ${path.basename(dir)})`);
  }
  info.push(`References cited: ${cited.length}${limits.references ? ` (limit ${limits.references})` : ''}`);
  if (limits.references && cited.length > limits.references) errors.push(`${cited.length} references cited, limit ${limits.references}`);
  const uncited = records.filter((r) => !cited.includes(r.key)).length;
  if (uncited) info.push(`${uncited} library entries are not cited (fine; the library also feeds the review)`);

  return { errors, warnings, info, chapters, format };
}
