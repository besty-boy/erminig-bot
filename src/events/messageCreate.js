import { Events } from 'discord.js';
import { addXp } from '../modules/levels/xpManager.js';
import { getPrefix } from '../handlers/prefixHandler.js';
import { logger } from '../utils/logger.js';
import { errorEmbed } from '../utils/embeds.js';
import { checkStaffMessage, isBotOwnerSync } from '../utils/permissions.js';

export const name = Events.MessageCreate;

export async function execute(message) {
  // Ignore bots and DMs
  if (message.author.bot || !message.guild) return;

  const prefix = getPrefix();

  // ─── Prefix Commands ───
  if (message.content.startsWith(prefix)) {
    const rawBody = message.content.slice(prefix.length).trim();
    if (!rawBody) return;

    const args = rawBody.split(/\s+/);
    const commandName = args.shift()?.toLowerCase();
    if (!commandName) return;

    const command = message.client.prefixCommands?.get(commandName);
    if (command) {
      logger.info(`[Command] Tentative d'exécution de ${prefix}${commandName} par ${message.author.tag}`);

      // Contrôle central staffOnly
      if (command.staffOnly && !(await checkStaffMessage(message))) {
        await message.reply({
          embeds: [errorEmbed('Accès refusé', 'Cette commande est réservée au staff du serveur.')],
        }).catch(() => null);
        return;
      }

      // Contrôle central des permissions Discord requises (bypass proprio du bot)
      if (command.permissions && !isBotOwnerSync(message.author.id, message.client)) {
        const hasPerm = message.member?.permissions?.has(command.permissions) ?? false;
        if (!hasPerm && !command.staffOnly) {
          await message.reply({
            embeds: [errorEmbed('Permissions insuffisantes', "Tu n'as pas les permissions nécessaires pour exécuter cette commande.")],
          }).catch(() => null);
          return;
        }
      }

      try {
        await command.execute(message, args);
      } catch (error) {
        logger.error(`Error executing ${prefix}${commandName}:`, error);
        const reply = await message.reply({
          embeds: [errorEmbed('Erreur', 'Une erreur est survenue.')],
        }).catch(() => null);
        // Auto-delete error after 5s
        if (reply) {
          setTimeout(() => {
            reply.delete().catch(() => {});
          }, 5_000);
        }
      }
      return; // Don't process XP for prefix commands
    }
  }

  // ─── XP Processing ───
  try {
    await addXp(message);
  } catch (error) {
    logger.error('Error processing XP for message:', error);
  }
}
