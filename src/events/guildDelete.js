import { Events } from 'discord.js';
import prisma from '../database/client.js';
import { logger } from '../utils/logger.js';

export const name = Events.GuildDelete;

export async function execute(guild) {
  logger.info(`Left guild: ${guild.name} (${guild.id})`);

  // On ne supprime pas immédiatement : la purge RGPD intervient après
  // GUILD_RETENTION_DAYS (30 jours par défaut), au cas où le bot revient.
  try {
    await prisma.guild.update({
      where: { id: guild.id },
      data: { leftAt: new Date() },
    });
  } catch (error) {
    // Le serveur peut ne pas encore avoir de ligne Guild.
    logger.warn(`[guilds] Impossible de marquer ${guild.id} comme parti : ${error.message}`);
  }
}
