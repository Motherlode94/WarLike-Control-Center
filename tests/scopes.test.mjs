import test from 'node:test';
import assert from 'node:assert/strict';
import { describeScopes } from '../scopes.mjs';
import { DECLARED_DEPLOYMENTS } from '../deployments.mjs';
test('scopes are reported separately and unread sources say "non vérifié"', () => {
  const rec = { scopes: { github: { checked: true, complete: true, accessible: 49, private: 1, warlikePrefixed: 43 }, hub: { declaredDeployments: 32, withProposedRepo: 30 }, linear: { checked: false } },
    hubWithoutRepo: [{ id: 'games' }, { id: 'visual-code' }],
    watch: [{ repo: 'Motherlode94/WarLike_DeskTop', github: 'present', visibility: 'private', hub: [], linear: 'not_checked' }, { repo: 'Motherlode94/WarScripts', github: 'present', visibility: 'public', hub: ['warscripts'], linear: 'not_checked' }] };
  const text = describeScopes(rec, [{ http: { state: 'not_checked' }, api: { state: 'not_applicable' }, deployment: { state: 'unverified' } }]).join('\n');
  assert.match(text, /49 dépôts accessibles dont 1 privé\(s\), 43 nommés « WarLike »/);
  assert.match(text, /Linear : non vérifié/); assert.match(text, /pas supposés identiques/);
  assert.match(text, /WarLike_DeskTop — GitHub : présent \(privé\) · Hub : aucun déploiement déclaré · Linear : non vérifié/);
  assert.match(text, /sans dépôt : games, visual-code/); assert.match(text, /1 non testés/); assert.match(text, /1 non vérifié\(s\) \(connecteur Cloudflare/);
  assert.match(describeScopes(null).join(), /portée globale/);
});
test('the embedded deployment registry has real declared URLs only', () => {
  for (const d of DECLARED_DEPLOYMENTS) assert.match(d.url, /^https:\/\/[a-z0-9-]+\.pages\.dev\/$/);
  assert.ok(DECLARED_DEPLOYMENTS.some(d => d.url === 'https://game-hub-v2.pages.dev/' && d.repo === null));
  assert.ok(!DECLARED_DEPLOYMENTS.some(d => /desktop|bible|music-industry/i.test(d.url)), 'no URL invented from a repo name');
});
