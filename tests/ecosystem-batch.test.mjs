import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRepos, filterRepos, matchesState, STATES, togglePin, PULLS_QUERY, normalizePulls, pullsFor, recordSiteCheck, uptime, byCategory, toCsv, toMarkdown } from '../ecosystem.mjs';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const repos = normalizeRepos([
  { name: 'WarLike-Studio', size: 34000, pushed_at: '2026-11-28T10:00:00Z', language: 'JavaScript', html_url: 'https://github.com/Motherlode94/WarLike-Studio', description: 'Atelier ; "audio"' },
  { name: 'WarLike-Business', size: 300, pushed_at: '2026-11-27T10:00:00Z', language: 'JavaScript', html_url: 'https://github.com/Motherlode94/WarLike-Business' },
  { name: 'WarLike-Bible-', size: 0, pushed_at: '2026-09-01T10:00:00Z' },
  { name: 'WarLike-OSW', size: 40, pushed_at: '2026-11-10T10:00:00Z', language: 'C#' },
], NOW);
const sites = { 'WarLike-Studio': { up: true, ms: 80 }, 'WarLike-Business': { up: false, ms: null } };
const ci = { 'WarLike-Studio': { status: 'completed', conclusion: 'failure' }, 'WarLike-Business': { status: 'completed', conclusion: 'success' }, 'WarLike-OSW': null };
const search = { items: [
  { number: 13, title: 'Lot de 7', html_url: 'https://github.com/Motherlode94/WarLike-Business/pull/13', created_at: '2026-11-28T01:00:00Z', pull_request: {}, repository_url: 'https://api.github.com/repos/Motherlode94/WarLike-Business' },
  { number: 12, title: 'Lot | précédent', html_url: 'https://github.com/Motherlode94/WarLike-Business/pull/12', created_at: '2026-11-20T01:00:00Z', draft: true, pull_request: {}, repository_url: 'https://api.github.com/repos/Motherlode94/WarLike-Business' },
  { number: 4, title: 'Ailleurs', created_at: '2026-11-01T01:00:00Z', pull_request: {}, repository_url: 'https://api.github.com/repos/Motherlode94/Other-Project' },
  { number: 9, title: 'Une issue', created_at: '2026-11-01T01:00:00Z', repository_url: 'https://api.github.com/repos/Motherlode94/WarLike-Studio' },
] };
const pulls = normalizePulls(search, NOW), ctx = { sites, ci, pulls, pins: ['WarLike-OSW'] };

test('language is kept and stays optional', () => { assert.equal(repos[0].language, 'JavaScript'); assert.equal(repos[2].language, ''); });

test('open pull requests: WarLike repos only, oldest first, issues ignored', () => {
  assert.deepEqual(pulls.map(p => [p.repo, p.number, p.days, p.draft]), [['WarLike-Business', 12, 8, true], ['WarLike-Business', 13, 0, false]]);
  assert.equal(pullsFor(pulls, 'WarLike-Business').length, 2); assert.equal(pullsFor(pulls, 'WarLike-Studio').length, 0);
  assert.throws(() => normalizePulls({}), /inattendue/); assert.throws(() => normalizePulls(null), /inattendue/); assert.deepEqual(normalizePulls({ items: [] }), []);
  assert.match(PULLS_QUERY, /^\/search\/issues\?q=user%3AMotherlode94%20is%3Apr%20is%3Aopen/);
});

test('pins: toggled without duplicates, pinned repos listed first', () => {
  assert.deepEqual(togglePin([], 'a'), ['a']); assert.deepEqual(togglePin(['a', 'b'], 'a'), ['b']); assert.deepEqual(togglePin(null, 'a'), ['a']); assert.deepEqual(togglePin(['a', 5, null], 'b'), ['a', 'b']);
  assert.equal(togglePin(Array.from({ length: 50 }, (_, i) => 'r' + i), 'new').length, 50);
  assert.deepEqual(filterRepos(repos, { sort: 'name' }, ctx).map(r => r.name), ['WarLike-OSW', 'WarLike-Bible-', 'WarLike-Business', 'WarLike-Studio']);
  assert.deepEqual(filterRepos(repos, { sort: 'name' }).map(r => r.name), ['WarLike-Bible-', 'WarLike-Business', 'WarLike-OSW', 'WarLike-Studio']);
});

test('state filter uses only what has been checked', () => {
  const names = state => filterRepos(repos, { state, sort: 'name' }, ctx).map(r => r.name);
  assert.deepEqual(names('pinned'), ['WarLike-OSW']); assert.deepEqual(names('pulls'), ['WarLike-Business']); assert.deepEqual(names('site-down'), ['WarLike-Business']);
  assert.deepEqual(names('ci-bad'), ['WarLike-Studio']); assert.deepEqual(names('sleeping'), ['WarLike-Bible-']); assert.deepEqual(names('empty'), ['WarLike-Bible-']); assert.equal(names('').length, 4);
  assert.equal(matchesState(repos[1], 'site-down'), false); assert.equal(matchesState(repos[0], 'inconnu'), true); assert.equal(Object.keys(STATES).length, 9);
  assert.deepEqual(names('ci-unchecked'), ['WarLike-Bible-']); assert.deepEqual(names('no-deployment'), ['WarLike-OSW', 'WarLike-Bible-']); assert.deepEqual(names('site-unchecked'), []);
  assert.deepEqual(filterRepos(repos, { q: 'c#' }).map(r => r.name), ['WarLike-OSW']);
});

test('availability history keeps the last ten checks', () => {
  let h = {}; for (let i = 0; i < 12; i++) h = recordSiteCheck(h, 'a', { up: i % 4 !== 0, at: i });
  assert.equal(h.a.length, 10); assert.equal(h.a[0].at, 2); assert.deepEqual(uptime(h.a), { up: 8, total: 10, percent: 80 });
  assert.deepEqual(uptime(undefined), { up: 0, total: 0, percent: null }); assert.deepEqual(recordSiteCheck(null, 'b', { up: 1, at: 5 }), { b: [{ up: true, at: 5 }] });
  const before = { a: [{ up: true, at: 1 }] }; recordSiteCheck(before, 'a', { up: false, at: 2 }); assert.equal(before.a.length, 1);
});

test('category summary', () => {
  const c = byCategory(repos, sites);
  assert.deepEqual(c.find(x => x.category === 'Bureau'), { category: 'Bureau', repos: 1, active: 1, sitesUp: 0, sitesChecked: 1, size: 300 });
  assert.deepEqual(c.find(x => x.category === 'Création'), { category: 'Création', repos: 1, active: 1, sitesUp: 1, sitesChecked: 1, size: 34000 });
  assert.equal(c.reduce((n, x) => n + x.repos, 0), 4);
});

test('CSV and Markdown exports', () => {
  const csv = toCsv(filterRepos(repos, { sort: 'name' }), ctx), lines = csv.replace('﻿', '').split('\r\n');
  assert.equal(lines.length, 5); assert.equal(lines[0].split(';').length, 11);
  assert.equal(lines[2], 'WarLike-Business;Bureau;JavaScript;300;2026-11-27;1;aucune réponse réseau;Réussie;2;' + lines[2].split(';')[9] + ';https://github.com/Motherlode94/WarLike-Business');
  assert.ok(lines[1].startsWith('WarLike-Bible-;Contenu;;0;2026-09-01;88;aucun déploiement déclaré;non vérifiée;0;100;')); assert.ok(lines[3].includes(';aucun déploiement déclaré;Aucune exécution;'));
  const md = toMarkdown(filterRepos(repos, { sort: 'name' }), ctx, new Date(NOW));
  for (const s of ['# Écosystème WarLike — 2026-11-28', '4 dépôts publics · 2 actifs cette semaine · 1/2 réponses réseau · 0 non testé(s) · 2 dépôt(s) sans déploiement déclaré · 1 CI en échec · 1 réussie(s) · 1 non vérifiée(s) · 2 PR ouverte(s)', '| Business | Bureau | hier | aucune réponse réseau | Réussie | 2 |', '## PR ouvertes', '- Business #12 — Lot   précédent (brouillon) · il y a 8 j']) assert.ok(md.includes(s), s);
  assert.equal(toMarkdown([], {}, new Date(NOW)).includes('## PR ouvertes'), false);
});
