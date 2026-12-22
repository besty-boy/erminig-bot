import { Collection } from 'discord.js';
import { readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { logger } from '../utils/logger.js';
import * as env from '../utils/env.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Retourne le préfixe actif du bot (variable BOT_PREFIX, défaut "!").
 */
export function getPrefix() {
  if (typeof env.botPrefix === 'function') return env.botPrefix();
  return (process.env.BOT_PREFIX || '!').trim() || '!';
}

// Compatibilité pour les imports existants
export const DEFAULT_PREFIX = getPrefix();

/**
 * Adapte un Message Discord vers une interface compatible avec les modules
 * conçus initialement pour ChatInputCommandInteraction (moderation, levels, serverInfo).
 */
export function createMessageContext(message) {
  let replyMessage = null;

  const stripEphemeral = (payload) => {
    if (!payload || typeof payload !== 'object') return payload;
    const { ephemeral, ...rest } = payload;
    return rest;
  };

  const ctx = {
    user: message.author,
    member: message.member,
    memberPermissions: message.member?.permissions ?? null,
    guild: message.guild,
    guildId: message.guildId,
    channel: message.channel,
    client: message.client,
    deferred: false,
    replied: false,
    isButton: () => false,
    async reply(payload) {
      replyMessage = await message.reply(stripEphemeral(payload));
      ctx.replied = true;
      return replyMessage;
    },
    async deferReply() {
      ctx.deferred = true;
    },
    async deferUpdate() {
      ctx.deferred = true;
    },
    async editReply(payload) {
      const clean = stripEphemeral(payload);
      if (replyMessage && typeof replyMessage.edit === 'function') {
        replyMessage = await replyMessage.edit(clean);
      } else {
        replyMessage = await message.reply(clean);
      }
      ctx.replied = true;
      return replyMessage;
    },
    async followUp(payload) {
      return message.reply(stripEphemeral(payload));
    },
    async fetchReply() {
      return replyMessage;
    },
  };

  return ctx;
}

/**
 * Extrait un ID numérique Discord depuis une mention (<@123>, <#123>) ou un ID brut.
 */
function extractId(raw) {
  if (!raw) return null;
  const match = String(raw).match(/^<(?:@!?|#)(\d{17,20})>$|^(\d{17,20})$/);
  return match ? (match[1] || match[2]) : null;
}

export async function parseUserArg(message, raw) {
  const id = extractId(raw);
  if (!id) return null;
  return message.client.users.fetch(id).catch(() => null);
}

export async function parseMemberArg(message, raw) {
  const id = extractId(raw);
  if (!id) return null;
  return message.guild.members.fetch(id).catch(() => null);
}

export async function parseChannelArg(message, raw) {
  const id = extractId(raw);
  if (!id) return null;
  return message.guild.channels.fetch(id).catch(() => null);
}

/**
 * Recursively get all .js files from a directory.
 */
function getFiles(dir) {
  const files = [];

  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = join(dir, entry);
      if (statSync(fullPath).isDirectory()) {
        files.push(...getFiles(fullPath));
      } else if (entry.endsWith('.js')) {
        files.push(fullPath);
      }
    }
  } catch {
    // Directory doesn't exist yet — no prefix commands
  }

  return files;
}

/**
 * Load all prefix commands from src/commands/ into client.prefixCommands Collection.
 * Files that only export `data` (e.g. slash command /prono) are skipped.
 */
export async function loadPrefixCommands(client) {
  client.prefixCommands = new Collection();
  const prefix = getPrefix();

  const commandsDir = join(__dirname, '..', 'commands');
  const commandFiles = getFiles(commandsDir);
  let primaryCount = 0;

  for (const filePath of commandFiles) {
    try {
      const fileUrl = pathToFileURL(filePath).href;
      const command = await import(fileUrl);

      if (!command.name || !command.execute) {
        continue;
      }

      const normalized = {
        ...command,
        name: command.name.toLowerCase(),
        aliases: Array.isArray(command.aliases)
          ? command.aliases.map((a) => String(a).toLowerCase())
          : [],
        staffOnly: Boolean(command.staffOnly),
        permissions: command.permissions ?? null,
      };

      client.prefixCommands.set(normalized.name, normalized);
      primaryCount += 1;

      for (const alias of normalized.aliases) {
        client.prefixCommands.set(alias, normalized);
      }

      logger.info(`Loaded prefix command: ${prefix}${normalized.name}`);
    } catch (error) {
      logger.error(`Failed to load prefix command ${filePath}:`, error);
    }
  }

  logger.success(`Loaded ${primaryCount} prefix command(s) (${client.prefixCommands.size} entries with aliases).`);
}
