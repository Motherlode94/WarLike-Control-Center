import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeConnector, STATE_LABELS} from '../connector-states.mjs';
test('without a Server session every connector is shown as not verified', () => {
  assert.equal(describeConnector({state: 'operational', lastCheck: {checkedAt: Date.now()}}, {connected: false}).label, 'Non vérifié');
});
test('operational needs a proof timestamp; unknown states fall back to not verified', () => {
  assert.equal(describeConnector({state: 'operational', lastCheck: null}, {connected: true}).label, 'Non vérifié');
  assert.match(describeConnector({state: 'operational', lastCheck: {checkedAt: Date.now()}}, {connected: true}).label, /^Opérationnel · vérifié le/);
  assert.equal(describeConnector({state: 'connected'}, {connected: true}).label, 'Non vérifié');
  for (const s of ['not_configured', 'degraded', 'unavailable', 'revoked']) assert.equal(describeConnector({state: s}, {connected: true}).label, STATE_LABELS[s]);
});
test('the static page never claims a connector is operational', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [, label] of html.matchAll(/class="pill"[^>]*>([^<]*)/g)) assert.ok(["Non vérifié", "Spécification"].includes(label), label);
  for (const id of ['github', 'linear', 'slack', 'cloudflare', 'openai', 'anthropic', 'meshy']) assert.match(html, new RegExp(`data-connector="${id}"`));
});
