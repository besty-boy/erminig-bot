import { Collection } from 'discord.js';
import { readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Recursively get all .js files from a directory.
 */
function getFiles(dir) {
  const files = [];
  const entries = readdirSync(dir);

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      // Skip staff/ — those are prefix commands, not slash commands
      if (entry === 'staff') continue;
      files.push(...getFiles(fullPath));
    } else if (entry.endsWith('.js')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Load ONLY the /prono slash command into client.commands Collection.
 * All other commands are loaded as prefix commands by prefixHandler.js.
 */
export async function loadCommands(client) {
  client.commands = new Collection();

  const commandsDir = join(__dirname, '..', 'commands');
  const commandFiles = getFiles(commandsDir);

  for (const filePath of commandFiles) {
    try {
      const fileUrl = pathToFileURL(filePath).href;
      const command = await import(fileUrl);

      if (!command.data || !command.execute) {
        continue;
      }

      if (command.data.name !== 'prono') {
        continue;
      }

      client.commands.set(command.data.name, command);
      logger.info(`Loaded slash command: /${command.data.name}`);
    } catch (error) {
      logger.error(`Failed to load command ${filePath}:`, error);
    }
  }

  logger.success(`Loaded ${client.commands.size} slash command(s).`);
}
