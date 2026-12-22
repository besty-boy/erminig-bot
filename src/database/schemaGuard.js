/**
 * Réconciliation entre l'historique Prisma et l'état réel de la base SQLite.
 *
 * Le VPS a connu plusieurs bases créées par `db push` avant l'introduction
 * des migrations. `_prisma_migrations` peut donc être absent, partiel, ou
 * contenir un enregistrement en échec. Dans ce cas `prisma migrate deploy` :
 *
 *  - refuse de démarrer (P3009) s'il reste une migration en échec ;
 *  - rejoue un `ALTER TABLE ADD COLUMN` déjà appliqué et échoue sur
 *    « duplicate column name ».
 *
 * On aligne donc l'historique sur la réalité avant de déployer : chaque
 * migration dont les objets existent déjà est marquée comme appliquée.
 * Aucun SQL destructif n'est exécuté, aucune donnée n'est touchée.
 */

/**
 * Migrations connues, dans l'ordre, avec leur signature observable en base.
 * `appliedWhen` répond à la seule question : « les objets de cette migration
 * sont-ils déjà présents ? »
 */
export const MIGRATIONS = [
  {
    name: '20261105000000_baseline',
    description: 'schéma initial (Guild, User, Match…)',
    appliedWhen: ({ tables }) => tables.has('Guild') && tables.has('User'),
  },
  {
    name: '20261105180000_rt_refonte',
    description: 'refonte Roazhon Tribune (ModerationCase, salons RT)',
    appliedWhen: ({ tables, columns }) =>
      tables.has('ModerationCase') && (columns.Guild?.has('suggestionChannelId') ?? false),
  },
  {
    name: '20261105200000_official_ready',
    description: 'Guild.leftAt + retrait de AgentAction',
    appliedWhen: ({ columns }) => columns.Guild?.has('leftAt') ?? false,
  },
  {
    name: '20261222170000_open_source_cleanup',
    description: 'retrait de Guild.tribuneChannelId et Player.roazhonPlayerId',
    appliedWhen: ({ tables, columns }) =>
      tables.has('Guild')
      && tables.has('Player')
      && !columns.Guild?.has('tribuneChannelId')
      && !columns.Player?.has('roazhonPlayerId'),
  },
];

/**
 * Migrations dont les objets existent déjà mais qui ne sont pas enregistrées
 * comme appliquées.
 *
 * @param {{ tables: Set<string>, columns: Record<string, Set<string>> }} schema
 * @param {Set<string>} [appliedNames]
 * @returns {string[]}
 */
export function migrationsToResolve(schema, appliedNames = new Set()) {
  return MIGRATIONS
    .filter((migration) => !appliedNames.has(migration.name) && migration.appliedWhen(schema))
    .map((migration) => migration.name);
}

/**
 * Migrations dont la signature n'est pas satisfaite par la base.
 * Sert de vérification après `migrate deploy`.
 *
 * @param {{ tables: Set<string>, columns: Record<string, Set<string>> }} schema
 * @returns {string[]}
 */
export function missingMigrations(schema) {
  return MIGRATIONS.filter((migration) => !migration.appliedWhen(schema)).map((migration) => migration.name);
}

/**
 * Photographie du schéma : tables et colonnes.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @returns {Promise<{ tables: Set<string>, columns: Record<string, Set<string>> }>}
 */
export async function readSchema(prisma) {
  const rows = await prisma.$queryRawUnsafe(`SELECT name FROM sqlite_master WHERE type = 'table'`);
  const tables = new Set(rows.map((row) => row.name));
  const columns = {};

  for (const table of tables) {
    if (table.startsWith('sqlite_') || table.startsWith('_prisma')) continue;
    const safe = table.replace(/"/g, '""');
    const cols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${safe}")`);
    columns[table] = new Set(cols.map((col) => col.name));
  }

  return { tables, columns };
}

/**
 * Historique Prisma, ou `null` si la table n'existe pas encore.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @returns {Promise<{ applied: Set<string>, failed: string[] } | null>}
 */
export async function readMigrationHistory(prisma) {
  const { tables } = await readSchema(prisma);
  if (!tables.has('_prisma_migrations')) return null;

  const rows = await prisma.$queryRawUnsafe(
    `SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at`
  );

  return classifyMigrationRows(rows);
}

/**
 * Classe les lignes de `_prisma_migrations`.
 *
 * Une migration déjà appliquée peut garder une ligne en échec (tentative
 * interrompue puis `resolve --applied`) : elle ne doit plus être annulée à
 * chaque démarrage. Les lignes déjà `rolled_back_at` sont également ignorées.
 *
 * @param {{ migration_name: string, finished_at: unknown, rolled_back_at?: unknown }[]} rows
 * @returns {{ applied: Set<string>, failed: string[] }}
 */
export function classifyMigrationRows(rows) {
  const applied = new Set(
    rows.filter((row) => row.finished_at !== null).map((row) => row.migration_name)
  );

  const failed = [...new Set(
    rows
      .filter((row) => row.finished_at === null
        && (row.rolled_back_at ?? null) === null
        && !applied.has(row.migration_name))
      .map((row) => row.migration_name)
  )];

  return { applied, failed };
}
