// CC.02 — how connector states from WarLike Server are shown. Anything unknown or
// unproven is shown as not verified: absence of failure is never shown as success.
export const STATE_LABELS = Object.freeze({
  not_configured: 'Non configuré', unverified: 'Non vérifié', operational: 'Opérationnel',
  degraded: 'Dégradé', unavailable: 'Indisponible', revoked: 'Révoqué',
});
export function describeConnector(c, {connected}) {
  if (!connected || !c) return {label: 'Non vérifié', tone: 'unknown', detail: 'Connexion WarLike Server requise pour lire les preuves.'};
  const state = Object.hasOwn(STATE_LABELS, c.state) ? c.state : 'unverified';
  const at = c.lastCheck && Number.isFinite(c.lastCheck.checkedAt) ? new Date(c.lastCheck.checkedAt).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'}) : null;
  // "Opérationnel" requires Server's own proof timestamp.
  if (state === 'operational' && !at) return {label: 'Non vérifié', tone: 'unknown', detail: 'Preuve de connexion absente.'};
  return {label: STATE_LABELS[state] + (state === 'operational' ? ' · vérifié le ' + at : ''), tone: state, detail: String(c.reason || '').slice(0, 300)};
}
