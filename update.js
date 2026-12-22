import 'dotenv/config';
import { logger } from './src/utils/logger.js';
import { autoUpdate } from './src/utils/selfUpdate.js';

/**
 * Mise à jour autonome du code — utilisable comme commande de démarrage
 * sur un VPS sans shell :  node update.js && node src/index.js
 *
 * Télécharge la dernière version de main (git si dépôt présent, sinon
 * tarball GitHub — voir src/utils/selfUpdate.js). Quitte TOUJOURS avec 0
 * pour ne jamais bloquer le démarrage du bot en cas d'échec réseau.
 */

const started = Date.now();
try {
  const summary = await autoUpdate();
  logger.info(`[update] ${summary} (${Date.now() - started}ms)`);
} catch (error) {
  logger.warn(`[update] échec (${Date.now() - started}ms), le bot démarre avec le code local :`, error.message?.slice(0, 200));
}
process.exit(0);
