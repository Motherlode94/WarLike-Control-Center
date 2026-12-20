# WarLike Control Center

Console centralisée pour **ChatGPT / OpenAI**, **Claude / Anthropic**, **Cloudflare**, **Meshy** et **GitHub**, destinée à l'écosystème WarLike.

## Écosystème en direct (onglet par défaut)

Tableau de bord réel, sans jeton ni serveur :

- **Dépôts WarLike** lus depuis l’API publique GitHub (`/users/Motherlode94/repos`) : description, catégorie, taille, dernière mise à jour, issues et PR ouvertes. Cache local de 10 minutes.
- **Disponibilité des sites** `warlike-*.pages.dev` : requête `no-cors` avec délai de 8 s et temps de réponse. Un site « injoignable » peut aussi être un dépôt jamais publié, ou un réseau qui bloque l’accès.
- **CI** : dernière exécution GitHub Actions sur la branche principale, à la demande (un dépôt ou toute la liste filtrée), avec affichage des requêtes restantes (limite publique de 60 / heure).
- **Les plus en retard** : classement indicatif selon la taille du code et l’ancienneté de la dernière mise à jour.
- Recherche, filtre par catégorie (Création, Contenu, Plateforme, Bureau, Natif), tri par activité, retard, taille ou nom.

- **PR ouvertes à traiter** : toutes les PR ouvertes des dépôts WarLike publics, lues en une seule requête de recherche GitHub (cache de 10 minutes), les plus anciennes d’abord, avec un badge par dépôt.
- **Épingles** : étoile sur une carte pour garder un dépôt en tête de liste (mémorisé dans le navigateur).
- **Filtre par état** : épinglés, avec PR ouverte, site injoignable, CI en échec, en sommeil, vides. Les états « site » et « CI » ne retiennent que les dépôts déjà testés.
- **Historique de disponibilité** : les 10 derniers tests de chaque site, gardés dans le navigateur (« joignable 8/10 tests »).
- **Synthèse par catégorie** et langage principal de chaque dépôt.
- **Exports** de la liste affichée : CSV, et rapport Markdown copié dans le presse-papiers.
- **Actualisation automatique** facultative toutes les 10 minutes, seulement quand l’onglet est visible (elle consomme des requêtes de la limite publique).

La logique (`ecosystem.mjs`) est testée avec `node --test tests/*.test.mjs`.

## Session WarLike Server (CC.01)

- Bouton « Se connecter via WarLike Server » : association PKCE (`control-auth.mjs`), jeton Control **en mémoire uniquement**, envoyé sans cookie (`credentials: 'omit'`). Seuls le verifier et le state temporaires passent par `sessionStorage`.
- Expiration (8 h), révocation par Server (401) et déconnexion (`/api/control/revoke`) effacent la session. Rechargement = nouvelle connexion.
- Le suivi des PR appelle WarLike Server (`/api/control/github/prs`, lot CC.03) avec ce jeton ; tant que la route n'existe pas, la page le dit et propose l'import du rapport JSON.
- `connect-src` limité à `api.github.com`, `warlike-server.pages.dev` et `*.pages.dev`.
- Rôle, projets et permissions sont décidés par Server ; la console ne fait qu'afficher.

## États des connecteurs (CC.02)

Avec une session Server, l'onglet Connecteurs affiche l'état fourni par WarLike Server pour GitHub, Linear, Slack, Cloudflare, OpenAI, Anthropic et Meshy : non configuré, non vérifié, opérationnel (vérification réelle de moins d'une heure, avec sa date), dégradé, indisponible, révoqué. Sans session, ou pour tout état inconnu, la carte reste « Non vérifié ». Le bouton « Vérifier la connexion » n'apparaît que si Server accorde `connectors.verify`. Aucun secret ne transite par la page.

## Fiabilité des indicateurs (CC.03)

- **Non vérifié ≠ sans échec.** Les CI non lues sont comptées à part (« CI non vérifiées ») ; « 0 CI en échec » n'apparaît que si des CI ont réellement été lues, avec le nombre de réussites et de non vérifiées. `null` signifie « aucune exécution » (vérifié), une absence de lecture signifie « non vérifiée ».
- **Adresses des sites :** registre des déploiements déclarés (`deployments.mjs`, copie du registre de WarLike Server construit depuis le catalogue du Hub). Aucune URL n'est déduite du nom d'un dépôt ; un dépôt sans déploiement déclaré l'indique. Avec une session Server, le registre en direct remplace la copie.
- **Trois mesures distinctes :** le test du navigateur ne prouve qu'une *réponse réseau* (réponse opaque, ni code HTTP ni santé). Avec Server : code HTTP réel, santé API (si un point de santé est déclaré) et état Cloudflare (non vérifié avant CC.06), affichés séparément.
- **Périmètres :** sans session, seuls les dépôts publics `War*` sont visibles (WarScripts, WarWebAssembly compris ; WarLike_DeskTop est privé). Avec Server et la portée `*`, le panneau Périmètres compare GitHub authentifié, Hub et Linear sans les supposer identiques, et suit WarLike_DeskTop, WarScripts et WarWebAssembly.
- Le suivi des PR lit `/api/control/github/prs` (CC.03 Server) : conflits, CI rouges, contrôles non vérifiés et règles WL-PR-005 / WL-PR-006.

## Ce qui est livré

- Interface initiale accessible, responsive, thèmes sombre/clair, navigation et filtrage de services dans `index.html`.
- Pages Connecteurs, Automatisations, Projets, Sécurité.
- Architecture cible et deux workflows documentés.
- Tous les connecteurs IA / Cloudflare / Meshy affichent explicitement **Non vérifié**. **Aucun de ces fournisseurs n'est encore connecté depuis cette application** ; seul l’onglet Écosystème lit des données publiques GitHub.

## Architecture cible

```
WarLike Control Center (front-end)
          |
WarLike Server + Keys (sessions, permissions, API)
          |
Orchestrateur (tâches, quotas, audit, approbations)
          +-- OpenAI API (ChatGPT)
          +-- Anthropic API (Claude)
          +-- Cloudflare API
          +-- Meshy API
          +-- GitHub API
          |
WarLike MCP : outils Engine autorisés, sans exécution arbitraire
```

WarLike Server est la **source de vérité**. Ses bindings D1/R2 et l'authentification WarLike Keys doivent être réutilisés. WarLike MCP conserve son rôle de proxy MCP pour l'Engine ; il ne faut pas lui donner un accès générique à la machine ou au navigateur.

## Étapes suivantes (non réalisées)

1. Intégrer les comptes WarLike Keys et les permissions rôle/projet/action via Server.
2. Implémenter `GET /api/control/connectors`, `GET /api/control/projects`, `POST /api/control/tasks` avec validation de session et contrôles d'accès.
3. Créer cinq adaptateurs backend distincts, avec authentification et secret serveur seulement.
4. Stocker en D1 les tâches, étapes, approbations et événements d'audit ; conserver les assets en R2.
5. Utiliser Queues/Workflows pour les opérations longues, les retries, l'idempotence et les limitations de coûts.
6. Ajouter webhooks signés, garde-fous sur les actions destructrices, budgets et approbation avant merge/déploiement.
7. Ajouter les tests automatiques d'intégration et une vérification de connexion réelle, puis déployer.

## Workflows visés

**Développement :** ticket → ChatGPT → branche/PR GitHub → revue Claude → CI → approbation humaine → déploiement Cloudflare.

**3D :** brief → Meshy → contrôle des modèles → Cloudflare R2 → WarLike Library → Engine.

Ces flux sont **des spécifications**, pas des automatisations déjà opérationnelles.

## Démarrage et déploiement

Ouvrir `index.html` dans un navigateur pour la démonstration locale, ou déployer les fichiers statiques vers Cloudflare Pages / Workers Static Assets. Ne pas placer de jetons dans le front-end, les fichiers Git ou le stockage du navigateur.

Projet lié : [WarLike Server](https://github.com/Motherlode94/WarLike-Server) et [WarLike MCP](https://github.com/Motherlode94/WarLike-MCP).

## Version et politique de sécurité

Version 0.4.0 (`package.json`). Le site est servi avec la politique de `_headers` : scripts de ce site uniquement ; la page peut joindre l'API publique de GitHub, WarLike Server et tester les sites `*.pages.dev`. `npm test` lance aussi `tests/policy.test.mjs`.

## Veille des PR (workflow quotidien)

`scripts/github-pr-watch.mjs` liste les PR ouvertes des dépôts et les classe par urgence. Avec le secret `WARLIKE_GITHUB_READ_TOKEN`, il lit tous les dépôts du compte, privés compris. Sans ce secret, il lit la liste **publique** du compte : les dépôts privés ne sont alors pas couverts.
