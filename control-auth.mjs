// CC.01 — PKCE client for WarLike Server (contract: WarLike-Server docs/control-center-api.md).
// The bearer lives only in this closure (memory). sessionStorage holds the temporary
// PKCE verifier/state, never the bearer. No cookie is sent to Server (credentials:'omit').
export const CONTROL_ORIGIN = 'https://warlike-control-center.pages.dev';
export const SERVER_ORIGIN = 'https://warlike-server.pages.dev';
const KEY = 'warlike-control-pkce';
const PENDING_MAX_AGE = 600_000;

const b64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export function createControlClient({
  serverOrigin = SERVER_ORIGIN,
  expectedOrigin = CONTROL_ORIGIN,
  win = globalThis,
  fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
  onChange = () => {},
} = {}) {
  const server = new URL(serverOrigin);
  if (server.protocol !== 'https:' || server.origin !== serverOrigin) throw Error('Configuration WarLike invalide.');
  let token = null, expiresAt = 0, profile = null, timer = null;

  function clear(reason) {
    const had = token !== null;
    token = null; expiresAt = 0; profile = null;
    if (timer) { clearTimeout(timer); timer = null; }
    if (had || reason) onChange({ connected: false, reason });
  }
  function schedule() {
    if (timer) clearTimeout(timer);
    const delay = Math.max(0, Math.min(expiresAt - now(), 2 ** 31 - 1));
    timer = setTimeout(() => clear('expired'), delay);
    timer.unref?.();
  }
  async function call(path, { method = 'GET', body, authenticated = true } = {}) {
    if (authenticated && (!token || now() >= expiresAt)) { clear(token ? 'expired' : undefined); const e = Error('Connexion WarLike requise.'); e.status = 401; throw e; }
    const response = await fetchImpl(serverOrigin + '/api/control' + path, {
      method, credentials: 'omit', redirect: 'error', cache: 'no-store', mode: 'cors',
      headers: { Accept: 'application/json', ...(authenticated ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    let data = null; try { data = await response.json(); } catch { /* non-JSON */ }
    if (!response.ok) {
      // 401 = expired or revoked by Server (password change, suspension, rights change).
      if (response.status === 401 && authenticated) clear('revoked');
      const e = Error((data && typeof data.error === 'string' && data.error) || 'Requête WarLike refusée (HTTP ' + response.status + ').');
      e.status = response.status; throw e;
    }
    return data;
  }

  return {
    get connected() { return token !== null && now() < expiresAt; },
    get profile() { return profile; },
    get expiresAt() { return expiresAt; },
    async connect() {
      if (win.location.origin !== expectedOrigin) throw Error('Connexion possible uniquement depuis ' + expectedOrigin + '.');
      const verifier = b64url(win.crypto.getRandomValues(new Uint8Array(32))), state = b64url(win.crypto.getRandomValues(new Uint8Array(32)));
      const challenge = b64url(new Uint8Array(await win.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
      win.sessionStorage.setItem(KEY, JSON.stringify({ verifier, state, createdAt: now(), serverOrigin }));
      win.location.assign(serverOrigin + '/connect/control?challenge=' + encodeURIComponent(challenge) + '&state=' + encodeURIComponent(state));
    },
    /** Call once at start-up. Returns the profile when a code was in the URL fragment, else null. */
    async complete() {
      const fragment = new URLSearchParams(win.location.hash.slice(1));
      if (!fragment.has('warlike_control_code')) return null;
      // Remove the short-lived code from the address bar and history before any network call.
      win.history.replaceState(null, '', win.location.pathname + win.location.search);
      const saved = win.sessionStorage.getItem(KEY); win.sessionStorage.removeItem(KEY);
      let pending = null; try { pending = JSON.parse(saved); } catch { /* invalid */ }
      const t = now();
      if (!pending || fragment.get('state') !== pending.state || pending.serverOrigin !== serverOrigin || t - pending.createdAt > PENDING_MAX_AGE || pending.createdAt > t)
        throw Error('Association expirée ou état invalide. Recommence la connexion.');
      const issued = await call('/exchange', { method: 'POST', authenticated: false, body: { code: fragment.get('warlike_control_code'), verifier: pending.verifier } });
      if (!issued || typeof issued.token !== 'string' || !Number.isFinite(issued.expiresAt)) throw Error('Réponse d’association invalide.');
      token = issued.token; expiresAt = issued.expiresAt; schedule();
      profile = await call('/me');
      onChange({ connected: true, profile });
      return profile;
    },
    request: call,
    async disconnect() {
      try { if (token) await call('/revoke', { method: 'POST', body: {} }); }
      finally { win.sessionStorage.removeItem(KEY); clear('logout'); }
    },
  };
}
