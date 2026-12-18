# Règles du dépôt — WarLike Control Center

## Ce dépôt

Une console de suivi de l'écosystème WarLike. Seul l'onglet Écosystème est réel : il lit des données publiques de GitHub et teste la disponibilité des sites, sans jeton ni serveur. Les connecteurs OpenAI, Anthropic, Cloudflare et Meshy sont une cible d'architecture : aucun n'est branché. La logique est dans `ecosystem.mjs`, testée sans navigateur.

## Avant de proposer un changement

```sh
node --check ecosystem.mjs && node --check ecosystem-dashboard.js
npm test
```

## Interdit ici

- Afficher un connecteur comme connecté ou vérifié tant qu'il ne l'est pas ; présenter un site « joignable » comme une application qui fonctionne (WL-HONEST-001).
- Mettre un jeton, une clé d'API ou un secret dans la page, dans le dépôt ou dans le stockage du navigateur. Toute action authentifiée passera par un serveur.
- Déclencher depuis la page une action qui modifie quelque chose (fusion, déploiement, relance) : la console lit, elle n'agit pas.
- Multiplier les appels à l'API publique de GitHub : elle est limitée à 60 requêtes par heure, le cache de 10 minutes est là pour ça.
- Effacer les épingles ou l'historique de disponibilité gardés dans le navigateur (WL-DATA-001).
- Un script écrit dans la page (l'onglet vit dans `tabs.js`), un `onclick="…"` ou un script d'un autre site : la politique est `script-src 'self'` (WL-WEB-004).

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README et la version changent dans la même PR (WL-WORK-004).
