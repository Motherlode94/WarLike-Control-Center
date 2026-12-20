// Onglet « Écosystème en direct » : dépôts WarLike (API GitHub publique), disponibilité des sites et CI.
import { OWNER, API, normalizeRepos, lagScore, ciStatus, rateLimit, summarize, filterRepos, shortName, cacheGet, cacheSet, STATES, togglePin, PULLS_QUERY, normalizePulls, pullsFor, recordSiteCheck, uptime, byCategory, toCsv, toMarkdown, ciSummaryText, sitesSummaryText, setDeployments, siteUrl } from './ecosystem.mjs';
import { client, onSession } from './control-session.js';
import { describeScopes } from './scopes.mjs';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); for (const k of kids) if (k != null) n.append(k); return n; };
const store = (() => { try { localStorage.setItem('wlcc:t', '1'); return localStorage; } catch { return { getItem: () => null, setItem() {} }; } })();
const keep = (key, fallback) => { try { const v = JSON.parse(store.getItem(key)); return v ?? fallback; } catch { return fallback; } };
const put = (key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch { /* stockage plein ou désactivé */ } };
const state = { repos: [], sites: {}, ci: {}, rate: null, pulls: [], pullsKnown: false, pins: keep('wlcc-pins', []).filter(x => typeof x === 'string'), history: keep('wlcc-history', {}) };
const ctx = () => ({ sites: state.sites, ci: state.ci, pulls: state.pulls, pins: state.pins });
const download = (name, text, type) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const status = t => { $('eco-status').textContent = t; };
const size = k => k >= 1024 ? Math.round(k / 102.4) / 10 + ' Mo' : k + ' Ko';
const when = d => d === null ? '—' : d === 0 ? 'aujourd’hui' : d === 1 ? 'hier' : 'il y a ' + d + ' j';

async function gh(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
  state.rate = rateLimit(res.headers); renderRate();
  if (res.status === 403 || res.status === 429) throw Error('Limite de l’API GitHub publique atteinte' + (state.rate.reset ? ' : réessayez après ' + state.rate.reset.toLocaleTimeString('fr-FR') : ''));
  if (!res.ok) throw Error('GitHub a répondu ' + res.status);
  return res.json();
}
function renderRate() { const r = state.rate; $('eco-rate').textContent = r?.remaining != null ? 'Requêtes GitHub restantes cette heure : ' + r.remaining + (r.reset ? ' (réinitialisation à ' + r.reset.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ')' : '') : ''; }

async function loadRepos(force = false) {
  status('Lecture des dépôts…');
  try {
    let list = !force && cacheGet(store, 'repos');
    if (!list) { list = await gh(`/users/${OWNER}/repos?per_page=100&sort=pushed`); cacheSet(store, 'repos', list, 10 * 60 * 1000); }
    state.repos = normalizeRepos(list);
    state.ci = Object.fromEntries(state.repos.map(r => [r.name, cacheGet(store, 'ci:' + r.name)]).filter(([, v]) => v !== null));
    state.sites = cacheGet(store, 'sites') || {};
    status(state.repos.length + ' dépôts publics War* · API publique GitHub (dépôts privés non visibles sans session Server)' + (force ? '' : ' (cache de 10 min)') + '.');
  } catch (e) { status('Impossible de lire GitHub : ' + e.message); }
  render();
  if (state.repos.length) await loadPulls(force);
}

// PR ouvertes de tout le compte : une seule requête de recherche, gardée 10 minutes.
async function loadPulls(force = false) {
  try {
    let raw = !force && cacheGet(store, 'pulls');
    if (!raw) { raw = await gh(PULLS_QUERY); cacheSet(store, 'pulls', { items: raw.items }, 10 * 60 * 1000); }
    state.pulls = normalizePulls(raw); state.pullsKnown = true;
  } catch (e) { state.pullsKnown = false; $('eco-pulls-note').textContent = 'PR ouvertes non lues : ' + e.message; }
  render();
}

// Test réseau depuis le navigateur : une réponse opaque (no-cors) prouve seulement qu'une réponse a été reçue,
// ni son code HTTP, ni la santé de l'application, ni l'état du déploiement (voir Server pour ces trois mesures).
async function checkSite(url) {
  const t0 = performance.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try { await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal }); return { up: true, ms: Math.round(performance.now() - t0), at: Date.now() }; }
  catch { return { up: false, ms: null, at: Date.now() }; } finally { clearTimeout(timer); }
}
async function checkSites() {
  const targets = state.repos.filter(r => r.site); if (!targets.length) return;
  $('eco-sites').disabled = true; let done = 0; status('Test des sites… 0/' + targets.length);
  await Promise.all(targets.map(async r => { state.sites[r.name] = await checkSite(r.site); state.history = recordSiteCheck(state.history, r.name, state.sites[r.name]); done++; status('Test des sites… ' + done + '/' + targets.length); renderCard(r); }));
  cacheSet(store, 'sites', state.sites, 5 * 60 * 1000); put('wlcc-history', state.history); $('eco-sites').disabled = false;
  const s = summarize(state.repos, state.sites); status(sitesSummaryText(s) + '. Test réseau seulement : ni code HTTP ni santé applicative.'); renderMetrics();
}

// Dernière exécution de CI sur la branche principale (une requête par dépôt : à la demande).
async function checkCI(only) {
  const list = only ? [only] : filterRepos(state.repos, current(), ctx()).filter(r => !r.empty);
  if (!only && state.rate?.remaining != null && state.rate.remaining < list.length + 2) return status('Il reste ' + state.rate.remaining + ' requêtes GitHub cette heure : filtre la liste ou réessaie plus tard.');
  $('eco-ci').disabled = true;
  try { for (const [i, r] of list.entries()) { status('CI : ' + (i + 1) + '/' + list.length + ' · ' + shortName(r.name));
      const data = await gh(`/repos/${OWNER}/${r.name}/actions/runs?per_page=1&branch=${encodeURIComponent(r.defaultBranch)}`);
      const run = data.workflow_runs?.[0]; state.ci[r.name] = run ? { status: run.status, conclusion: run.conclusion, name: run.name, url: run.html_url, at: run.updated_at } : null;
      cacheSet(store, 'ci:' + r.name, state.ci[r.name], 10 * 60 * 1000); renderCard(r); }
    status('CI lue sur ' + list.length + ' dépôt(s) · ' + ciSummaryText(summarize(state.repos, state.sites, state.ci)) + '.');
  } catch (e) { status('Vérification CI interrompue : ' + e.message); }
  $('eco-ci').disabled = false; renderMetrics();
}

const current = () => ({ q: $('eco-search').value, cat: $('eco-cat').value, sort: $('eco-sort').value, state: $('eco-state').value });
function renderMetrics() {
  const s = summarize(state.repos, state.sites, state.ci), m = (n, t) => el('span', {}, el('strong', { textContent: n }), ' ' + t);
  $('eco-metrics').replaceChildren(m(s.repos, 'dépôts publics'), m(s.active, 'actifs cette semaine'), m(s.sitesChecked ? s.sitesUp + '/' + s.sitesChecked : '—', 'réponses réseau (' + s.sitesNotChecked + ' non testés)'), m(s.noDeployment, 'sans déploiement déclaré'), m(s.ciChecked ? s.ciFailing : '—', s.ciChecked ? 'CI en échec (' + s.ciNotChecked + ' non vérifiées)' : 'CI non vérifiées'), m(s.empty, 'dépôts vides'), m(state.pullsKnown ? state.pulls.length : '—', 'PR ouvertes'));
  renderPulls(); renderCategories();
  $('eco-behind').replaceChildren(...s.mostBehind.map(r => el('li', {}, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', textContent: shortName(r.name) }), ' · ' + (r.empty ? 'dépôt vide' : size(r.size) + ' · ' + when(r.days)) + ' · indice ' + lagScore(r))));
}
function renderPulls() {
  const box = $('eco-pulls'), age = d => d === null ? '' : d === 0 ? 'aujourd’hui' : 'depuis ' + d + ' j';
  if (!state.pullsKnown) return box.replaceChildren();
  $('eco-pulls-note').textContent = state.pulls.length ? 'Les plus anciennes d’abord. La liste vient de la recherche publique GitHub et peut avoir quelques minutes de retard.' : 'Aucune PR ouverte sur les dépôts WarLike publics.';
  box.replaceChildren(...state.pulls.slice(0, 30).map(p => el('li', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer', textContent: shortName(p.repo) + ' #' + p.number }), ' · ' + p.title + (p.draft ? ' (brouillon)' : '') + ' · ' + age(p.days))));
}
function renderCategories() {
  $('eco-cats').replaceChildren(...byCategory(state.repos, state.sites).map(c => el('tr', {}, el('th', { scope: 'row', textContent: c.category }), el('td', { textContent: c.repos }), el('td', { textContent: c.active }), el('td', { textContent: c.sitesChecked ? c.sitesUp + '/' + c.sitesChecked : '—' }), el('td', { textContent: size(c.size) }))));
}
function card(r) {
  const site = state.sites[r.name], ci = r.name in state.ci ? ciStatus(state.ci[r.name]) : null;
  const prs = pullsFor(state.pulls, r.name), pinned = state.pins.includes(r.name), up = uptime(state.history[r.name]);
  const badges = el('div', { className: 'eco-badges' },
    el('span', { className: 'eco-badge f-' + r.freshness.replace(' ', '-'), textContent: r.freshness }),
    r.site ? el('span', { className: 'eco-badge ' + (site ? (site.up ? 'ok' : 'bad') : 'none'), title: 'Test réseau depuis le navigateur : ne prouve ni le code HTTP ni la santé de l’application.', textContent: site ? (site.up ? 'réponse réseau · ' + site.ms + ' ms' : 'aucune réponse réseau') : 'site non testé' }) : el('span', { className: 'eco-badge none', textContent: 'aucun déploiement déclaré' }),
    ci ? el('a', { className: 'eco-badge ' + ci.tone, href: state.ci[r.name]?.url || r.url + '/actions', target: '_blank', rel: 'noopener noreferrer', textContent: 'CI ' + ci.label.toLowerCase() }) : el('span', { className: 'eco-badge none', textContent: 'CI non vérifiée' }),
    prs.length ? el('a', { className: 'eco-badge pending', href: r.url + '/pulls', target: '_blank', rel: 'noopener noreferrer', textContent: prs.length + ' PR ouverte' + (prs.length > 1 ? 's' : '') }) : null,
    r.language ? el('span', { className: 'eco-badge none', textContent: r.language }) : null);
  const links = el('div', { className: 'links' }, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Dépôt' }),
    r.site ? el('a', { href: r.site, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ouvrir le site' }) : null,
    el('button', { type: 'button', className: 'eco-mini', textContent: 'CI', title: 'Vérifier la CI de ce dépôt', onclick: () => checkCI(r) }));
  const art = el('article', { className: 'card eco-card' },
    el('div', { className: 'head' }, el('h3', { textContent: shortName(r.name) }), el('span', { className: 'pill', textContent: r.category }),
      el('button', { type: 'button', className: 'eco-pin', textContent: pinned ? '★' : '☆', title: pinned ? 'Retirer l’épingle' : 'Épingler en tête de liste', ariaLabel: (pinned ? 'Retirer l’épingle de ' : 'Épingler ') + shortName(r.name), ariaPressed: String(pinned), onclick: () => { state.pins = togglePin(state.pins, r.name); put('wlcc-pins', state.pins); render(); } })),
    el('p', { textContent: r.description || (r.empty ? 'Dépôt vide : aucun contenu publié.' : 'Pas de description.') }),
    badges, el('small', { textContent: 'Mis à jour ' + when(r.days) + ' · ' + size(r.size) + (r.openIssues ? ' · ' + r.openIssues + ' issue(s) / PR ouverte(s)' : '') + (up.total > 1 ? ' · site joignable ' + up.up + '/' + up.total + ' tests' : '') }), links);
  if (pinned) art.classList.add('pinned');
  art.dataset.repo = r.name; return art;
}
function renderCard(r) { const old = document.querySelector(`.eco-card[data-repo="${CSS.escape(r.name)}"]`); if (old) old.replaceWith(card(r)); }
function render() { renderMetrics(); const list = filterRepos(state.repos, current(), ctx()); $('eco-grid').replaceChildren(...(list.length ? list.map(card) : [el('p', { textContent: state.repos.length ? 'Aucun dépôt ne correspond.' : '' })])); }

$('eco-state').append(...Object.entries(STATES).map(([v, t]) => el('option', { value: v, textContent: t })));
for (const id of ['eco-search', 'eco-cat', 'eco-sort', 'eco-state']) $(id).addEventListener('input', render);
$('eco-csv').onclick = () => download('warlike-ecosysteme-' + new Date().toISOString().slice(0, 10) + '.csv', toCsv(filterRepos(state.repos, current(), ctx()), ctx()), 'text/csv;charset=utf-8');
$('eco-md').onclick = async () => { const text = toMarkdown(filterRepos(state.repos, current(), ctx()), ctx()); try { await navigator.clipboard.writeText(text); status('Rapport Markdown copié dans le presse-papiers.'); } catch { download('warlike-ecosysteme.md', text, 'text/markdown'); status('Copie refusée par le navigateur : rapport téléchargé.'); } };
// Actualisation automatique facultative : toutes les 10 minutes, seulement quand l'onglet est visible.
let autoTimer = null;
function setAuto(on) { clearInterval(autoTimer); autoTimer = on ? setInterval(() => { if (!document.hidden) loadRepos(true).then(checkSites); }, 10 * 60 * 1000) : null; $('eco-auto').checked = on; put('wlcc-auto', on); }
$('eco-auto').onchange = e => setAuto(e.target.checked);
setAuto(keep('wlcc-auto', false) === true);
$('eco-refresh').onclick = () => loadRepos(true);
$('eco-sites').onclick = checkSites;
$('eco-ci').onclick = () => checkCI();
loadRepos().then(() => { if (!Object.keys(state.sites).length) checkSites(); });

// CC.03 — avec une session Server : registre réel des déploiements et réconciliation des périmètres.
async function loadServerScopes() {
  const box = $('eco-scopes'); if (!box) return;
  if (!client.connected) { setDeployments(null); state.repos = state.repos.map(r => ({ ...r, site: siteUrl(r.name) })); box.replaceChildren(el('p', { textContent: 'Périmètres GitHub / Hub / Linear : connexion WarLike Server requise. Sans session, seuls les dépôts publics sont visibles et le registre des déploiements est la copie embarquée.' })); render(); return; }
  try {
    const deps = await client.request('/deployments'); setDeployments(deps.deployments); state.repos = state.repos.map(r => ({ ...r, site: siteUrl(r.name) })); render();
    let rec = null; try { rec = await client.request('/reconciliation'); } catch (e) { if (e.status !== 403) throw e; }
    box.replaceChildren(...describeScopes(rec, deps.deployments).map(line => el('p', { textContent: line })));
  } catch (e) { box.replaceChildren(el('p', { textContent: 'Périmètres non lus : ' + e.message })); }
}
onSession(loadServerScopes);
loadServerScopes();
