// Literature search, merging, verification and BibTeX export.
// No dependencies: uses the global fetch of Node >= 18.
//
// Every record has the same shape:
// { key, doi, arxiv, pmid, title, authors: [string], year, venue, type,
//   abstract, citations, url, sources: [string], score }

const UA = 'manuscript-agent/1.0 (literature review helper)';

export const SOURCES = ['openalex', 'crossref', 'pubmed', 'semanticscholar', 'arxiv'];

// ---------- small helpers ----------

export function normalizeDoi(doi) {
  if (!doi) return null;
  const m = String(doi).trim().match(/10\.\d{4,9}\/\S+/i);
  return m ? m[0].replace(/[.,;]+$/, '').toLowerCase() : null;
}

export function normalizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Jaccard similarity of title word sets, 0..1. */
export function titleSimilarity(a, b) {
  const A = new Set(normalizeTitle(a).split(' ').filter(Boolean));
  const B = new Set(normalizeTitle(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

function stripTags(s) {
  return s ? String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null;
}

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function invertedIndexToText(idx) {
  if (!idx) return null;
  const words = [];
  for (const [word, positions] of Object.entries(idx)) for (const p of positions) words[p] = word;
  return words.filter(Boolean).join(' ') || null;
}

function record(fields) {
  return {
    key: null, doi: null, arxiv: null, pmid: null, title: null, authors: [], year: null,
    venue: null, type: null, abstract: null, citations: null, url: null, sources: [], score: 0,
    ...fields,
  };
}

// ---------- parsers (pure; tested without network) ----------

export function parseOpenAlex(json) {
  return (json.results || []).map((w) => record({
    doi: normalizeDoi(w.doi),
    title: w.title || w.display_name || null,
    authors: (w.authorships || []).map((a) => a.author && a.author.display_name).filter(Boolean),
    year: w.publication_year || null,
    venue: (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || null,
    type: w.type || null,
    abstract: invertedIndexToText(w.abstract_inverted_index),
    citations: typeof w.cited_by_count === 'number' ? w.cited_by_count : null,
    url: w.doi || w.id || null,
    pmid: w.ids && w.ids.pmid ? String(w.ids.pmid).replace(/\D/g, '') : null,
    sources: ['openalex'],
  }));
}

export function parseCrossref(json) {
  const items = (json.message && json.message.items) || [];
  return items.map((it) => record({
    doi: normalizeDoi(it.DOI),
    title: (it.title && it.title[0]) || null,
    authors: (it.author || []).map((a) => [a.given, a.family].filter(Boolean).join(' ') || a.name).filter(Boolean),
    year: (it.issued && it.issued['date-parts'] && it.issued['date-parts'][0] && it.issued['date-parts'][0][0]) || null,
    venue: (it['container-title'] && it['container-title'][0]) || null,
    type: it.type || null,
    abstract: stripTags(it.abstract),
    citations: typeof it['is-referenced-by-count'] === 'number' ? it['is-referenced-by-count'] : null,
    url: it.URL || null,
    sources: ['crossref'],
  }));
}

export function parsePubmedSummary(json) {
  const result = json.result || {};
  return (result.uids || []).map((uid) => {
    const r = result[uid] || {};
    const doiId = (r.articleids || []).find((a) => a.idtype === 'doi');
    const year = parseInt(String(r.pubdate || r.sortpubdate || '').slice(0, 4), 10);
    return record({
      pmid: String(uid),
      doi: normalizeDoi(doiId && doiId.value),
      title: r.title ? r.title.replace(/\.$/, '') : null,
      authors: (r.authors || []).map((a) => a.name).filter(Boolean),
      year: Number.isFinite(year) ? year : null,
      venue: r.fulljournalname || r.source || null,
      type: (r.pubtype || []).join('; ') || null,
      url: `https://pubmed.ncbi.nlm.nih.gov/${uid}/`,
      sources: ['pubmed'],
    });
  });
}

export function parseSemanticScholar(json) {
  return (json.data || []).map((p) => record({
    doi: normalizeDoi(p.externalIds && p.externalIds.DOI),
    arxiv: (p.externalIds && p.externalIds.ArXiv) || null,
    pmid: (p.externalIds && p.externalIds.PubMed) || null,
    title: p.title || null,
    authors: (p.authors || []).map((a) => a.name).filter(Boolean),
    year: p.year || null,
    venue: p.venue || null,
    abstract: p.abstract || null,
    citations: typeof p.citationCount === 'number' ? p.citationCount : null,
    url: p.url || null,
    sources: ['semanticscholar'],
  }));
}

export function parseArxiv(xml) {
  const entries = String(xml).split('<entry>').slice(1);
  return entries.map((e) => {
    const get = (tag) => {
      const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
      return m ? decodeXml(m[1]).replace(/\s+/g, ' ').trim() : null;
    };
    const id = get('id') || '';
    const idm = id.match(/arxiv\.org\/abs\/([^v\s]+)(v\d+)?/i);
    const doiM = e.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/);
    const authors = [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => decodeXml(m[1]).trim());
    const published = get('published');
    return record({
      arxiv: idm ? idm[1] : null,
      doi: normalizeDoi(doiM && doiM[1]),
      title: get('title'),
      authors,
      year: published ? parseInt(published.slice(0, 4), 10) : null,
      venue: 'arXiv',
      type: 'preprint',
      abstract: get('summary'),
      url: id || null,
      sources: ['arxiv'],
    });
  });
}

// ---------- merging, ranking, keys ----------

function identity(r) {
  if (r.doi) return `doi:${r.doi}`;
  if (r.arxiv) return `arxiv:${r.arxiv}`;
  return `title:${normalizeTitle(r.title)}`;
}

function mergeInto(a, b) {
  for (const f of ['doi', 'arxiv', 'pmid', 'title', 'year', 'venue', 'type', 'abstract', 'url']) {
    if (!a[f] && b[f]) a[f] = b[f];
  }
  if (b.abstract && (!a.abstract || b.abstract.length > a.abstract.length)) a.abstract = b.abstract;
  if ((b.authors || []).length > (a.authors || []).length) a.authors = b.authors;
  if (b.citations != null) a.citations = Math.max(a.citations || 0, b.citations);
  a.sources = [...new Set([...(a.sources || []), ...(b.sources || [])])];
  a.score = (a.score || 0) + (b.score || 0);
  return a;
}

/**
 * Merge ranked result lists (one per source) into one list. Duplicates are
 * found by DOI, arXiv id, or exact normalised title. Ranking uses reciprocal
 * rank fusion, so a paper that several databases rank highly comes first.
 */
export function mergeResults(lists, { k = 60 } = {}) {
  const byId = new Map();
  const byTitle = new Map();
  for (const list of lists) {
    list.forEach((r, rank) => {
      const rec = { ...r, score: 1 / (k + rank + 1) };
      const t = normalizeTitle(rec.title);
      const existing = byId.get(identity(rec)) || (t && byTitle.get(t));
      if (existing) {
        mergeInto(existing, rec);
        byId.set(identity(existing), existing);
      } else {
        byId.set(identity(rec), rec);
        if (t) byTitle.set(t, rec);
      }
    });
  }
  const unique = [...new Set(byId.values())].filter((r) => r.title);
  unique.sort((a, b) => b.score - a.score || (b.citations || 0) - (a.citations || 0) || (b.year || 0) - (a.year || 0));
  return unique;
}

function lastName(author) {
  const parts = String(author || '').trim().split(/\s+/);
  return parts.length ? parts[parts.length - 1] : '';
}

/** Citation key like "smith2023carbon", unique against `taken`. */
export function makeKey(rec, taken = new Set()) {
  const stop = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'and', 'to', 'with', 'from', 'by', 'at']);
  const ascii = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
  const author = ascii(lastName(rec.authors && rec.authors[0])) || 'anon';
  const word = normalizeTitle(rec.title).split(' ').find((w) => w && !stop.has(w)) || 'untitled';
  const base = `${author}${rec.year || 'nd'}${ascii(word)}`;
  let key = base;
  for (let i = 0; taken.has(key); i++) key = base + String.fromCharCode(97 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');
  taken.add(key);
  return key;
}

// ---------- BibTeX ----------

function bibEscape(s) {
  return String(s).replace(/([&%$#_])/g, '\\$1').replace(/[{}]/g, '');
}

export function toBibtex(records) {
  return records.map((r) => {
    const type = r.type === 'preprint' || (r.venue === 'arXiv') ? 'misc'
      : /proceedings|conference/i.test(`${r.type} ${r.venue}`) ? 'inproceedings' : 'article';
    const fields = [];
    if (r.title) fields.push(`  title = {{${bibEscape(r.title)}}}`);
    if (r.authors && r.authors.length) fields.push(`  author = {${r.authors.map(bibEscape).join(' and ')}}`);
    if (r.year) fields.push(`  year = {${r.year}}`);
    if (r.venue) fields.push(`  ${type === 'inproceedings' ? 'booktitle' : type === 'misc' ? 'howpublished' : 'journal'} = {${bibEscape(r.venue)}}`);
    if (r.doi) fields.push(`  doi = {${r.doi}}`);
    if (r.arxiv) fields.push(`  eprint = {${r.arxiv}},\n  archivePrefix = {arXiv}`);
    if (r.pmid) fields.push(`  pmid = {${r.pmid}}`);
    if (r.url) fields.push(`  url = {${r.url}}`);
    return `@${type}{${r.key},\n${fields.join(',\n')}\n}`;
  }).join('\n\n') + '\n';
}

// ---------- network ----------

async function fetchOk(url, init) {
  let res;
  try {
    res = await fetch(url, init);
  } catch (e) {
    const why = (e.cause && (e.cause.code || e.cause.message)) || e.message;
    const hint = (process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY
      ? ' (behind a proxy: run with NODE_USE_ENV_PROXY=1)' : '';
    throw new Error(`cannot reach ${new URL(url).host}: ${why}${hint}`);
  }
  return res;
}

async function getJson(url, headers = {}) {
  const res = await fetchOk(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${new URL(url).host}`);
  return res.json();
}

async function getText(url) {
  const res = await fetchOk(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${new URL(url).host}`);
  return res.text();
}

const SEARCHERS = {
  async openalex(q, { from, limit }) {
    const u = new URL('https://api.openalex.org/works');
    u.searchParams.set('search', q);
    u.searchParams.set('per-page', String(Math.min(limit, 200)));
    if (from) u.searchParams.set('filter', `from_publication_date:${from}-01-01`);
    if (process.env.OPENALEX_MAILTO) u.searchParams.set('mailto', process.env.OPENALEX_MAILTO);
    return parseOpenAlex(await getJson(u));
  },
  async crossref(q, { from, limit }) {
    const u = new URL('https://api.crossref.org/works');
    u.searchParams.set('query.bibliographic', q);
    u.searchParams.set('rows', String(Math.min(limit, 100)));
    if (from) u.searchParams.set('filter', `from-pub-date:${from}`);
    return parseCrossref(await getJson(u));
  },
  async pubmed(q, { from, limit }) {
    const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const s = new URL(base + 'esearch.fcgi');
    s.searchParams.set('db', 'pubmed');
    s.searchParams.set('term', q);
    s.searchParams.set('retmode', 'json');
    s.searchParams.set('retmax', String(Math.min(limit, 100)));
    s.searchParams.set('sort', 'relevance');
    if (from) { s.searchParams.set('datetype', 'pdat'); s.searchParams.set('mindate', String(from)); s.searchParams.set('maxdate', '3000'); }
    if (process.env.NCBI_API_KEY) s.searchParams.set('api_key', process.env.NCBI_API_KEY);
    const ids = ((await getJson(s)).esearchresult || {}).idlist || [];
    if (!ids.length) return [];
    const m = new URL(base + 'esummary.fcgi');
    m.searchParams.set('db', 'pubmed');
    m.searchParams.set('id', ids.join(','));
    m.searchParams.set('retmode', 'json');
    if (process.env.NCBI_API_KEY) m.searchParams.set('api_key', process.env.NCBI_API_KEY);
    return parsePubmedSummary(await getJson(m));
  },
  async semanticscholar(q, { from, limit }) {
    const u = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
    u.searchParams.set('query', q);
    u.searchParams.set('limit', String(Math.min(limit, 100)));
    u.searchParams.set('fields', 'title,year,authors,venue,externalIds,abstract,citationCount,url');
    if (from) u.searchParams.set('year', `${from}-`);
    const headers = process.env.S2_API_KEY ? { 'x-api-key': process.env.S2_API_KEY } : {};
    return parseSemanticScholar(await getJson(u, headers));
  },
  async arxiv(q, { from, limit }) {
    const u = new URL('https://export.arxiv.org/api/query');
    u.searchParams.set('search_query', `all:${q}`);
    u.searchParams.set('max_results', String(Math.min(limit, 100)));
    u.searchParams.set('sortBy', 'relevance');
    const recs = parseArxiv(await getText(u));
    return from ? recs.filter((r) => !r.year || r.year >= from) : recs;
  },
};

/** Search several databases in parallel. Failures are reported, not fatal. */
export async function search(query, { sources = ['openalex', 'crossref', 'pubmed'], from = null, limit = 25 } = {}) {
  const errors = [];
  const lists = await Promise.all(sources.map(async (s) => {
    if (!SEARCHERS[s]) { errors.push(`${s}: unknown source`); return []; }
    try { return await SEARCHERS[s](query, { from, limit }); } catch (e) { errors.push(`${s}: ${e.message}`); return []; }
  }));
  const results = mergeResults(lists);
  const taken = new Set();
  for (const r of results) r.key = makeKey(r, taken);
  return { query, from, sources, retrieved: new Date().toISOString(), errors, results };
}

/**
 * Check that a record describes a real, findable publication by looking it up
 * by identifier and comparing titles. Returns { status, note, registered }.
 * status: "verified" | "mismatch" | "not_found" | "unverifiable" | "error"
 */
export async function verifyRecord(rec) {
  try {
    if (rec.doi) {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(rec.doi)}`, { headers: { 'User-Agent': UA } });
      if (res.status === 404) {
        // Not every DOI is registered with Crossref (e.g. DataCite). Try doi.org.
        const head = await fetch(`https://doi.org/${rec.doi}`, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': UA } });
        if (head.status >= 300 && head.status < 400) return { status: 'verified', note: 'DOI resolves (not in Crossref; title not compared)' };
        return { status: 'not_found', note: 'DOI does not resolve' };
      }
      if (!res.ok) return { status: 'error', note: `Crossref ${res.status}` };
      const [reg] = parseCrossref({ message: { items: [(await res.json()).message] } });
      return compare(rec, reg, 'Crossref');
    }
    if (rec.arxiv) {
      const [reg] = parseArxiv(await getText(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(rec.arxiv)}`));
      if (!reg || !reg.title) return { status: 'not_found', note: 'arXiv id not found' };
      return compare(rec, reg, 'arXiv');
    }
    if (rec.pmid) {
      const [reg] = parsePubmedSummary(await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${encodeURIComponent(rec.pmid)}`));
      if (!reg || !reg.title) return { status: 'not_found', note: 'PMID not found' };
      return compare(rec, reg, 'PubMed');
    }
    return { status: 'unverifiable', note: 'no DOI, arXiv id or PMID' };
  } catch (e) {
    return { status: 'error', note: e.message };
  }
}

export function compare(rec, reg, where) {
  const sim = titleSimilarity(rec.title, reg.title);
  const yearOk = !rec.year || !reg.year || Math.abs(rec.year - reg.year) <= 1;
  if (sim >= 0.75 && yearOk) return { status: 'verified', note: `matches ${where}`, registered: reg };
  return {
    status: 'mismatch',
    note: `${where} has "${reg.title}" (${reg.year}); title similarity ${sim.toFixed(2)}${yearOk ? '' : ', year differs'}`,
    registered: reg,
  };
}
