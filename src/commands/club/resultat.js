import prisma from '../../database/client.js';
import { successEmbed, errorEmbed, infoEmbed } from '../../utils/embeds.js';
import { finalizeMatch, openMvpVote } from '../../modules/predictions/predictionManager.js';
import { logger } from '../../utils/logger.js';
import { getPrefix } from '../../handlers/prefixHandler.js';

export const name = 'resultat';
export const description = "Saisir le score final d'un match pour déclencher pronos et MVP (Staff)";
export const usage = '<score_rennes> <score_adversaire> [adversaire]';
export const staffOnly = true;

export async function execute(message, args) {
  const prefix = getPrefix();
  const scoreRennes = Number.parseInt(args[0], 10);
  const scoreOpponent = Number.parseInt(args[1], 10);
  const opponentFilter = args.slice(2).join(' ').trim() || null;

  if (
    !Number.isInteger(scoreRennes) || scoreRennes < 0 ||
    !Number.isInteger(scoreOpponent) || scoreOpponent < 0
  ) {
    await message.reply({
      embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)],
    });
    return;
  }

  try {
    const candidates = await prisma.match.findMany({
      where: {
        guildId: message.guildId,
        date: { lte: new Date() },
        OR: [
          { status: { not: 'finished' } },
          { fullTimeSent: false },
          { predictionResultsSent: false },
        ],
      },
      orderBy: { date: 'desc' },
      take: opponentFilter ? 20 : 5,
    });

    if (candidates.length === 0) {
      await message.reply({
        embeds: [infoEmbed('Aucun match', 'Tous les matchs sont déjà finalisés ou aucun match trouvé.')],
      });
      return;
    }

    let match;
    if (opponentFilter) {
      const lower = opponentFilter.toLowerCase();
      const filtered = candidates.filter((m) => m.opponent.toLowerCase().includes(lower));
      if (filtered.length === 0) {
        await message.reply({
          embeds: [errorEmbed('Adversaire inconnu', `Aucun match non finalisé contre **${opponentFilter}** trouvé.`)],
        });
        return;
      }
      match = filtered[0];
    } else {
      if (candidates.length > 1) {
        const list = candidates.map((m, i) =>
          `${i + 1}. **${m.opponent}** — ${new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })} ${m.score ? `(${m.score})` : '(score à définir)'}`
        ).join('\n');
        await message.reply({
          embeds: [errorEmbed(
            'Plusieurs matchs disponibles',
            `Plusieurs matchs non finalisés trouvés. Précise l'adversaire : \`${prefix}${name} ${scoreRennes} ${scoreOpponent} <adversaire>\`\n\n${list}`
          )],
        });
        return;
      }
      match = candidates[0];
    }

    const scoreStr = match.isHome ? `${scoreRennes}-${scoreOpponent}` : `${scoreOpponent}-${scoreRennes}`;
    const predictionCount = await prisma.prediction.count({ where: { matchId: match.id } });
    const guild = await prisma.guild.findUnique({ where: { id: message.guildId } });

    await finalizeMatch(match, guild, message.client, scoreStr);
    await openMvpVote(match.id, message.client);

    // Propage également la finalisation aux autres serveurs ayant le même match
    const otherGuildMatches = await prisma.match.findMany({
      where: {
        guildId: { not: message.guildId },
        status: { not: 'finished' },
        OR: [
          match.externalId ? { externalId: match.externalId } : null,
          match.roazhonMatchId ? { roazhonMatchId: match.roazhonMatchId } : null,
        ].filter(Boolean),
      },
    });

    for (const other of otherGuildMatches) {
      const otherGuild = await prisma.guild.findUnique({ where: { id: other.guildId } });
      if (otherGuild) {
        await finalizeMatch(other, otherGuild, message.client, scoreStr).catch((e) => {
          logger.warn(`Échec finalisation match sur guild ${other.guildId}:`, e.message);
        });
      }
    }

    const mvpLine = guild?.matchDayChannelId ? `\n🏆 Vote MVP ouvert dans <#${guild.matchDayChannelId}>` : '';
    await message.reply({
      embeds: [successEmbed(
        '✅ Match finalisé',
        `**${match.isHome ? 'Stade Rennais' : match.opponent} ${scoreStr} ${match.isHome ? match.opponent : 'Stade Rennais'}**\n\n` +
        `📊 ${predictionCount} pronostic(s) noté(s)${mvpLine}`
      )],
    });
  } catch (error) {
    logger.error(`Erreur ${prefix}resultat:`, error);
    await message.reply({
      embeds: [errorEmbed('Erreur', 'Impossible de finaliser le match. Vérifie les logs.')],
    }).catch(() => {});
  }
}
