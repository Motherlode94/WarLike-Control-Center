// CC.01 — PKCE client: bearer in memory only, origin checks, expiry and revocation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createControlClient, CONTROL_ORIGIN, SERVER_ORIGIN} from '../control-auth.mjs';
import {webcrypto} from 'node:crypto';

function fakeWindow(origin = CONTROL_ORIGIN, hash = '') {
  const store = new Map(), assigned = [];
  const win = {
    crypto: webcrypto, assigned, store,
    sessionStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
    location: {origin, pathname: '/', search: '', hash, assign: url => assigned.push(url)},
    history: {replaceState: () => { win.location.hash = ''; }},
  };
  return win;
}
function fakeServer({expiresAt, meStatus = 200} = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({url, init});
    const path = new URL(url).pathname, json = (body, status = 200) => ({ok: status < 400, status, json: async () => body});
    if (path === '/api/control/exchange') return json({token: 't'.repeat(43), expiresAt});
    if (path === '/api/control/me') return meStatus === 200 ? json({userId: 'WL-A', displayName: 'Alice', role: 'viewer', projects: ['github:x/y']}) : json({error: 'Session révoquée'}, meStatus);
    if (path === '/api/control/revoke') return json({revoked: true});
    return json({error: 'Route introuvable.'}, 404);
  };
  return {fetchImpl, calls};
}
async function connected(opts = {}) {
  let t = 1_000_000;
  const win = fakeWindow(), server = fakeServer({expiresAt: t + 3600_000, ...opts}), changes = [];
  const client = createControlClient({win, fetchImpl: server.fetchImpl, now: () => t, onChange: c => changes.push(c)});
  await client.connect();
  const target = new URL(win.assigned[0]);
  const saved = JSON.parse(win.store.get('warlike-control-pkce'));
  win.location.hash = '#warlike_control_code=' + 'c'.repeat(43) + '&state=' + saved.state;
  return {client, win, server, changes, target, saved, advance: ms => { t += ms; }};
}

test('connect sends only a PKCE challenge to Server and keeps the verifier in sessionStorage', async () => {
  const {target, saved, win} = await connected();
  assert.equal(target.origin, SERVER_ORIGIN); assert.equal(target.pathname, '/connect/control');
  assert.match(target.searchParams.get('challenge'), /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(target.searchParams.get('challenge'), saved.verifier);
  assert.ok(!win.assigned[0].includes(saved.verifier));
});
test('connect refuses to run from another origin', async () => {
  const client = createControlClient({win: fakeWindow('https://evil.test'), fetchImpl: async () => { throw Error('no network'); }});
  await assert.rejects(client.connect(), /uniquement depuis/);
});
test('complete exchanges the code, cleans the URL, keeps the bearer in memory and omits credentials', async () => {
  const {client, win, server} = await connected();
  const profile = await client.complete();
  assert.equal(profile.role, 'viewer'); assert.equal(win.location.hash, ''); assert.equal(client.connected, true);
  assert.equal(win.store.size, 0, 'nothing left in sessionStorage');
  for (const {init} of server.calls) { assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'error'); }
  assert.equal(server.calls[1].init.headers.Authorization, 'Bearer ' + 't'.repeat(43));
  assert.ok(![...win.store.values()].some(v => v.includes('t'.repeat(43))));
});
test('a tampered state, a stale request or a missing verifier are rejected before any network call', async () => {
  const {client, win, server} = await connected();
  win.location.hash = '#warlike_control_code=' + 'c'.repeat(43) + '&state=forged';
  await assert.rejects(client.complete(), /état invalide/); assert.equal(server.calls.length, 0);
  const second = await connected(); second.advance(600_001);
  await assert.rejects(second.client.complete(), /expirée/); assert.equal(second.server.calls.length, 0);
});
test('expiry and Server-side revocation clear the in-memory session', async () => {
  const a = await connected(); await a.client.complete(); a.advance(3600_000);
  await assert.rejects(a.client.request('/me'), e => e.status === 401); assert.equal(a.client.connected, false);
  assert.equal(a.changes.at(-1).reason, 'expired');
  const b = await connected({meStatus: 401}); await assert.rejects(b.client.complete(), /révoquée/);
  assert.equal(b.client.connected, false); assert.equal(b.changes.at(-1).reason, 'revoked');
});
test('disconnect revokes on Server and forgets the bearer', async () => {
  const {client, server} = await connected(); await client.complete();
  await client.disconnect();
  assert.equal(server.calls.at(-1).url, SERVER_ORIGIN + '/api/control/revoke'); assert.equal(client.connected, false);
  await assert.rejects(client.request('/me'), e => e.status === 401);
});
test('no page script stores a bearer in localStorage and the PR watch never uses same-origin cookies', () => {
  for (const file of ['control-auth.mjs', 'control-session.js', 'github-pr-watch-dashboard.js']) assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), /localStorage/, file);
  const pr = readFileSync(new URL('../github-pr-watch-dashboard.js', import.meta.url), 'utf8');
  assert.doesNotMatch(pr, /credentials:\s*'same-origin'|fetch\('\/api\//);
});
test('the security policy only lets the page reach GitHub, WarLike Server and pages.dev sites', () => {
  const policy = readFileSync(new URL('../_headers', import.meta.url), 'utf8').match(/Content-Security-Policy: (.+)/)[1];
  const connect = policy.match(/connect-src ([^;]+)/)[1].split(' ');
  assert.deepEqual(connect, ["'self'", 'https://api.github.com', 'https://warlike-server.pages.dev', 'https://*.pages.dev']);
});
