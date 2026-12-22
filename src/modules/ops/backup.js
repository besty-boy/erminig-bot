/**
 * Sauvegarde SQLite cohérente via `VACUUM INTO`.
 *
 * Contrairement à une copie de fichier, `VACUUM INTO` produit un snapshot
 * transactionnel même si la base est en cours d'utilisation. Les fichiers
 * restent locaux (dossier `backups/`, protégé de l'auto-update) : à copier
 * hors du VPS depuis le panel ou par SFTP.
 */

import { mkdirSync, readdirSync, statSync, unlinkSync } from 'fs';
import { join, resolve } from 'path';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { intEnv } from '../../utils/env.js';
import { backupFileName, filesToPrune } from './policy.js';

export function backupDirectory() {
  return resolve(process.env.BACKUP_DIR || 'backups');
}

/**
 * @param {{ keep?: number, now?: Date }} [options]
 * @returns {Promise<{ file: string, pruned: string[] }>}
 */
export async function backupDatabase({ keep = intEnv('BACKUP_KEEP', 7), now = new Date() } = {}) {
  const directory = backupDirectory();
  mkdirSync(directory, { recursive: true });

  const file = join(directory, backupFileName(now));
  const sqlPath = file.replace(/'/g, "''");

  // VACUUM INTO refuse d'écraser un fichier existant — le nom horodaté l'évite.
  await prisma.$executeRawUnsafe(`VACUUM INTO '${sqlPath}'`);

  const pruned = filesToPrune(
    readdirSync(directory).filter((name) => name.startsWith('erminig-') && name.endsWith('.db')),
    keep
  );
  for (const name of pruned) {
    try {
      unlinkSync(join(directory, name));
    } catch (error) {
      logger.warn(`[backup] suppression impossible (${name}) : ${error.message}`);
    }
  }

  const size = statSync(file).size;
  logger.success(`[backup] snapshot ${file} (${Math.round(size / 1024)} Ko, ${pruned.length} ancien(s) supprimé(s))`);
  return { file, pruned };
}
