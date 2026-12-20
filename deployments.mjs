// CC.03 — Declared deployments (copy of WarLike Server's registry, built from the Hub catalog).
// URLs are never derived from repository names. When a Server session is open, the
// console uses Server's live registry (GET /api/control/deployments) instead of this copy.
// The repository of each deployment is a proposal (repoConfirmed: false on Server).
export const DECLARED_DEPLOYMENTS = Object.freeze([
  {"id": "studio", "url": "https://warlike-studio.pages.dev/", "repo": "Motherlode94/WarLike-Studio", "healthPath": null},
  {"id": "engine", "url": "https://warlike-engine.pages.dev/", "repo": "Motherlode94/WarLike-Engine", "healthPath": null},
  {"id": "mail", "url": "https://warlike-mail.pages.dev/", "repo": "Motherlode94/WarLike-Mail", "healthPath": null},
  {"id": "node", "url": "https://warlike-node.pages.dev/", "repo": "Motherlode94/WarLike-Node", "healthPath": null},
  {"id": "monteur", "url": "https://warlike-monteur.pages.dev/", "repo": "Motherlode94/WarLike-Monteur", "healthPath": null},
  {"id": "library", "url": "https://warlike-library.pages.dev/", "repo": "Motherlode94/WarLike-Library", "healthPath": null},
  {"id": "modeliser", "url": "https://warlike-modeliser.pages.dev/", "repo": "Motherlode94/WarLike-Modeliser", "healthPath": null},
  {"id": "games", "url": "https://game-hub-v2.pages.dev/", "repo": null, "healthPath": null},
  {"id": "chat", "url": "https://warlike-chat.pages.dev/", "repo": "Motherlode94/WarLike-Chat", "healthPath": null},
  {"id": "radio", "url": "https://warlike-radio.pages.dev/", "repo": "Motherlode94/WarLike-Radio", "healthPath": null},
  {"id": "store", "url": "https://warlike-asset-stores.pages.dev/", "repo": "Motherlode94/WarLike-Asset-Stores", "healthPath": null},
  {"id": "misc", "url": "https://warlike-misc.pages.dev/", "repo": "Motherlode94/WarLike-MISC", "healthPath": null},
  {"id": "browser", "url": "https://warlike-browser.pages.dev/", "repo": "Motherlode94/Warlike-Browser", "healthPath": null},
  {"id": "android-hub", "url": "https://warlike-android-hub.pages.dev/", "repo": "Motherlode94/WarLike-Android-Hub", "healthPath": null},
  {"id": "heart", "url": "https://warlike-heart.pages.dev/", "repo": "Motherlode94/WarLike-Heart", "healthPath": null},
  {"id": "rig-studio", "url": "https://warlike-rig-studio.pages.dev/", "repo": "Motherlode94/WarLike-Rig-Studio", "healthPath": null},
  {"id": "ebook", "url": "https://warlike-ebook.pages.dev/", "repo": "Motherlode94/WarLike-Ebook", "healthPath": null},
  {"id": "academy", "url": "https://warlike-academy.pages.dev/", "repo": "Motherlode94/WarLike-Academy", "healthPath": null},
  {"id": "business", "url": "https://warlike-business.pages.dev/", "repo": "Motherlode94/WarLike-Business", "healthPath": null},
  {"id": "records", "url": "https://warlike-records.pages.dev/", "repo": "Motherlode94/WarLike-Records", "healthPath": null},
  {"id": "heliana", "url": "https://warlike-heliana.pages.dev/", "repo": "Motherlode94/WarLike-HelianA", "healthPath": null},
  {"id": "tower", "url": "https://warlike-tower.pages.dev/", "repo": "Motherlode94/WarLike-Tower", "healthPath": null},
  {"id": "networks", "url": "https://warlike-networks.pages.dev/", "repo": "Motherlode94/WarLike-Networks", "healthPath": null},
  {"id": "telecom", "url": "https://warlike-telecom.pages.dev/", "repo": "Motherlode94/WarLike-Telecom", "healthPath": null},
  {"id": "control-center", "url": "https://warlike-control-center.pages.dev/", "repo": "Motherlode94/WarLike-Control-Center", "healthPath": null},
  {"id": "mcp", "url": "https://warlike-mcp.pages.dev/", "repo": "Motherlode94/WarLike-MCP", "healthPath": null},
  {"id": "online", "url": "https://warlike-online.pages.dev/", "repo": "Motherlode94/WarLike-Online", "healthPath": null},
  {"id": "hub", "url": "https://warlike-hub.pages.dev/", "repo": "Motherlode94/WarLike-Hub", "healthPath": null},
  {"id": "visual-code", "url": "https://w-visual-code.pages.dev/", "repo": null, "healthPath": null},
  {"id": "warscripts", "url": "https://warscripts.pages.dev/", "repo": "Motherlode94/WarScripts", "healthPath": null},
  {"id": "warwebassembly", "url": "https://warwebassembly.pages.dev/", "repo": "Motherlode94/WarWebAssembly", "healthPath": null},
  {"id": "server-pages", "url": "https://warlike-server.pages.dev/", "repo": "Motherlode94/WarLike-Server", "healthPath": "/api/health"},
].map(Object.freeze));
export function deploymentsByRepo(list = DECLARED_DEPLOYMENTS) {
  const map = new Map();
  for (const d of list) if (d && typeof d.repo === 'string' && /^https:\/\/[a-z0-9-]+\.pages\.dev\/$/.test(d.url)) {
    const k = d.repo.split('/').pop().toLowerCase(); map.set(k, [...(map.get(k) || []), d]);
  }
  return map;
}
