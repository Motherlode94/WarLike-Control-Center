// WarLike Control Center — logique du tableau de bord de l'écosystème (sans navigateur, testée).
// Données publiques uniquement : API GitHub sans jeton et disponibilité des sites. Aucun secret.
// CC.03 : un indicateur non vérifié n'est jamais compté comme une réussite, et les adresses
// des sites viennent du registre des déploiements déclarés, jamais du nom des dépôts.
import { DECLARED_DEPLOYMENTS, deploymentsByRepo } from './deployments.mjs';

export const OWNER = 'Motherlode94';
export const API = 'https://api.github.com';

const CATEGORIES = [
  ['Création', ['engine', 'studio', 'modeliser', 'rig-studio', 'monteur', 'virtual-idols', 'themes', 'asset-stores', 'library']],
  ['Contenu', ['ebook', 'bible-', 'academy', 'radio', 'records', 'music-industry-center', 'heliana']],
  ['Plateforme', ['server', 'mcp', 'heart', 'hub', 'one', 'control-center', 'node', 'online', 'tower', 'networks', 'telecom', 'browser', 'crypte']],
  ['Bureau', ['business', 'mail', 'chat', 'pdf', 'misc']],
  ['Natif', ['osa', 'osw', 'android-hub']],
];

export const slug = repo => String(repo).toLowerCase();
export const shortName = repo => String(repo).replace(/^warlike-?/i, '').replace(/-$/, '') || repo;
export function category(repo) { const s = slug(repo).replace(/^warlike-?/, ''); return CATEGORIES.find(([, l]) => l.includes(s))?.[0] ?? 'Autre'; }
let byRepo = deploymentsByRepo(DECLARED_DEPLOYMENTS);
/** Replaces the declared registry (e.g. with WarLike Server's live registry). */
export function setDeployments(list) { byRepo = deploymentsByRepo(Array.isArray(list) ? list : DECLARED_DEPLOYMENTS); }
/** Declared deployments of a repository (possibly several), or none. */
export function deploymentsFor(repo) { return byRepo.get(slug(repo)) || []; }
export function siteUrl(repo) { return deploymentsFor(repo)[0]?.url ?? null; }

export function daysSince(iso, now = Date.now()) { const t = Date.parse(iso); return Number.isFinite(t) ? Math.floor((now - t) / 86400000) : null; }
export function freshness(days) { return days === null ? 'inconnu' : days <= 1 ? 'actif' : days <= 7 ? 'récent' : days <= 30 ? 'calme' : 'en sommeil'; }

// Ne garde que les dépôts WarLike, avec les champs utiles au tableau de bord.
export function normalizeRepos(list, now = Date.now()) {
  if (!Array.isArray(list)) throw Error('Réponse GitHub inattendue');
  return list.filter(r => r && /^war/i.test(r.name) && !r.fork).map(r => {
    const days = daysSince(r.pushed_at, now);
    return { name: r.name, description: r.description || '', size: r.size || 0, pushedAt: r.pushed_at, days, freshness: freshness(days),
      openIssues: r.open_issues_count || 0, empty: (r.size || 0) === 0, archived: !!r.archived, defaultBranch: r.default_branch || 'main',
      url: r.html_url, site: siteUrl(r.name), category: category(r.name), language: typeof r.language === 'string' ? r.language : '' };
  });
}

// Indice de retard : petit dépôt et peu d'activité récente = plus en retard (0 à 100).
export function lagScore(r) {
  if (r.empty) return 100;
  const sizeTerm = Math.max(0, 1 - Math.log10(Math.max(1, r.size)) / 4) * 70; // 1 Mo ≈ 17, 10 Ko ≈ 52
  const ageTerm = Math.min(30, (r.days ?? 30)) / 30 * 30;
  return Math.round(sizeTerm + ageTerm);
}

export function ciStatus(run) {
  // null = vérifié : aucune exécution sur la branche principale. Non vérifié = absent de la table (ciText).
  if (!run) return { label: 'Aucune exécution', tone: 'none' };
  if (run.status !== 'completed') return { label: 'En cours', tone: 'pending' };
  return { success: { label: 'Réussie', tone: 'ok' }, failure: { label: 'Échec', tone: 'bad' }, cancelled: { label: 'Annulée', tone: 'none' }, skipped: { label: 'Ignorée', tone: 'none' }, timed_out: { label: 'Délai dépassé', tone: 'bad' } }[run.conclusion] ?? { label: run.conclusion || 'Inconnue', tone: 'none' };
}

export function rateLimit(headers) {
  const get = k => (typeof headers?.get === 'function' ? headers.get(k) : headers?.[k]);
  const remaining = Number(get('x-ratelimit-remaining')), reset = Number(get('x-ratelimit-reset'));
  return { remaining: Number.isFinite(remaining) ? remaining : null, reset: Number.isFinite(reset) ? new Date(reset * 1000) : null };
}

export function summarize(repos, sites = {}, ci = {}) {
  const declared = repos.filter(r => r.site), checked = declared.filter(r => sites[r.name]);
  const ciChecked = repos.filter(r => r.name in ci), tones = ciChecked.map(r => ciStatus(ci[r.name]).tone);
  return {
    repos: repos.length,
    active: repos.filter(r => r.days !== null && r.days <= 7).length,
    // Réseau uniquement : une réponse (opaque) du navigateur ne prouve ni le code HTTP ni la santé de l'application.
    sitesDeclared: declared.length, sitesChecked: checked.length, sitesNotChecked: declared.length - checked.length,
    sitesUp: checked.filter(r => sites[r.name].up).length, sitesDown: checked.filter(r => !sites[r.name].up).length,
    noDeployment: repos.length - declared.length,
    ciChecked: ciChecked.length, ciNotChecked: repos.length - ciChecked.length,
    ciFailing: tones.filter(t => t === 'bad').length, ciPassing: tones.filter(t => t === 'ok').length, ciRunning: tones.filter(t => t === 'pending').length,
    empty: repos.filter(r => r.empty).length,
    mostBehind: [...repos].sort((a, b) => lagScore(b) - lagScore(a) || a.name.localeCompare(b.name)).slice(0, 5),
  };
}
/** Texte d'un indicateur CI qui ne confond jamais « aucun échec » et « non vérifié ». */
export function ciSummaryText(s) {
  if (!s.ciChecked) return 'CI non vérifiées (' + s.ciNotChecked + ')';
  return s.ciFailing + ' CI en échec · ' + s.ciPassing + ' réussie(s) · ' + s.ciNotChecked + ' non vérifiée(s)';
}
export function sitesSummaryText(s) {
  if (!s.sitesChecked) return s.sitesDeclared + ' déploiement(s) déclaré(s), non testés';
  return s.sitesUp + '/' + s.sitesChecked + ' réponses réseau · ' + s.sitesNotChecked + ' non testé(s) · ' + s.noDeployment + ' dépôt(s) sans déploiement déclaré';
}

// États proposés dans le filtre « État ». Un état qui dépend d'un test (site, CI, PR) ne retient que les dépôts déjà testés.
export const STATES = { pinned: 'Épinglés', pulls: 'Avec PR ouverte', 'site-down': 'Sans réponse réseau', 'site-unchecked': 'Site non testé', 'ci-bad': 'CI en échec', 'ci-unchecked': 'CI non vérifiée', 'no-deployment': 'Sans déploiement déclaré', sleeping: 'En sommeil', empty: 'Dépôts vides' };
export function matchesState(r, state, { sites = {}, ci = {}, pulls = [], pins = [] } = {}) {
  if (!state) return true;
  if (state === 'pinned') return pins.includes(r.name);
  if (state === 'pulls') return pulls.some(p => p.repo === r.name);
  if (state === 'site-down') return !!r.site && !!sites[r.name] && !sites[r.name].up;
  if (state === 'site-unchecked') return !!r.site && !sites[r.name];
  if (state === 'ci-bad') return !!ci[r.name] && ciStatus(ci[r.name]).tone === 'bad';
  if (state === 'ci-unchecked') return !(r.name in ci);
  if (state === 'no-deployment') return !r.site;
  if (state === 'sleeping') return r.freshness === 'en sommeil';
  if (state === 'empty') return r.empty;
  return true;
}
// Les dépôts épinglés passent en tête, puis le tri demandé s'applique.
export function filterRepos(repos, { q = '', cat = '', sort = 'recent', state = '' } = {}, ctx = {}) {
  const n = q.toLocaleLowerCase('fr').trim(), pins = ctx.pins || [];
  const out = repos.filter(r => (!cat || r.category === cat) && matchesState(r, state, ctx) && (!n || (r.name + ' ' + r.description + ' ' + (r.language || '')).toLocaleLowerCase('fr').includes(n)));
  const by = { recent: (a, b) => (a.days ?? 1e9) - (b.days ?? 1e9), name: (a, b) => a.name.localeCompare(b.name), lag: (a, b) => lagScore(b) - lagScore(a), size: (a, b) => b.size - a.size }[sort] ?? (() => 0);
  return out.sort((a, b) => pins.includes(b.name) - pins.includes(a.name) || by(a, b));
}

// Épingles : liste de noms de dépôts, sans doublon (50 au plus).
export function togglePin(pins, name) { const list = Array.isArray(pins) ? pins.filter(x => typeof x === 'string') : []; return list.includes(name) ? list.filter(x => x !== name) : [...list, name].slice(-50); }

// PR ouvertes de tout le compte, lues en une seule requête de recherche publique.
export const PULLS_QUERY = `/search/issues?q=${encodeURIComponent('user:' + OWNER + ' is:pr is:open archived:false')}&per_page=100&sort=created&order=asc`;
export function normalizePulls(response, now = Date.now()) {
  if (!response || !Array.isArray(response.items)) throw Error('Réponse GitHub inattendue');
  return response.items.filter(i => i && i.pull_request && typeof i.repository_url === 'string').map(i => {
    const repo = i.repository_url.split('/').pop();
    return { repo, number: i.number, title: String(i.title || ''), url: i.html_url, createdAt: i.created_at, days: daysSince(i.created_at, now), draft: !!i.draft };
  }).filter(p => /^war/i.test(p.repo)).sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || a.repo.localeCompare(b.repo) || a.number - b.number);
}
export function pullsFor(pulls, name) { return pulls.filter(p => p.repo === name); }

// Historique de disponibilité : les `max` derniers tests de chaque site.
export function recordSiteCheck(history, name, result, max = 10) {
  const past = Array.isArray(history?.[name]) ? history[name] : [];
  return { ...(history || {}), [name]: [...past, { up: !!result.up, at: result.at }].slice(-max) };
}
export function uptime(checks) {
  const list = Array.isArray(checks) ? checks : [], up = list.filter(c => c.up).length;
  return { up, total: list.length, percent: list.length ? Math.round(up / list.length * 100) : null };
}

// Synthèse par catégorie.
export function byCategory(repos, sites = {}) {
  const map = new Map();
  for (const r of repos) { const c = map.get(r.category) || { category: r.category, repos: 0, active: 0, sitesUp: 0, sitesChecked: 0, size: 0 }; c.repos++; c.size += r.size; if (r.days !== null && r.days <= 7) c.active++; if (r.site && sites[r.name]) { c.sitesChecked++; if (sites[r.name].up) c.sitesUp++; } map.set(r.category, c); }
  return [...map.values()].sort((a, b) => b.repos - a.repos || a.category.localeCompare(b.category, 'fr'));
}

// Exports de la liste affichée.
const siteText = (r, sites) => !r.site ? 'aucun déploiement déclaré' : !sites[r.name] ? 'non testé' : sites[r.name].up ? 'réponse réseau' : 'aucune réponse réseau';
const ciText = (r, ci) => r.name in ci ? ciStatus(ci[r.name]).label : 'non vérifiée';
const cell = v => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCsv(repos, { sites = {}, ci = {}, pulls = [] } = {}) {
  const rows = [['Dépôt', 'Catégorie', 'Langage', 'Taille (Ko)', 'Dernière mise à jour', 'Jours', 'Site', 'CI', 'PR ouvertes', 'Indice de retard', 'Adresse']];
  for (const r of repos) rows.push([r.name, r.category, r.language || '', r.size, (r.pushedAt || '').slice(0, 10), r.days ?? '', siteText(r, sites), ciText(r, ci), pullsFor(pulls, r.name).length, lagScore(r), r.url || '']);
  return '\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
const ago = d => d === null ? '' : d === 0 ? 'aujourd’hui' : d === 1 ? 'hier' : 'il y a ' + d + ' j';
export function toMarkdown(repos, { sites = {}, ci = {}, pulls = [] } = {}, now = new Date()) {
  const s = summarize(repos, sites, ci), shown = new Set(repos.map(r => r.name)), open = pulls.filter(p => shown.has(p.repo)), safe = t => String(t).replace(/[|\n\r]/g, ' ');
  const lines = [`# Écosystème WarLike — ${now.toISOString().slice(0, 10)}`, '', `${s.repos} dépôts publics · ${s.active} actifs cette semaine · ${sitesSummaryText(s)} · ${ciSummaryText(s)} · ${open.length} PR ouverte(s)`, '',
    '| Dépôt | Catégorie | Mise à jour | Site | CI | PR |', '| --- | --- | --- | --- | --- | --- |',
    ...repos.map(r => `| ${safe(shortName(r.name))} | ${r.category} | ${ago(r.days) || '—'} | ${siteText(r, sites)} | ${ciText(r, ci)} | ${pullsFor(pulls, r.name).length} |`)];
  if (open.length) lines.push('', '## PR ouvertes', ...open.map(p => `- ${safe(shortName(p.repo))} #${p.number} — ${safe(p.title)}${p.draft ? ' (brouillon)' : ''} · ${ago(p.days)}`));
  return lines.join('\n');
}

// Cache local avec date d'expiration, pour ménager la limite de 60 requêtes / heure de l'API publique.
export function cacheGet(storage, key, now = Date.now()) { try { const v = JSON.parse(storage.getItem('wlcc:' + key)); return v && v.exp > now ? v.data : null; } catch { return null; } }
export function cacheSet(storage, key, data, ttlMs, now = Date.now()) { try { storage.setItem('wlcc:' + key, JSON.stringify({ exp: now + ttlMs, data })); } catch { /* stockage plein ou désactivé */ } }
