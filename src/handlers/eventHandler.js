import { readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Load all events from src/events/ and attach them to the client.
 */
export async function loadEvents(client) {
  const eventsDir = join(__dirname, '..', 'events');
  const eventFiles = readdirSync(eventsDir).filter(f => f.endsWith('.js'));

  for (const file of eventFiles) {
    try {
      const filePath = join(eventsDir, file);
      const fileUrl = pathToFileURL(filePath).href;
      const event = await import(fileUrl);

      if (!event.name || !event.execute) {
        logger.warn(`Event file ${file} is missing 'name' or 'execute' export — skipping.`);
        continue;
      }

      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
      } else {
        client.on(event.name, (...args) => event.execute(...args));
      }

      logger.info(`Loaded event: ${event.name}${event.once ? ' (once)' : ''}`);
    } catch (error) {
      logger.error(`Failed to load event ${file}:`, error);
    }
  }

  logger.success(`Loaded ${eventFiles.length} events.`);
}
