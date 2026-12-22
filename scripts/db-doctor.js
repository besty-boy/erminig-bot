import 'dotenv/config';
import prisma from '../src/database/client.js';
import { readSchema, readMigrationHistory, migrationsToResolve, missingMigrations, MIGRATIONS } from '../src/database/schemaGuard.js';

/**
 * Diagnostic de la base — `npm run db:doctor`
 *
 * Affiche l'état réel du schéma SQLite face à l'historique Prisma, sans rien
 * modifier. À lancer depuis la console du panel quand le bot log des erreurs
 * P2022 (« column ... does not exist »).
 */

const schema = await readSchema(prisma);
const history = await readMigrationHistory(prisma);

console.log('── Tables ──');
console.log([...schema.tables].sort().join(', ') || '(aucune)');

console.log('\n── Colonnes Guild ──');
console.log([...(schema.columns.Guild ?? [])].join(', ') || '(table absente)');

console.log('\n── Historique Prisma ──');
if (!history) {
  console.log('_prisma_migrations absente (base créée par db push)');
} else {
  for (const migration of MIGRATIONS) {
    const state = history.applied.has(migration.name)
      ? 'appliquée'
      : history.failed.includes(migration.name)
        ? 'EN ÉCHEC'
        : 'non appliquée';
    console.log(`${migration.name} — ${state}`);
  }
  const unknown = [...history.applied].filter((name) => !MIGRATIONS.some((m) => m.name === name));
  for (const name of unknown) console.log(`${name} — appliquée (inconnue du code)`);
}

const toResolve = migrationsToResolve(schema, history?.applied ?? new Set());
const missing = missingMigrations(schema);

console.log('\n── Diagnostic ──');
console.log(`À marquer comme appliquées : ${toResolve.join(', ') || 'aucune'}`);
console.log(`Objets manquants          : ${missing.join(', ') || 'aucun'}`);

if (missing.length === 0) {
  console.log('\n✅ Base cohérente avec prisma/schema.prisma.');
} else {
  console.log('\n⚠️  Base en retard. Lance `npm run db:deploy` (réconciliation + migration).');
}

await prisma.$disconnect();
