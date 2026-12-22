import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { logger } from './logger.js';
import { allowedGuildIds, isGuildAllowed } from './env.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Cache mémoire pour éviter de redéployer deux fois sur les mêmes serveurs dans un même cycle de vie. */
const deployedGuilds = new Set();
let globalCommandsCleared = false;

export function resetDeploymentCache() {
  deployedGuilds.clear();
  globalCommandsCleared = false;
}

/**
 * Récupère récursivement tous les fichiers de commandes slash .js
 * en ignorant le dossier staff/ (commandes à préfixe).
 *
 * @param {string} dir
 * @returns {string[]}
 */
export function getSlashCommandFiles(dir) {
  const files = [];
  const entries = readdirSync(dir);

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      if (entry === 'staff') continue;
      files.push(...getSlashCommandFiles(fullPath));
    } else if (entry.endsWith('.js')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Charge les définitions JSON de toutes les commandes slash.
 *
 * @param {string} [commandsDir]
 * @returns {Promise<any[]>}
 */
export async function collectCommands(commandsDir = join(__dirname, '..', 'commands')) {
  const commands = [];
  const files = getSlashCommandFiles(commandsDir);

  for (const filePath of files) {
    try {
      const fileUrl = pathToFileURL(filePath).href;
      const command = await import(fileUrl);
      if (command.data && typeof command.data.toJSON === 'function' && command.data.name === 'prono') {
        commands.push(command.data.toJSON());
      }
    } catch (error) {
      logger.error(`[deploy] Erreur lors du chargement de ${filePath} :`, error);
    }
  }

  return commands;
}

/**
 * Déploie les commandes slash auprès de l'API Discord REST.
 *
 * Supporte :
 *  - Appel depuis `src/index.js` (avant la connexion du bot, via GUILD_ID de l'environnement)
 *  - Appel depuis `ready.js` (avec l'instance `client` connectée, auto-détection de tous les serveurs rejoints)
 *  - Appel manuel depuis `deploy-commands.js` (`npm run deploy-commands`)
 *
 * @param {object} [options]
 * @param {import('discord.js').Client} [options.client]
 * @param {string} [options.token]
 * @param {string} [options.clientId]
 * @param {string|string[]} [options.guildId]
 * @param {string[]} [options.guildIds]
 * @param {string} [options.commandsDir]
 * @param {boolean} [options.force]
 * @returns {Promise<{success: boolean, count?: number, guilds?: string[], global?: boolean, skipped?: boolean, reason?: string, error?: any}>}
 */
export async function deployCommands(options = {}) {
  const client = options.client;

  const token = options.token !== undefined
    ? options.token
    : (client?.token || process.env.DISCORD_TOKEN);

  const clientId = options.clientId !== undefined
    ? options.clientId
    : (client?.user?.id || process.env.DISCORD_CLIENT_ID);

  if (!token || !clientId) {
    logger.warn('[deploy] DISCORD_TOKEN ou DISCORD_CLIENT_ID manquant — déploiement des commandes ignoré.');
    return { success: false, reason: 'missing_credentials' };
  }

  // Si le client a déjà ses commandes chargées en mémoire, on les réutilise directement
  let commands;
  if (client?.commands && client.commands.size > 0) {
    commands = Array.from(client.commands.values())
      .filter((cmd) => cmd.data && typeof cmd.data.toJSON === 'function')
      .map((cmd) => cmd.data.toJSON());
  } else {
    const commandsDir = options.commandsDir || join(__dirname, '..', 'commands');
    commands = await collectCommands(commandsDir);
  }

  if (!commands || commands.length === 0) {
    logger.warn('[deploy] Aucune commande slash trouvée à enregistrer.');
    return { success: false, reason: 'no_commands' };
  }

  // Détermination de la liste des serveurs cibles.
  // Si ALLOWED_GUILD_IDS (ou GUILD_ID) est défini, on filtre dessus ; sinon on déploie sur tous les serveurs rejoints.
  const restrictedGuilds = allowedGuildIds();
  let targetGuildIds = null;
  if (options.guildIds && Array.isArray(options.guildIds) && options.guildIds.length > 0) {
    targetGuildIds = options.guildIds.map((id) => String(id).trim()).filter(Boolean);
  } else if (options.guildId !== undefined && options.guildId !== null) {
    const raw = Array.isArray(options.guildId) ? options.guildId.join(',') : String(options.guildId);
    targetGuildIds = raw.split(',').map((id) => id.trim()).filter(Boolean);
  } else if (client?.guilds?.cache && client.guilds.cache.size > 0) {
    targetGuildIds = Array.from(client.guilds.cache.keys());
  } else {
    targetGuildIds = restrictedGuilds;
  }

  targetGuildIds = Array.from(new Set(
    (targetGuildIds || []).filter((id) => restrictedGuilds.length === 0 || isGuildAllowed(id))
  ));

  if (targetGuildIds.length === 0) {
    logger.warn('[deploy] Aucun serveur cible — déploiement ignoré.');
    return { success: false, reason: 'no_allowed_guilds' };
  }

  const rest = new REST({ version: '10' }).setToken(token);

  try {
    // Nettoyage unique des anciennes commandes globales (migration vers guild-only).
    if (!globalCommandsCleared) {
      try {
        await rest.put(Routes.applicationCommands(clientId), { body: [] });
        globalCommandsCleared = true;
      } catch (err) {
        logger.warn('[deploy] Impossible de vider les commandes globales (peut être ignoré) :', err.message?.slice(0, 100));
      }
    }

    const pendingGuildIds = options.force
      ? targetGuildIds
      : targetGuildIds.filter((id) => !deployedGuilds.has(id));

    if (pendingGuildIds.length === 0) {
      return { success: true, count: commands.length, guilds: targetGuildIds, skipped: true };
    }

    logger.info(`[deploy] Enregistrement de ${commands.length} commande(s) slash sur ${pendingGuildIds.length} serveur(s)...`);

    for (const guildId of pendingGuildIds) {
      const data = await rest.put(
        Routes.applicationGuildCommands(clientId, guildId),
        { body: commands }
      );
      deployedGuilds.add(guildId);
      logger.info(`[deploy] ✅ ${data.length} commande(s) enregistrée(s) sur le serveur ${guildId}.`);
    }
    return { success: true, count: commands.length, guilds: targetGuildIds };
  } catch (error) {
    logger.error('[deploy] Échec de l\'enregistrement des commandes slash :', error);
    return { success: false, error };
  }
}
