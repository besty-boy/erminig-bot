import 'dotenv/config';
import prisma from '../src/database/client.js';
import { applyMigrations } from '../src/database/applyMigrations.js';

/**
 * Migration manuelle — `npm run db:deploy`
 *
 * Réconcilie l'historique Prisma avec l'état réel de la base puis applique
 * ce qui manque. Même logique que le démarrage du bot, utilisable depuis la
 * console du panel quand on ne veut pas redémarrer.
 */

try {
  const { resolved, rolledBack } = await applyMigrations();
  console.log(`\n✅ Migrations à jour (${resolved.length} réconciliée(s), ${rolledBack.length} annulée(s)).`);
} catch (error) {
  console.error('\n❌ Migration impossible :', error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
