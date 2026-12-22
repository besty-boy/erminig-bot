import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  migrationsToResolve, missingMigrations, classifyMigrationRows, MIGRATIONS,
} from '../src/database/schemaGuard.js';

/**
 * Construit une photographie de schéma à partir d'une liste de tables et de
 * colonnes, dans la forme attendue par schemaGuard.
 */
function schema({ tables = [], guildColumns = [], playerColumns = [] }) {
  const columns = {};
  if (guildColumns.length > 0) columns.Guild = new Set(guildColumns);
  if (playerColumns.length > 0) columns.Player = new Set(playerColumns);
  return {
    tables: new Set(tables),
    columns,
  };
}

const BASELINE = '20261105000000_baseline';
const RT_REFONTE = '20261105180000_rt_refonte';
const OFFICIAL_READY = '20261105200000_official_ready';
const OPEN_SOURCE_CLEANUP = '20261222170000_open_source_cleanup';

test('base neuve : aucune migration à réconcilier, tout est à déployer', () => {
  const empty = schema({});
  assert.deepEqual(migrationsToResolve(empty), []);
  assert.deepEqual(missingMigrations(empty), [BASELINE, RT_REFONTE, OFFICIAL_READY, OPEN_SOURCE_CLEANUP]);
});

test('base créée par db push sans historique : les quatre signatures sont détectées', () => {
  const db = schema({
    tables: ['Guild', 'User', 'Player', 'ModerationCase'],
    guildColumns: ['id', 'suggestionChannelId', 'leftAt'],
    playerColumns: ['id'],
  });
  assert.deepEqual(migrationsToResolve(db), [BASELINE, RT_REFONTE, OFFICIAL_READY, OPEN_SOURCE_CLEANUP]);
  assert.deepEqual(missingMigrations(db), []);
});

test('base partiellement migrée : seules les migrations absentes sont résolues', () => {
  const db = schema({
    tables: ['Guild', 'User', 'ModerationCase'],
    guildColumns: ['id', 'suggestionChannelId'],
  });
  assert.deepEqual(migrationsToResolve(db, new Set([BASELINE])), [RT_REFONTE]);
  assert.deepEqual(missingMigrations(db), [OFFICIAL_READY, OPEN_SOURCE_CLEANUP]);
});

test('une migration déjà enregistrée n est jamais résolue deux fois', () => {
  const db = schema({
    tables: ['Guild', 'User', 'Player', 'ModerationCase'],
    guildColumns: ['id', 'suggestionChannelId', 'leftAt'],
    playerColumns: ['id'],
  });
  assert.deepEqual(
    migrationsToResolve(db, new Set([BASELINE, RT_REFONTE, OFFICIAL_READY, OPEN_SOURCE_CLEANUP])),
    []
  );
});

test('rt_refonte exige ModerationCase ET la colonne des salons RT', () => {
  const sansTable = schema({
    tables: ['Guild', 'User'],
    guildColumns: ['id', 'suggestionChannelId'],
  });
  const sansColonne = schema({
    tables: ['Guild', 'User', 'ModerationCase'],
    guildColumns: ['id'],
  });
  assert.ok(!migrationsToResolve(sansTable, new Set([BASELINE])).includes(RT_REFONTE));
  assert.ok(!migrationsToResolve(sansColonne, new Set([BASELINE])).includes(RT_REFONTE));
});

test('chaque migration déclare un nom et une signature', () => {
  for (const migration of MIGRATIONS) {
    assert.match(migration.name, /^\d{14}_[a-z0-9_]+$/);
    assert.equal(typeof migration.appliedWhen, 'function');
    assert.ok(migration.description.length > 0);
  }
});

test('classifyMigrationRows ignore une ligne en échec déjà appliquée par ailleurs', () => {
  const history = classifyMigrationRows([
    { migration_name: RT_REFONTE, finished_at: new Date(), rolled_back_at: null },
    { migration_name: RT_REFONTE, finished_at: null, rolled_back_at: null },
  ]);
  assert.ok(history.applied.has(RT_REFONTE));
  assert.deepEqual(history.failed, []);
});

test('classifyMigrationRows ignore une migration déjà annulée', () => {
  const history = classifyMigrationRows([
    { migration_name: RT_REFONTE, finished_at: null, rolled_back_at: new Date() },
  ]);
  assert.deepEqual(history.failed, []);
  assert.equal(history.applied.size, 0);
});

test('classifyMigrationRows remonte une vraie migration en échec, sans doublon', () => {
  const history = classifyMigrationRows([
    { migration_name: OFFICIAL_READY, finished_at: null, rolled_back_at: null },
    { migration_name: OFFICIAL_READY, finished_at: null, rolled_back_at: null },
  ]);
  assert.deepEqual(history.failed, [OFFICIAL_READY]);
});

test('la migration 20261222170000_open_source_cleanup supprime tribuneChannelId et roazhonPlayerId', () => {
  const file = path.join(
    process.cwd(),
    'prisma/migrations/20261222170000_open_source_cleanup/migration.sql'
  );
  assert.equal(existsSync(file), true, 'migration.sql doit exister');
  const sql = readFileSync(file, 'utf8');
  assert.match(sql, /ALTER TABLE "Guild" DROP COLUMN "tribuneChannelId"/);
  assert.match(sql, /ALTER TABLE "Player" DROP COLUMN "roazhonPlayerId"/);
});
