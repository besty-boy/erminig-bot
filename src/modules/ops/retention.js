/**
 * Rétention RGPD — purge quotidienne des données devenues inutiles.
 *
 * - ModerationCase : historique des sanctions (1 an par défaut)
 * - Ticket fermé    : transcriptions / métadonnées (90 jours)
 * - Guilde partie   : toutes les données du serveur (30 jours après le départ)
 *
 * Les durées sont configurables dans `.env` ; aucune donnée n'est supprimée
 * sans que la date de référence soit dépassée.
 */

import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { intEnv } from '../../utils/env.js';
import { retentionCutoff } from './policy.js';

/**
 * @param {{ now?: Date }} [options]
 * @returns {Promise<{ moderationCases: number, closedTickets: number, guilds: number }>}
 */
export async function purgeExpiredData({ now = new Date() } = {}) {
  const moderationDays = intEnv('MODERATION_RETENTION_DAYS', 365);
  const ticketDays = intEnv('TICKET_RETENTION_DAYS', 90);
  const guildDays = intEnv('GUILD_RETENTION_DAYS', 30);

  const [moderation, tickets, guilds] = await prisma.$transaction([
    prisma.moderationCase.deleteMany({
      where: { createdAt: { lt: retentionCutoff(moderationDays, now) } },
    }),
    prisma.ticket.deleteMany({
      where: {
        status: 'closed',
        closedAt: { lt: retentionCutoff(ticketDays, now) },
      },
    }),
    prisma.guild.deleteMany({
      where: { leftAt: { lt: retentionCutoff(guildDays, now) } },
    }),
  ]);

  const result = {
    moderationCases: moderation.count,
    closedTickets: tickets.count,
    guilds: guilds.count,
  };

  if (result.moderationCases || result.closedTickets || result.guilds) {
    logger.info(`[retention] purgé — sanctions: ${result.moderationCases}, tickets: ${result.closedTickets}, serveurs partis: ${result.guilds}`);
  } else {
    logger.info('[retention] rien à purger.');
  }

  return result;
}
