# Documentation interne — Erminig (bot Discord open-source)

> Ce fichier décrit l'architecture réelle du dépôt. En cas de doute, le code fait foi.

---

## 0. Règles non négociables

1. **Jamais d'écriture directe sur `main`** : branche dédiée → PR → CI verte → merge. Pas de force-push.
2. **Jamais de donnée factuelle inventée** : score, date, adversaire ou buteur viennent toujours d'une API (`football-data.org`, `API-Football`, API optionnelle) ou de la BDD.
3. **Écriture BDD uniquement via Prisma** (`prisma.<model>.<op>()`), via le singleton `src/database/client.js`. Pas de SQL brut, pas d'édition directe du fichier `.db`.
4. **Toute modification de `prisma/schema.prisma` passe par une migration versionnée** : `npx prisma migrate dev --name ...` en local, `prisma migrate deploy` en prod (exécuté au boot). Pas de `db push` en production — seule exception : la réparation automatique non destructive dans `src/database/applyMigrations.js`.
5. **Commande slash unique** : `/prono` est la seule commande slash déployée (`ready.js` / `npm run deploy-commands`). Toutes les autres commandes passent par le préfixe `BOT_PREFIX` (défaut `!`).
6. **Jamais de secret dans le dépôt** : `.env` uniquement. Ne jamais mettre de token dans l'URL d'un remote git.
7. **Caches mémoire** : une écriture BDD qui concerne un cache (Map/Set module-level) doit mettre à jour le cache en même temps.
8. **Pas de `process.exit()` dans un module** (sauf `src/index.js` et `src/app.js`). Logger via `src/utils/logger.js`, propager les erreurs.
9. **Garde multi-serveurs optionnelle** : `ALLOWED_GUILD_IDS` est optionnelle. Si elle est renseignée, le bot quitte les autres serveurs ; si elle est vide, il accepte tous les serveurs.
10. **Pas de dépendance lourde sans validation** (cible VPS 1–2 Go de RAM). Node.js 22+ obligatoire.

---

## 1. Vue d'ensemble

- **Node.js 22**, ESM (`"type": "module"`), discord.js 14, Prisma 6 + SQLite.
- `node-cron` 4 pour les tâches planifiées, `@napi-rs/canvas` pour les cartes, `cheerio` pour le RSS/scraping.
- **SQLite** est la source de vérité locale : configuration de guilde, XP, pronostics, matchs, incidents live, tickets, modération.
- **Intégration externe optionnelle** : `ROAZHON_TRIBUNE_URL` / `ROAZHON_TRIBUNE_SECRET` / `ROAZHON_TRIBUNE_PUBLIC_URL` activent la synchro optionnelle de `/prono` (`POST /api/bot/predictions`) via `Match.roazhonMatchId`. Sans ces variables, le bot fonctionne 100 % en autonomie.
- Aucun flux RSS Roazhon Tribune (`tribuneNews`), aucun système de vote MOTM, aucune commande `/compo`, `/article`, `/effectif` ou `!mvp`.

---

## 2. Structure

```
src/
  index.js              Bootstrap : auto-update optionnel, npm install, prisma, puis app.js
  app.js                Client Discord, intents, handlers globaux, arrêt propre
  handlers/             Chargement commande slash (/prono), commandes préfixe (!), événements
  events/               ready, interactionCreate, messageCreate, membres, réactions…
  interactions/         Routeur slash (/prono), boutons, menus, modales
  commands/
    club/               prono (slash), resultat, scouting, stats, setwatchparty
    fun/                rank, leaderboard, help
    moderation/         avertissement, timeout, kick, ban, unban, purge, slowmode…
    server/             config, serverinfo, userinfo, sondage, suggestion
    site/               match, calendrier
    staff/              givexp, removexp, panel, setpanel, setuproles
  modules/
    config/             panel.js (constructeur du panneau !config)
    predictions/        matchSync, livePolling, predictionScoring
    levels/             xpManager, constants, levelPanels
    tickets/            ticketManager (bouton du panneau support)
    moderation/         service (journal ModerationCase)
    clubNews/           scraping staderennais.com
    socialFeeds/        YouTube / X / TikTok
    ops/                backup, retention, heartbeat, policy (pur, testé)
  utils/                logger, embeds, permissions, env, alerts, API foot, selfUpdate…
  data/                 effectif SRFC (seed)
prisma/                 schema + migrations versionnées
test/                   node:test
docs/OPERATIONS.md      runbook d'exploitation
```

---

## 3. Flux importants

### Démarrage
1. `src/index.js` : `autoUpdate()` (si `AUTO_PULL=true`), `npm install` si lockfile changé, `prisma generate` + réconciliation des migrations (`migrate deploy`).
2. Import de `src/app.js` → chargement commandes/événements → login.
3. `ready.js` : applique `ALLOWED_GUILD_IDS` si définie, déploie `/prono`, upsert `Guild`, tâches de démarrage, crons, rotation de statut.

### Matchs & pronostics
- `syncMatches()` (cron 4 h + démarrage) synchronise le calendrier depuis `football-data.org` et `API-Football` (amicaux, `externalId` `af-`).
- `checkDailyMatchDay()` (08h00 Paris) détecte le match du jour.
- `checkMatchDayNotifications()` (5 min) gère les notifications (matin, 2 h, 30 min, coup d'envoi, mi-temps, fin) et le live.
- `finalizeMatch()` calcule les points pronos ; `!resultat` (staff) permet de finaliser manuellement.
- `/prono score_rennes score_adversaire` enregistre le prono localement et, si `ROAZHON_TRIBUNE_URL` + `Match.roazhonMatchId` sont présents, tente la synchro distante (`POST /api/bot/predictions`).

### XP / niveaux
- Messages (cooldown 60 s), réactions (30 s), vocal (par tranche de 5 min), boost.
- Formule : `5 * niveau² + 50 * niveau + 100`.
- Paliers : Visiteur, Supporter, Tribune, Kop, Roazhon Park, Rouge et Noir, Fidèle, Pilier, Erminig.

### Tickets & modération
- Le panneau `!config` (ou `!panel`) déploie un bouton « Support » → `createTicket()` crée un salon privé ; `closeTicket()` archive et supprime.
- Chaque sanction est journalisée dans `ModerationCase` (`moderation/service.js`) et envoyée dans `logChannelId`.
- Les commandes staff sont protégées par `staffOnly` (`checkStaffMessage` pour les commandes préfixe) et les permissions Discord.

### Actualités
- `clubNews/scraper.js` : scraping de `staderennais.com`, déduplication via `ClubNewsPosted`.
- `socialFeeds/feedParser.js` : flux YouTube/X/TikTok configurés en BDD.

### Ops
- **Backup** : `VACUUM INTO` quotidien à 04h00 dans `backups/`, 7 conservés.
- **Rétention** : purge à 04h20 des sanctions > 1 an, tickets fermés > 90 j, guildes parties > 30 j.
- **Heartbeat** : `logs/heartbeat.json` toutes les 5 min + ping `HEALTHCHECK_PING_URL`.
- **Alertes** : `sendAlert()` / `safeTask()` vers `ALERT_WEBHOOK_URL`, throttle 10 min par clé.

---

## 4. Base de données (Prisma / SQLite)

| Modèle | Rôle |
|---|---|
| `Guild` | Config par serveur (salons, rôles, `leftAt` pour la purge) |
| `User` | XP, niveau, compteurs par membre (`@@unique([discordId, guildId])`) |
| `LevelRole` | Niveau → rôle Discord |
| `Ticket` | Tickets support (open/closed) |
| `Player` | Effectif et stats locales |
| `Match` | Matchs, flags de notification, `roazhonMatchId` (optionnel), `finishedAt` |
| `MatchIncident` | Buts/cartons déjà annoncés (idempotence du live) |
| `Prediction` | Pronostics (`pointsEarned` null tant que non calculé) |
| `ClubNewsPosted` | Déduplication des articles |
| `SocialFeed` | Flux RSS suivis |
| `ModerationCase` | Journal des sanctions (rétention 1 an) |

Les colonnes `Guild.tribuneChannelId` et `Player.roazhonPlayerId` ont été retirées.

---

## 5. Conventions

- ESM uniquement (`import`/`export`), jamais `require`.
- `/prono` : seule commande slash (`data` + `execute(interaction)`).
- Autres commandes : préfixe configurable (`BOT_PREFIX`, défaut `!`), `staffOnly: true` si réservée au staff.
- Événement : exporter `name` (`Events.X`) + `execute(...)`, `once = true` si applicable.
- Réponses : `errorEmbed`, `successEmbed`, `infoEmbed`, `cardEmbed` (`src/utils/embeds.js`).
- Erreurs : `logger.error(...)`, jamais de throw silencieux ; les crons passent par `safeTask()`.
- Tests : `node:test`, fonctions pures privilégiées (`test/*.test.js`).

---

## 6. Environnement

Variables principales : `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `BOT_PREFIX` (défaut `!`), `DATABASE_URL`, `ALLOWED_GUILD_IDS` (optionnel), `FOOTBALL_DATA_TOKEN`, `FOOTBALL_API_KEY`, `CLUB_WEBSITE_URL`, `ROAZHON_TRIBUNE_URL` / `ROAZHON_TRIBUNE_SECRET` / `ROAZHON_TRIBUNE_PUBLIC_URL` (optionnels), `ALERT_WEBHOOK_URL`, `HEALTHCHECK_PING_URL`, `BACKUP_*`, `*_RETENTION_DAYS`.
