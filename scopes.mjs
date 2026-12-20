// CC.03 — text of the scope panel. GitHub, Hub and Linear are counted separately and
// never assumed to be the same set; a source that was not read says "non vérifié".
const presence = { present: 'présent', absent: 'absent', not_checked: 'non vérifié', not_found_incomplete: 'non trouvé (liste incomplète)' };
const count = (list, key, value) => list.filter(d => d?.[key]?.state === value).length;
export function describeScopes(rec, deployments = []) {
  const lines = [];
  if (!rec) lines.push('Réconciliation : portée globale (*) requise sur WarLike Server.');
  else {
    const g = rec.scopes?.github, h = rec.scopes?.hub, l = rec.scopes?.linear;
    lines.push(g?.checked ? `GitHub (authentifié) : ${g.accessible} dépôts accessibles dont ${g.private} privé(s), ${g.warlikePrefixed} nommés « WarLike »${g.complete ? '' : ' — liste incomplète'}.` : 'GitHub (authentifié) : inventaire non synchronisé.');
    lines.push(`Hub : ${h?.declaredDeployments ?? 0} déploiements déclarés, ${h?.withProposedRepo ?? 0} avec un dépôt proposé (aucun confirmé)${rec.hubWithoutRepo?.length ? ' ; sans dépôt : ' + rec.hubWithoutRepo.map(x => x.id).join(', ') : ''}.`);
    lines.push(l?.checked ? `Linear : ${l.projects} projets, ${l.referencedRepos} dépôts référencés${l.complete ? '' : ' — lecture incomplète' + (l.error ? ' (' + l.error + ')' : '')}.` : 'Linear : non vérifié (connecteur ou synchronisation absents).');
    lines.push('Ces trois périmètres sont comparés, pas supposés identiques.');
    for (const w of rec.watch || []) lines.push(`${w.repo.split('/').pop()} — GitHub : ${presence[w.github] ?? 'non vérifié'}${w.visibility ? ' (' + (w.visibility === 'private' ? 'privé' : 'public') + ')' : ''} · Hub : ${w.hub.length ? w.hub.join(', ') : 'aucun déploiement déclaré'} · Linear : ${presence[w.linear] ?? 'non vérifié'}.`);
  }
  if (deployments.length) {
    const n = deployments.length;
    lines.push(`Déploiements (${n}) — HTTP vu par Server : ${count(deployments, 'http', 'reachable')} joignables, ${count(deployments, 'http', 'http_error')} en erreur HTTP, ${count(deployments, 'http', 'unreachable')} sans réponse, ${count(deployments, 'http', 'not_checked')} non testés.`);
    lines.push(`Santé API : ${count(deployments, 'api', 'healthy')} saine(s), ${count(deployments, 'api', 'unhealthy') + count(deployments, 'api', 'invalid_response') + count(deployments, 'api', 'unreachable')} en défaut, ${count(deployments, 'api', 'not_checked')} non vérifiée(s), ${count(deployments, 'api', 'not_applicable')} sans point de santé déclaré.`);
    lines.push(`État Cloudflare : ${count(deployments, 'deployment', 'unverified')} non vérifié(s) (connecteur Cloudflare, lot CC.06).`);
  }
  return lines;
}
