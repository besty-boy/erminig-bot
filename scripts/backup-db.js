import 'dotenv/config';
import prisma from '../src/database/client.js';
import { backupDatabase } from '../src/modules/ops/backup.js';

/**
 * Sauvegarde manuelle : `npm run backup`
 * Utile en local ou sur un VPS avec shell. En SFTP-only, la sauvegarde
 * quotidienne est déjà planifiée par le bot à 04h00 (Europe/Paris).
 */
try {
  const { file, pruned } = await backupDatabase();
  console.log(`Sauvegarde créée : ${file}`);
  if (pruned.length) console.log(`Anciennes sauvegardes supprimées : ${pruned.join(', ')}`);
} catch (error) {
  console.error('Échec de la sauvegarde :', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
