# Sécurité

## Signaler une vulnérabilité

Ne pas ouvrir d'issue publique pour une faille de sécurité. Utilisez les **Security Advisories** privées de GitHub (onglet *Security* du dépôt) pour signaler :

- la description du problème et son impact ;
- les étapes de reproduction ;
- la version / le commit concerné.

Les secrets compromis doivent être **révoqués immédiatement** (token Discord, clés API football, token GitHub éventuel, `ROAZHON_TRIBUNE_SECRET` si utilisé).

## Bonnes pratiques du dépôt

- Aucun secret dans le code, les commits ou l'URL des remotes git.
- `main` protégé : PR + CI verte, pas de force-push.
- Dépendances auditées en CI (`npm audit --omit=dev --audit-level=critical`).
- Utiliser la 2FA sur le compte hébergeant l'application Discord.

## Dépendances connues

Prisma 6 embarque `deepmerge-ts < 8` (avis `GHSA-ggr8-5vv4-36mx`, sévérité haute). L'avis concerne le chargement de configuration au build/migration, pas les requêtes runtime. Le correctif impose Prisma 7 (migration majeure) : en attendant, la CI bloque uniquement les vulnérabilités critiques.
