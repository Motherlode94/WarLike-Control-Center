// Onglet « Écosystème en direct » : dépôts WarLike (API GitHub publique), disponibilité des sites et CI.
import { OWNER, API, normalizeRepos, lagScore, ciStatus, rateLimit, summarize, filterRepos, shortName, cacheGet, cacheSet } from './ecosystem.mjs';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); for (const k of kids) if (k != null) n.append(k); return n; };
const store = (() => { try { localStorage.setItem('wlcc:t', '1'); return localStorage; } catch { return { getItem: () => null, setItem() {} }; } })();
const state = { repos: [], sites: {}, ci: {}, rate: null };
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
    status(state.repos.length + ' dépôts WarLike · données publiques de GitHub' + (force ? '' : ' (cache de 10 min)') + '.');
  } catch (e) { status('Impossible de lire GitHub : ' + e.message); }
  render();
}

// Un site répond si la requête aboutit (réponse opaque en mode no-cors) ; une erreur réseau = injoignable.
async function checkSite(url) {
  const t0 = performance.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try { await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal }); return { up: true, ms: Math.round(performance.now() - t0), at: Date.now() }; }
  catch { return { up: false, ms: null, at: Date.now() }; } finally { clearTimeout(timer); }
}
async function checkSites() {
  const targets = state.repos.filter(r => r.site); if (!targets.length) return;
  $('eco-sites').disabled = true; let done = 0; status('Test des sites… 0/' + targets.length);
  await Promise.all(targets.map(async r => { state.sites[r.name] = await checkSite(r.site); done++; status('Test des sites… ' + done + '/' + targets.length); renderCard(r); }));
  cacheSet(store, 'sites', state.sites, 5 * 60 * 1000); $('eco-sites').disabled = false;
  const s = summarize(state.repos, state.sites); status(s.sitesUp + ' sites répondent sur ' + s.sitesChecked + '. Un site « injoignable » peut aussi être un dépôt jamais publié.'); renderMetrics();
}

// Dernière exécution de CI sur la branche principale (une requête par dépôt : à la demande).
async function checkCI(only) {
  const list = only ? [only] : filterRepos(state.repos, current()).filter(r => !r.empty);
  if (!only && state.rate?.remaining != null && state.rate.remaining < list.length + 2) return status('Il reste ' + state.rate.remaining + ' requêtes GitHub cette heure : filtre la liste ou réessaie plus tard.');
  $('eco-ci').disabled = true;
  try { for (const [i, r] of list.entries()) { status('CI : ' + (i + 1) + '/' + list.length + ' · ' + shortName(r.name));
      const data = await gh(`/repos/${OWNER}/${r.name}/actions/runs?per_page=1&branch=${encodeURIComponent(r.defaultBranch)}`);
      const run = data.workflow_runs?.[0]; state.ci[r.name] = run ? { status: run.status, conclusion: run.conclusion, name: run.name, url: run.html_url, at: run.updated_at } : null;
      cacheSet(store, 'ci:' + r.name, state.ci[r.name], 10 * 60 * 1000); renderCard(r); }
    const failing = summarize(state.repos, state.sites, state.ci).ciFailing; status('CI vérifiée sur ' + list.length + ' dépôt(s)' + (failing ? ' · ' + failing + ' en échec.' : ' · aucun échec.'));
  } catch (e) { status('Vérification CI interrompue : ' + e.message); }
  $('eco-ci').disabled = false; renderMetrics();
}

const current = () => ({ q: $('eco-search').value, cat: $('eco-cat').value, sort: $('eco-sort').value });
function renderMetrics() {
  const s = summarize(state.repos, state.sites, state.ci), m = (n, t) => el('span', {}, el('strong', { textContent: n }), ' ' + t);
  $('eco-metrics').replaceChildren(m(s.repos, 'dépôts'), m(s.active, 'actifs cette semaine'), m(s.sitesChecked ? s.sitesUp + '/' + s.sitesChecked : '—', 'sites en ligne'), m(s.ciFailing, 'CI en échec'), m(s.empty, 'dépôts vides'));
  $('eco-behind').replaceChildren(...s.mostBehind.map(r => el('li', {}, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', textContent: shortName(r.name) }), ' · ' + (r.empty ? 'dépôt vide' : size(r.size) + ' · ' + when(r.days)) + ' · indice ' + lagScore(r))));
}
function card(r) {
  const site = state.sites[r.name], ci = r.name in state.ci ? ciStatus(state.ci[r.name]) : null;
  const badges = el('div', { className: 'eco-badges' },
    el('span', { className: 'eco-badge f-' + r.freshness.replace(' ', '-'), textContent: r.freshness }),
    r.site ? el('span', { className: 'eco-badge ' + (site ? (site.up ? 'ok' : 'bad') : 'none'), textContent: site ? (site.up ? 'site en ligne · ' + site.ms + ' ms' : 'site injoignable') : 'site non testé' }) : el('span', { className: 'eco-badge none', textContent: 'app native' }),
    ci ? el('a', { className: 'eco-badge ' + ci.tone, href: state.ci[r.name]?.url || r.url + '/actions', target: '_blank', rel: 'noopener noreferrer', textContent: 'CI ' + ci.label.toLowerCase() }) : null);
  const links = el('div', { className: 'links' }, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Dépôt' }),
    r.site ? el('a', { href: r.site, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ouvrir le site' }) : null,
    el('button', { type: 'button', className: 'eco-mini', textContent: 'CI', title: 'Vérifier la CI de ce dépôt', onclick: () => checkCI(r) }));
  const art = el('article', { className: 'card eco-card' },
    el('div', { className: 'head' }, el('h3', { textContent: shortName(r.name) }), el('span', { className: 'pill', textContent: r.category })),
    el('p', { textContent: r.description || (r.empty ? 'Dépôt vide : aucun contenu publié.' : 'Pas de description.') }),
    badges, el('small', { textContent: 'Mis à jour ' + when(r.days) + ' · ' + size(r.size) + (r.openIssues ? ' · ' + r.openIssues + ' issue(s) / PR ouverte(s)' : '') }), links);
  art.dataset.repo = r.name; return art;
}
function renderCard(r) { const old = document.querySelector(`.eco-card[data-repo="${CSS.escape(r.name)}"]`); if (old) old.replaceWith(card(r)); }
function render() { renderMetrics(); const list = filterRepos(state.repos, current()); $('eco-grid').replaceChildren(...(list.length ? list.map(card) : [el('p', { textContent: state.repos.length ? 'Aucun dépôt ne correspond.' : '' })])); }

for (const id of ['eco-search', 'eco-cat', 'eco-sort']) $(id).addEventListener('input', render);
$('eco-refresh').onclick = () => loadRepos(true);
$('eco-sites').onclick = checkSites;
$('eco-ci').onclick = () => checkCI();
loadRepos().then(() => { if (!Object.keys(state.sites).length) checkSites(); });
