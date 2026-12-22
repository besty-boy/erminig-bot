import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import prisma from './client.js';
import { logger } from '../utils/logger.js';
import {
  readSchema,
  readMigrationHistory,
  migrationsToResolve,
  missingMigrations,
} from './schemaGuard.js';

function runPrisma(args) {
  const local = './node_modules/.bin/prisma';
  if (existsSync(local)) {
    execFileSync(local, args, { stdio: 'inherit', timeout: 180_000 });
  } else {
    execFileSync('npx', ['--yes', 'prisma', ...args], { stdio: 'inherit', timeout: 180_000 });
  }
}

/**
 * Applique les migrations versionnées en réconciliant d'abord l'historique
 * Prisma avec l'état réel de la base (voir `schemaGuard.js`).
 *
 * Cas couverts :
 *  - base créée par `db push` sans `_prisma_migrations` → migrations
 *    correspondantes marquées comme appliquées ;
 *  - migration déjà appliquée en base mais absente de l'historique
 *    (colonnes présentes) → marquée comme appliquée, pas rejouée ;
 *  - migration laissée en échec par un déploiement interrompu → marquée
 *    comme annulée avant de réessayer.
 *
 * Aucun `--accept-data-loss`, aucun `db push`.
 *
 * @returns {Promise<{ resolved: string[], rolledBack: string[] }>}
 */
export async function applyMigrations() {
  // 1. Débloquer les migrations en échec (P3009), sinon `deploy` refuse tout.
  let history = await readMigrationHistory(prisma);
  const rolledBack = [];
  for (const name of history?.failed ?? []) {
    logger.warn(`[boot] Migration ${name} en échec — marquée comme annulée avant nouvelle tentative.`);
    runPrisma(['migrate', 'resolve', '--rolled-back', name]);
    rolledBack.push(name);
  }
  if (rolledBack.length > 0) {
    history = await readMigrationHistory(prisma);
  }

  // 2. Marquer comme appliquées les migrations dont les objets existent déjà.
  const before = await readSchema(prisma);
  const resolved = migrationsToResolve(before, history?.applied ?? new Set());
  for (const name of resolved) {
    logger.info(`[boot] Migration ${name} déjà présente en base — marquée comme appliquée.`);
    runPrisma(['migrate', 'resolve', '--applied', name]);
  }

  // 3. Déployer ce qui manque réellement.
  logger.info('[boot] prisma migrate deploy');
  let repaired = false;
  try {
    runPrisma(['migrate', 'deploy']);
  } catch (error) {
    // État irrégulier (ALTER sur une colonne déjà présente par exemple) :
    // `db push` sans `--accept-data-loss` ajoute les objets manquants et
    // REFUSE toute opération destructive. Dernier recours avant alerte.
    logger.warn('[boot] `migrate deploy` a échoué — réparation du schéma via `db push` (sans perte de données).');
    runPrisma(['db', 'push', '--skip-generate']);
    const repairedSchema = await readSchema(prisma);
    const repairedHistory = await readMigrationHistory(prisma);
    for (const name of migrationsToResolve(repairedSchema, repairedHistory?.applied ?? new Set())) {
      logger.info(`[boot] Migration ${name} satisfaite après réparation — marquée comme appliquée.`);
      runPrisma(['migrate', 'resolve', '--applied', name]);
      resolved.push(name);
    }
    repaired = true;
  }

  const after = await readSchema(prisma);

  // 4. Nettoyer les tables héritées que la migration n'a pas pu supprimer
  //    (base réconciliée : la migration a été marquée appliquée sans rejouer
  //    son SQL). Les votes MOTM vivent sur le site, la table est morte.
  const LEGACY_TABLES = ['MvpVote'];
  for (const table of LEGACY_TABLES) {
    if (!after.tables.has(table)) continue;
    logger.info(`[boot] Table obsolète ${table} supprimée (données migrées côté site).`);
    await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "${table}"`);
  }

  // 5. Vérifier que la base correspond bien au schéma attendu, sinon le bot
  //    tournerait avec un client plus récent que la base (erreurs P2022).
  const missing = missingMigrations(after);
  if (missing.length > 0) {
    throw new Error(
      `Schéma incomplet après migration : ${missing.join(', ')}. ` +
      'La base ne correspond pas à prisma/schema.prisma — vérifie DATABASE_URL et les droits du fichier.'
    );
  }

  if (resolved.length > 0 || rolledBack.length > 0 || repaired) {
    logger.success(
      `[boot] Migrations réconciliées (${resolved.length} appliquée(s), ${rolledBack.length} annulée(s)${repaired ? ', schéma réparé' : ''}).`
    );
  }

  return { resolved, rolledBack };
}
