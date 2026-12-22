# Exploitation — Erminig

Runbook d'exploitation pour une instance auto-hébergée d'**Erminig** (bot Discord open-source Stade Rennais F.C.).

## 1. Vue d'ensemble

| Élément | Valeur |
|---|---|
| Processus | Node.js 22+, un seul process (`pm2`, systemd ou panel) |
| Entrée | `src/index.js` → auto-update optionnel → migrations → `src/app.js` |
| Base | SQLite `prisma/dev.db` |
| Sauvegardes | `backups/erminig-<date>.db`, 04h00 Europe/Paris, 7 conservées |
| Logs | `logs/bot.log` (rotation 1 Mo) + `logs/pm2-*.log` |
| Battement | `logs/heartbeat.json` toutes les 5 min |
| Alertes | `ALERT_WEBHOOK_URL` (optionnel, crash / cron en échec), throttle 10 min |
| Préfixe | `BOT_PREFIX` (défaut `!`) ; seule `/prono` est une commande slash |
| Serveurs | `ALLOWED_GUILD_IDS` (optionnel ; vide = tous serveurs acceptés) |

## 2. Déploiement

### Méthode recommandée — git pull / release taguée

```bash
git pull --ff-only
npm ci --omit=dev
npx prisma generate
npx prisma migrate deploy
pm2 restart erminig
```

Vous pouvez aussi activer `AUTO_PULL=true` et `AUTO_PULL_BRANCH=v1.x.y` dans `.env` pour une mise à jour automatique au démarrage (ignorée si le working tree est sale).

### Installation initiale sur VPS

```bash
REPO_URL="https://github.com/<owner>/<repo>.git" bash scripts/setup-vps.sh
```

## 3. Checklist avant / après déploiement

**Avant**
- [ ] CI verte sur la PR
- [ ] `npm test` local
- [ ] Migration Prisma relue
- [ ] Sauvegarde récente présente dans `backups/`

**Après**
- [ ] Logs : `Bot connecté`, `Scheduled tasks initialized`
- [ ] `logs/heartbeat.json` à jour (< 6 min)
- [ ] `!help` et `/prono` répondent sur le serveur Discord

## 4. Sauvegarde et restauration

### Sauvegarde

Automatique chaque jour à 04h00 (snapshot `VACUUM INTO`, cohérent même pendant l'écriture). Manuelle :

```bash
npm run backup
```

Copiez régulièrement `backups/` hors du serveur pour vous protéger d'une perte disque.

### Restauration

1. Arrêter le bot.
2. Remplacer `prisma/dev.db` par la sauvegarde choisie.
3. `npm run db:deploy` (au cas où la sauvegarde précède une migration).
4. Redémarrer et vérifier `!rank` et `!calendrier`.

### Schéma désynchronisé (erreurs P2022)

1. `npm run db:doctor` → affiche les tables, colonnes et migrations appliquées.
2. `npm run db:deploy` → réconcilie l'historique avec la base réelle puis applique les migrations manquantes.
3. Redémarrer.

## 5. Supervision

- **Heartbeat** : `logs/heartbeat.json` contient `at`, `uptimeSec`, `guilds`, `memoryMb`.
- **Webhook** : `ALERT_WEBHOOK_URL` (optionnel) vers un salon staff privé (throttle 10 min par clé).
- **Healthcheck externe** : `HEALTHCHECK_PING_URL` (optionnel, ping toutes les 5 min).
- **PM2** : `max_memory_restart: 350M`, logs dans `logs/`.

## 6. Incidents

| Symptôme | Piste | Action |
|---|---|---|
| Crash loop | `logs/pm2-error.log`, alerte webhook | Lire la stack, rollback si lié au dernier déploiement |
| `Failed to login` | Token Discord révoqué / intents | Régénérer le token, vérifier les intents |
| Migration en échec | `npm run db:doctor` | Diagnostiquer, puis `npm run db:deploy` |
| `SQLITE_BUSY` | Deux instances actives | Vérifier qu'un seul process tourne (`pm2 list`) |
| API `/prono` distante injoignable | `ROAZHON_TRIBUNE_URL` optionnelle | Le bot conserve les pronos en local ; vérifier avec `npm run api:check` |
| Quota football-data | 10 req/min | Attendre le reset du quota |
| `/prono` absent | `AUTO_DEPLOY_COMMANDS` / `ALLOWED_GUILD_IDS` | Lancer `npm run deploy-commands` |

## 7. Rotation des secrets

- **Token Discord** : Developer Portal → Bot → Reset Token → `.env` → redémarrer.
- **Clés API football** : régénérer chez le fournisseur → `.env` → redémarrer.
- **`ROAZHON_TRIBUNE_SECRET`** (si activé) : vérifier la correspondance via `npm run api:check` (empreinte SHA-256, jamais le secret en clair).

Après toute fuite présumée : révoquer d'abord, analyser ensuite.

## 8. Demandes RGPD

1. Identifier la demande (accès / rectification / suppression) auprès de l'administrateur du serveur.
2. Exporter ou supprimer les lignes `User`, `Prediction`, `Ticket`, `ModerationCase` concernées (Prisma Studio ou script).
3. Si la synchro optionnelle vers Roazhon Tribune est activée, transmettre également la demande au service concerné.
4. Consigner la date et l'action. Voir [`PRIVACY.md`](../PRIVACY.md).

## 9. Tâches planifiées

| Heure (Paris) | Tâche |
|---|---|
| 04h00 | Sauvegarde SQLite |
| 04h20 | Purge rétention |
| 08h00 | Vérification jour de match |
| Toutes les 4 h | Actus club (`clubNews`), flux sociaux, calendrier, watch parties |
| Toutes les 5 min | XP vocal, notifications match, heartbeat (30 min la nuit) |
