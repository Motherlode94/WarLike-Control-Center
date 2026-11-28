// WarLike Control Center — logique du tableau de bord de l'écosystème (sans navigateur, testée).
// Données publiques uniquement : API GitHub sans jeton et disponibilité des sites. Aucun secret.

export const OWNER = 'Motherlode94';
export const API = 'https://api.github.com';

// Dépôts qui ne sont pas des sites web (applications natives, contenu ou dépôt vide).
const NATIVE = new Set(['warlike-osa', 'warlike-osw', 'warlike-android-hub']);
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
export function siteUrl(repo) { const s = slug(repo); return NATIVE.has(s) || !s.startsWith('warlike') ? null : 'https://' + s.replace(/-+$/, '') + '.pages.dev/'; }

export function daysSince(iso, now = Date.now()) { const t = Date.parse(iso); return Number.isFinite(t) ? Math.floor((now - t) / 86400000) : null; }
export function freshness(days) { return days === null ? 'inconnu' : days <= 1 ? 'actif' : days <= 7 ? 'récent' : days <= 30 ? 'calme' : 'en sommeil'; }

// Ne garde que les dépôts WarLike, avec les champs utiles au tableau de bord.
export function normalizeRepos(list, now = Date.now()) {
  if (!Array.isArray(list)) throw Error('Réponse GitHub inattendue');
  return list.filter(r => r && /^warlike/i.test(r.name) && !r.fork).map(r => {
    const days = daysSince(r.pushed_at, now);
    return { name: r.name, description: r.description || '', size: r.size || 0, pushedAt: r.pushed_at, days, freshness: freshness(days),
      openIssues: r.open_issues_count || 0, empty: (r.size || 0) === 0, archived: !!r.archived, defaultBranch: r.default_branch || 'main',
      url: r.html_url, site: siteUrl(r.name), category: category(r.name) };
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
  if (!run) return { label: 'Aucune CI', tone: 'none' };
  if (run.status !== 'completed') return { label: 'En cours', tone: 'pending' };
  return { success: { label: 'Réussie', tone: 'ok' }, failure: { label: 'Échec', tone: 'bad' }, cancelled: { label: 'Annulée', tone: 'none' }, skipped: { label: 'Ignorée', tone: 'none' }, timed_out: { label: 'Délai dépassé', tone: 'bad' } }[run.conclusion] ?? { label: run.conclusion || 'Inconnue', tone: 'none' };
}

export function rateLimit(headers) {
  const get = k => (typeof headers?.get === 'function' ? headers.get(k) : headers?.[k]);
  const remaining = Number(get('x-ratelimit-remaining')), reset = Number(get('x-ratelimit-reset'));
  return { remaining: Number.isFinite(remaining) ? remaining : null, reset: Number.isFinite(reset) ? new Date(reset * 1000) : null };
}

export function summarize(repos, sites = {}, ci = {}) {
  const checked = repos.filter(r => r.site && sites[r.name]);
  return {
    repos: repos.length,
    active: repos.filter(r => r.days !== null && r.days <= 7).length,
    sitesUp: checked.filter(r => sites[r.name].up).length, sitesChecked: checked.length,
    ciFailing: Object.values(ci).filter(c => c && ciStatus(c).tone === 'bad').length,
    empty: repos.filter(r => r.empty).length,
    mostBehind: [...repos].sort((a, b) => lagScore(b) - lagScore(a) || a.name.localeCompare(b.name)).slice(0, 5),
  };
}

export function filterRepos(repos, { q = '', cat = '', sort = 'recent' } = {}) {
  const n = q.toLocaleLowerCase('fr').trim();
  const out = repos.filter(r => (!cat || r.category === cat) && (!n || (r.name + ' ' + r.description).toLocaleLowerCase('fr').includes(n)));
  const by = { recent: (a, b) => (a.days ?? 1e9) - (b.days ?? 1e9), name: (a, b) => a.name.localeCompare(b.name), lag: (a, b) => lagScore(b) - lagScore(a), size: (a, b) => b.size - a.size }[sort] ?? (() => 0);
  return out.sort(by);
}

// Cache local avec date d'expiration, pour ménager la limite de 60 requêtes / heure de l'API publique.
export function cacheGet(storage, key, now = Date.now()) { try { const v = JSON.parse(storage.getItem('wlcc:' + key)); return v && v.exp > now ? v.data : null; } catch { return null; } }
export function cacheSet(storage, key, data, ttlMs, now = Date.now()) { try { storage.setItem('wlcc:' + key, JSON.stringify({ exp: now + ttlMs, data })); } catch { /* stockage plein ou désactivé */ } }
