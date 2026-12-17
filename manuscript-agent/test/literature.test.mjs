import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDoi, titleSimilarity, parseOpenAlex, parseCrossref, parsePubmedSummary,
  parseSemanticScholar, parseArxiv, mergeResults, makeKey, toBibtex, search, verifyRecord,
} from '../tools/lib/literature.mjs';

const openalex = {
  results: [{
    doi: 'https://doi.org/10.1000/ABC.123',
    title: 'Carbon footprint of single-use gloves',
    publication_year: 2023,
    authorships: [{ author: { display_name: 'Ada Smith' } }, { author: { display_name: 'Bo Li' } }],
    primary_location: { source: { display_name: 'Journal of Green Care' } },
    abstract_inverted_index: { Gloves: [0], emit: [1], carbon: [2] },
    cited_by_count: 12,
    type: 'article',
  }],
};
const crossref = {
  message: {
    items: [
      { DOI: '10.1000/abc.123', title: ['Carbon footprint of single-use gloves'], author: [{ given: 'Ada', family: 'Smith' }],
        issued: { 'date-parts': [[2023, 5]] }, 'container-title': ['Journal of Green Care'], 'is-referenced-by-count': 15,
        abstract: '<jats:p>Gloves emit carbon in production and disposal.</jats:p>' },
      { DOI: '10.1000/xyz', title: ['Life cycle assessment of reusable gowns'], author: [{ given: 'Cy', family: 'Doe' }],
        issued: { 'date-parts': [[2021]] }, 'container-title': ['LCA Journal'] },
    ],
  },
};
const pubmed = {
  result: {
    uids: ['999'],
    999: { title: 'Life cycle assessment of reusable gowns.', authors: [{ name: 'Doe C' }], pubdate: '2021 Mar',
      fulljournalname: 'LCA Journal', articleids: [{ idtype: 'doi', value: '10.1000/XYZ' }] },
  },
};
const arxivXml = `<feed><entry><id>http://arxiv.org/abs/2401.01234v2</id><published>2024-01-03T00:00:00Z</published>
<title>Estimating &amp; reducing
 hospital emissions</title><summary>We estimate.</summary><author><name>Eve Kim</name></author></entry></feed>`;

afterEach(() => mock.restoreAll());

test('normalizeDoi strips URL prefix, case and trailing punctuation', () => {
  assert.equal(normalizeDoi('https://doi.org/10.1000/ABC.123.'), '10.1000/abc.123');
  assert.equal(normalizeDoi('doi: 10.1016/j.x.2020.01.002'), '10.1016/j.x.2020.01.002');
  assert.equal(normalizeDoi('not a doi'), null);
});

test('titleSimilarity is 1 for same title ignoring case and punctuation', () => {
  assert.equal(titleSimilarity('Carbon Footprint: gloves!', 'carbon footprint gloves'), 1);
  assert.ok(titleSimilarity('Carbon footprint of gloves', 'Deep learning for images') < 0.2);
});

test('parsers produce common records', () => {
  const [o] = parseOpenAlex(openalex);
  assert.equal(o.doi, '10.1000/abc.123');
  assert.deepEqual(o.authors, ['Ada Smith', 'Bo Li']);
  assert.equal(o.abstract, 'Gloves emit carbon');
  const c = parseCrossref(crossref);
  assert.equal(c[0].year, 2023);
  assert.equal(c[0].abstract, 'Gloves emit carbon in production and disposal.');
  const [p] = parsePubmedSummary(pubmed);
  assert.equal(p.doi, '10.1000/xyz');
  assert.equal(p.year, 2021);
  assert.equal(p.title, 'Life cycle assessment of reusable gowns');
  const [s] = parseSemanticScholar({ data: [{ title: 'T', year: 2022, authors: [{ name: 'A B' }], externalIds: { DOI: '10.1234/Q', ArXiv: '2201.1' } }] });
  assert.equal(s.doi, '10.1234/q');
  assert.equal(s.arxiv, '2201.1');
  const [a] = parseArxiv(arxivXml);
  assert.equal(a.arxiv, '2401.01234');
  assert.equal(a.title, 'Estimating & reducing hospital emissions');
  assert.equal(a.year, 2024);
});

test('mergeResults deduplicates by DOI and ranks papers found by several sources first', () => {
  const merged = mergeResults([parseOpenAlex(openalex), parseCrossref(crossref), parsePubmedSummary(pubmed)]);
  assert.equal(merged.length, 2);
  const gloves = merged.find((r) => r.doi === '10.1000/abc.123');
  assert.deepEqual(gloves.sources.sort(), ['crossref', 'openalex']);
  assert.equal(gloves.citations, 15);
  const gowns = merged.find((r) => r.doi === '10.1000/xyz');
  assert.deepEqual(gowns.sources.sort(), ['crossref', 'pubmed']);
});

test('makeKey builds unique author-year-word keys', () => {
  const taken = new Set();
  const r = { authors: ['Ada Smith'], year: 2023, title: 'The carbon footprint' };
  assert.equal(makeKey(r, taken), 'smith2023carbon');
  assert.equal(makeKey(r, taken), 'smith2023carbona');
  assert.equal(makeKey({ title: '' }, new Set()), 'anonnduntitled');
});

test('toBibtex writes article and preprint entries', () => {
  const bib = toBibtex([
    { key: 'smith2023carbon', title: 'Carbon & gloves', authors: ['Ada Smith', 'Bo Li'], year: 2023, venue: 'J Green', doi: '10.1/x' },
    { key: 'kim2024estimating', title: 'Est', authors: ['Eve Kim'], year: 2024, venue: 'arXiv', type: 'preprint', arxiv: '2401.01234' },
  ]);
  assert.match(bib, /@article\{smith2023carbon,/);
  assert.match(bib, /title = \{\{Carbon \\& gloves\}\}/);
  assert.match(bib, /author = \{Ada Smith and Bo Li\}/);
  assert.match(bib, /@misc\{kim2024estimating,[\s\S]*eprint = \{2401.01234\}/);
});

function fakeFetch(routes) {
  return mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    const hit = Object.entries(routes).find(([k]) => u.includes(k));
    if (!hit) return new Response('not found', { status: 404 });
    const body = hit[1];
    return typeof body === 'string' ? new Response(body) : Response.json(body);
  });
}

test('search queries sources in parallel, merges, assigns keys and survives a failing source', async () => {
  fakeFetch({ 'api.openalex.org': openalex, 'api.crossref.org': crossref });
  const res = await search('gloves', { sources: ['openalex', 'crossref', 'pubmed'], from: 2020 });
  assert.equal(res.results.length, 2);
  assert.ok(res.results.every((r) => r.key));
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /^pubmed: 404/);
});

test('verifyRecord confirms a matching DOI and flags a mismatched one', async () => {
  fakeFetch({ 'api.crossref.org/works/10.1000': { message: crossref.message.items[0] } });
  const ok = await verifyRecord({ doi: '10.1000/abc.123', title: 'Carbon footprint of single-use gloves', year: 2023 });
  assert.equal(ok.status, 'verified');
  const bad = await verifyRecord({ doi: '10.1000/abc.123', title: 'A completely different paper about turtles', year: 2023 });
  assert.equal(bad.status, 'mismatch');
  const none = await verifyRecord({ title: 'No identifiers' });
  assert.equal(none.status, 'unverifiable');
});
