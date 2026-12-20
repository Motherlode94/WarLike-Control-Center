import test from 'node:test';
import assert from 'node:assert/strict';
import { siteUrl, shortName, category, freshness, normalizeRepos, lagScore, ciStatus, rateLimit, summarize, filterRepos, cacheGet, cacheSet, ciSummaryText, sitesSummaryText } from '../ecosystem.mjs';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const raw = [
  { name: 'WarLike-Studio', size: 34000, pushed_at: '2026-11-28T10:00:00Z', open_issues_count: 2, html_url: 'https://github.com/Motherlode94/WarLike-Studio' },
  { name: 'WarLike-Bible-', size: 0, pushed_at: '2026-11-20T10:00:00Z' },
  { name: 'WarLike-OSW', size: 40, pushed_at: '2026-11-22T10:00:00Z' },
  { name: 'Other-Project', size: 10, pushed_at: '2026-11-28T10:00:00Z' },
  { name: 'WarLike-Fork', fork: true, size: 10, pushed_at: '2026-11-28T10:00:00Z' },
];

test('site URLs, names and categories', () => {
  // CC.03 : adresses issues du registre des déploiements déclarés, jamais du nom du dépôt.
  assert.equal(siteUrl('WarLike-Music-Industry-Center'), null, 'no declared deployment, no invented URL');
  assert.equal(siteUrl('WarLike-Bible-'), null);
  assert.equal(siteUrl('WarLike-OSW'), null); assert.equal(siteUrl('Warlike-Browser'), 'https://warlike-browser.pages.dev/');
  assert.equal(siteUrl('WarLike-Asset-Stores'), 'https://warlike-asset-stores.pages.dev/');
  assert.equal(siteUrl('WarScripts'), 'https://warscripts.pages.dev/'); assert.equal(siteUrl('WarLike_DeskTop'), null);
  assert.equal(shortName('WarLike-Rig-Studio'), 'Rig-Studio'); assert.equal(shortName('WarLike-Bible-'), 'Bible');
  assert.equal(category('WarLike-Studio'), 'Création'); assert.equal(category('WarLike-OSA'), 'Natif'); assert.equal(category('WarLike-Unknown'), 'Autre');
});

test('repo list keeps War* repositories (WarLike, WarScripts, WarWebAssembly…), not forks', () => {
  const r = normalizeRepos(raw, NOW);
  assert.deepEqual(r.map(x => x.name), ['WarLike-Studio', 'WarLike-Bible-', 'WarLike-OSW']);
  assert.deepEqual(normalizeRepos([{ name: 'WarScripts' }, { name: 'WarWebAssembly' }, { name: 'Other' }], NOW).map(x => x.name), ['WarScripts', 'WarWebAssembly']);
  assert.equal(r[0].freshness, 'actif'); assert.equal(r[1].freshness, 'calme'); assert.ok(r[1].empty);
  assert.equal(freshness(null), 'inconnu'); assert.equal(freshness(60), 'en sommeil');
  assert.throws(() => normalizeRepos({ message: 'rate limit' }), /inattendue/);
});

test('lag score ranks empty and small inactive repositories first', () => {
  const r = normalizeRepos(raw, NOW);
  assert.equal(lagScore(r[1]), 100);
  assert.ok(lagScore(r[2]) > lagScore(r[0]));
  assert.deepEqual(summarize(r).mostBehind.map(x => x.name), ['WarLike-Bible-', 'WarLike-OSW', 'WarLike-Studio']);
});

test('CI status, rate limit and summary', () => {
  assert.equal(ciStatus(null).tone, 'none'); assert.equal(ciStatus({ status: 'in_progress' }).label, 'En cours');
  assert.equal(ciStatus({ status: 'completed', conclusion: 'failure' }).tone, 'bad'); assert.equal(ciStatus({ status: 'completed', conclusion: 'success' }).tone, 'ok');
  const rl = rateLimit({ 'x-ratelimit-remaining': '42', 'x-ratelimit-reset': '1800000000' }); assert.equal(rl.remaining, 42); assert.equal(rl.reset.getUTCFullYear(), 2027);
  const r = normalizeRepos(raw, NOW), s = summarize(r, { 'WarLike-Studio': { up: true }, 'WarLike-Bible-': { up: false } }, { 'WarLike-Studio': { status: 'completed', conclusion: 'failure' } });
  assert.deepEqual([s.repos, s.active, s.sitesUp, s.sitesChecked, s.ciFailing, s.empty], [3, 2, 1, 1, 1, 1]);
  assert.deepEqual([s.sitesDeclared, s.noDeployment, s.ciChecked, s.ciNotChecked, s.ciPassing], [1, 2, 1, 2, 0]);
});

test('absence of failure is never shown as success', () => {
  const r = normalizeRepos(raw, NOW), none = summarize(r, {}, {});
  assert.equal(none.ciFailing, 0); assert.equal(ciSummaryText(none), 'CI non vérifiées (3)'); assert.doesNotMatch(ciSummaryText(none), /0 CI en échec/);
  assert.equal(sitesSummaryText(none), '1 déploiement(s) déclaré(s), non testés');
  const some = summarize(r, {}, { 'WarLike-Studio': { status: 'completed', conclusion: 'success' } });
  assert.equal(ciSummaryText(some), '0 CI en échec · 1 réussie(s) · 2 non vérifiée(s)');
  assert.equal(ciStatus(null).label, 'Aucune exécution');
});

test('filtering, sorting and cache expiry', () => {
  const r = normalizeRepos(raw, NOW);
  assert.deepEqual(filterRepos(r, { q: 'studio' }).map(x => x.name), ['WarLike-Studio']);
  assert.deepEqual(filterRepos(r, { cat: 'Natif' }).map(x => x.name), ['WarLike-OSW']);
  assert.equal(filterRepos(r, { sort: 'lag' })[0].name, 'WarLike-Bible-'); assert.equal(filterRepos(r, { sort: 'size' })[0].name, 'WarLike-Studio');
  const m = new Map(), s = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  cacheSet(s, 'repos', [1], 1000, NOW); assert.deepEqual(cacheGet(s, 'repos', NOW + 500), [1]); assert.equal(cacheGet(s, 'repos', NOW + 2000), null);
});
import { readFile } from 'node:fs/promises';
test('ecosystem tab is the default view and wired to its module', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /data-tab="ecosystem" aria-selected="true"/); assert.match(html, /<section id="services" hidden>/);
  assert.match(html, /src="\.\/ecosystem-dashboard\.js"/);
  const js = await readFile(new URL('../ecosystem-dashboard.js', import.meta.url), 'utf8');
  for (const id of [...js.matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1])) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(js, /Authorization|token/i, 'no credentials in the browser');
});
