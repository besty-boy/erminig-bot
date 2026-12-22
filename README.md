# Erminig

Bot Discord open-source (Node.js 22, discord.js 14, Prisma/SQLite) pour les communautés du **Stade Rennais F.C.**

## Fonctionnalités

- **Pronostics** : `/prono` (seule commande slash) avec calcul des points et rôle automatique pour le leader.
- **Commandes préfixe (`!`)** : toutes les autres commandes utilisent `BOT_PREFIX` (défaut `!`).
- **Matchs & live** : calendrier, alertes jour de match et score en direct via `football-data.org` et `API-Football`.
- **Actualités club** : veille automatique sur `staderennais.com` avec déduplication SQLite.
- **XP & niveaux** : messages, réactions, vocal, boost, cartes de rang et classement.
- **Tickets & modération** : salons privés, sanctions journalisées et sauvegardes quotidiennes.

## Démarrage rapide

```bash
npm install
cp .env.example .env
npx prisma migrate deploy
npm start
```

Prérequis : **Node.js 22+** et une application Discord (intents *Server Members*, *Message Content*, *Moderation*).

## Configuration (`.env`)

| Variable | Requis | Description |
|---|---|---|
| `DISCORD_TOKEN` | Oui | Token du bot Discord |
| `DISCORD_CLIENT_ID` | Oui | Client ID de l'application Discord |
| `DATABASE_URL` | Oui | Base SQLite (`file:./dev.db`) |
| `BOT_PREFIX` | Non | Préfixe des commandes texte (défaut : `!`) |
| `ALLOWED_GUILD_IDS` | Non | Restreint le bot à certains serveurs (vide = tous) |
| `FOOTBALL_DATA_TOKEN` | Non | Calendrier, scores en direct et buteurs |
| `FOOTBALL_API_KEY` | Non | Matchs amicaux via API-Football |
| `ROAZHON_TRIBUNE_URL` / `ROAZHON_TRIBUNE_SECRET` / `ROAZHON_TRIBUNE_PUBLIC_URL` | Non | Synchro optionnelle des pronostics vers Roazhon Tribune |

## Commandes

- **Slash** : `/prono <score_rennes> <score_adversaire>`
- **Matchs & club** : `!match`, `!calendrier`, `!stats`, `!scouting`
- **Communauté & XP** : `!rank`, `!leaderboard`, `!help`, `!userinfo`, `!serverinfo`, `!sondage`, `!suggestion`
- **Staff** : `!config`, `!resultat`, `!setwatchparty`, `!givexp`, `!removexp`, `!panel`, `!setpanel`, `!setuproles`
- **Modération** : `!avertissement`, `!timeout`, `!kick`, `!ban`, `!unban`, `!purge`, `!slowmode`, `!verrouiller`, `!deverrouiller`

## Synchro optionnelle `/prono`

Erminig fonctionne à 100 % en autonomie sur SQLite. Si `ROAZHON_TRIBUNE_URL` et `ROAZHON_TRIBUNE_SECRET` sont renseignés, `/prono` synchronise aussi le pronostic via `POST /api/bot/predictions` (en-tête `x-bot-key`, champ `Match.roazhonMatchId`).
En cas de `401`/`404` avec `code: "ACCOUNT_NOT_LINKED"`, le bot renvoie un lien vers la page de liaison Discord (`linkUrl` ou `ROAZHON_TRIBUNE_PUBLIC_URL`).

## Licence

Distribué sous licence [MIT](LICENSE).
