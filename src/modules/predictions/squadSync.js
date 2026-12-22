import { logger } from '../../utils/logger.js';

/**
 * Synchronisation locale d'effectif désactivée.
 */
export async function syncSrfcSquad() {
  logger.info('Synchro d\'effectif locale désactivée.');
  return { totalUpserted: 0, totalCleaned: 0, squadCount: 0 };
}
