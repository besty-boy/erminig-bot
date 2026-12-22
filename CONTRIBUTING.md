# Contribuer à Erminig

Merci de contribuer à Erminig ! Le dépôt suit quelques règles simples pour garder la base saine et facile à maintenir.

## Flux de contribution

1. **Fork** ou crée une branche dédiée depuis `main` (jamais d'écriture directe sur `main` ni de force-push).
2. Fais des modifications ciblées et respecte les conventions ESM du projet (`import`/`export`, `logger.js`, Prisma).
3. Lance les vérifications locales avant d'ouvrir une Pull Request :

```bash
npm test
npx prisma validate
```

4. Ouvre une **PR** claire vers `main`. La CI doit être verte avant le merge.

## Base de données (Prisma)

- Toute écriture passe par Prisma (`src/database/client.js`). Pas de SQL brut.
- Si tu modifies `prisma/schema.prisma`, génère une migration versionnée :

```bash
npx prisma migrate dev --name ma_migration
```

- Ne commite jamais de fichier `.db`, de `.env`, ni de secret.

## Conventions

- **Node.js 22+**, ESM uniquement.
- `/prono` est la seule commande slash ; les autres commandes utilisent le préfixe configurable `BOT_PREFIX` (défaut `!`).
- Les commandes staff doivent définir `staffOnly: true` et les permissions Discord appropriées.
- Les erreurs sont journalisées via `src/utils/logger.js`.
- Privilégie les fonctions pures testables avec `node:test` (`test/*.test.js`).

## Signaler un bug ou une faille

- Bug / idée : ouvre une Issue GitHub.
- Faille de sécurité : voir [SECURITY.md](SECURITY.md) (ne pas ouvrir d'issue publique).
