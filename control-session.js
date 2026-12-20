// CC.01 — session bar: connection, disconnection, expiry and revocation by WarLike Server.
// The bearer stays inside control-auth.mjs (memory). Nothing is written to persistent browser storage.
import {createControlClient} from './control-auth.mjs';
const el = id => document.getElementById(id);
const listeners = new Set();
export const onSession = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const reasons = {expired: 'Session expirée : reconnecte-toi.', revoked: 'Session révoquée ou refusée par WarLike Server.', logout: 'Déconnecté.'};
function render(change = {}) {
  const box = el('session-status'), login = el('session-login'), logout = el('session-logout');
  if (!box) return;
  if (client.connected && client.profile) {
    const p = client.profile, until = new Date(client.expiresAt).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    box.textContent = `${p.displayName} · rôle ${p.role} · ${p.projects.includes('*') ? 'tous les projets' : p.projects.length + ' projet(s)'} · expire à ${until}`;
    login.hidden = true; logout.hidden = false;
  } else {
    box.textContent = reasons[change.reason] || 'Non connecté à WarLike Server.';
    login.hidden = false; logout.hidden = true;
  }
  for (const fn of listeners) fn(change);
}
export const client = createControlClient({win: window, onChange: render});
el('session-login')?.addEventListener('click', () => client.connect().catch(e => { el('session-status').textContent = e.message; }));
el('session-logout')?.addEventListener('click', () => client.disconnect().catch(() => {}).finally(() => render({reason: 'logout'})));
client.complete().then(() => render()).catch(e => { render(); el('session-status').textContent = e.message; });
