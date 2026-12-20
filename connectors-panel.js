// CC.02 — connector cards fed by WarLike Server. Read requires a Control session;
// "Vérifier" is shown only when Server grants connectors.verify.
import {client, onSession} from './control-session.js';
import {describeConnector} from './connector-states.mjs';
const cards = () => [...document.querySelectorAll('[data-connector]')];
const note = document.getElementById('connectors-note'), refresh = document.getElementById('connectors-refresh');
function paint(byId) {
  const canVerify = client.connected && client.profile?.permissions?.some(p => p.action === 'connectors.verify');
  for (const card of cards()) {
    const id = card.dataset.connector, view = describeConnector(byId?.get(id), {connected: client.connected && !!byId});
    const pill = card.querySelector('.pill'); pill.textContent = view.label; pill.dataset.state = view.tone; pill.title = view.detail;
    let btn = card.querySelector('button[data-verify]');
    if (canVerify && byId?.get(id)?.configured) {
      if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.dataset.verify = id; btn.textContent = 'Vérifier la connexion'; card.append(btn);
        btn.addEventListener('click', async () => { btn.disabled = true; try { await client.request('/connectors/' + encodeURIComponent(id) + '/verify', {method: 'POST', body: {}}); await load(); } catch (e) { note.textContent = e.message; } finally { btn.disabled = false; } }); }
    } else btn?.remove();
  }
}
async function load() {
  if (!client.connected) { refresh.hidden = true; note.textContent = 'États non vérifiés : connecte-toi à WarLike Server pour lire les preuves de connexion. Les secrets restent sur le serveur.'; paint(null); return; }
  refresh.hidden = false;
  try {
    const data = await client.request('/connectors');
    paint(new Map((data.connectors || []).map(c => [c.id, c])));
    note.textContent = 'États lus sur WarLike Server. « Opérationnel » signifie une vérification réelle de moins d’une heure.';
  } catch (e) { paint(null); note.textContent = (e.status === 404 ? 'Registre des connecteurs indisponible sur ce Server' : e.message) + '. États affichés comme non vérifiés.'; }
}
refresh.addEventListener('click', load);
onSession(load);
