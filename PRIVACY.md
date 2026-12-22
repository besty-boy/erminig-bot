# Confidentialité — Erminig

Erminig est un bot Discord open-source (licence MIT) destiné aux communautés de supporters du **Stade Rennais F.C.**. Chaque instance est auto-hébergée par l'administrateur du serveur Discord qui l'installe.

## Données traitées

| Donnée | Finalité | Conservation |
|---|---|---|
| ID Discord, pseudo, avatar | Profil, accueil/départ, affichage | Tant que le membre est sur le serveur |
| XP, niveau, compteurs messages/réactions/vocal | Animation et rôles automatiques | Tant que le membre est sur le serveur |
| Pronostics (scores prédits) | Jeu de pronostics du serveur | Durée de la saison / purge par l'administrateur |
| Sanctions (avertissement, timeout, kick, ban) | Modération | 365 jours par défaut (`MODERATION_RETENTION_DAYS`) |
| Tickets fermés | Support | 90 jours par défaut (`TICKET_RETENTION_DAYS`) |
| Configuration du serveur | Fonctionnement du bot | 30 jours après retrait du bot (`GUILD_RETENTION_DAYS`) |

Le bot ne revend aucune donnée et ne stocke pas le contenu des messages au-delà de l'exécution des commandes préfixe et du comptage d'XP.

## Destinataires

- **Discord** (plateforme d'exécution des commandes et messages).
- **football-data.org / API-Football** (données sportives ; aucun identifiant Discord transmis).
- **Hébergeur de l'instance** (base SQLite locale gérée par l'administrateur du serveur).
- **Service externe optionnel de pronostics** (`ROAZHON_TRIBUNE_URL`) : uniquement si l'administrateur active cette intégration, l'identifiant Discord est transmis lors de `/prono` vers `POST /api/bot/predictions`.

## Vos droits

Pour demander l'accès, la rectification ou la suppression de vos données sur un serveur utilisant Erminig, contactez l'administrateur ou le staff du serveur Discord concerné.

## Sécurité

Les secrets (tokens Discord, clés API) sont stockés dans des variables d'environnement (`.env`), jamais dans le dépôt.
