import { AttachmentBuilder } from 'discord.js';
import prisma from '../../database/client.js';
import { cardEmbed, infoEmbed, COLORS } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { generateMatchCard } from '../../utils/matchCard.js';

export const name = 'match';
export const description = 'Match du jour ou prochaine rencontre du Stade Rennais';

function localScores(score) {
  const parsed = /^(\d+)\s*-\s*(\d+)$/.exec(String(score || '').trim());
  return parsed
    ? { homeScore: Number(parsed[1]), awayScore: Number(parsed[2]) }
    : { homeScore: null, awayScore: null };
}

function fromLocal(match) {
  const { homeScore, awayScore } = localScores(match.score);
  return {
    homeTeam: match.isHome ? 'Stade Rennais' : match.opponent,
    awayTeam: match.isHome ? match.opponent : 'Stade Rennais',
    homeCode: match.isHome ? 'SRFC' : '',
    awayCode: match.isHome ? '' : 'SRFC',
    homeLogoUrl: match.isHome ? null : match.opponentLogoUrl,
    awayLogoUrl: match.isHome ? match.opponentLogoUrl : null,
    competition: match.competition || '',
    status: match.status || 'upcoming',
    homeScore,
    awayScore,
    date: match.date,
    stadium: match.isHome ? (match.stadium || 'Roazhon Park') : 'Extérieur',
  };
}

function localEmbed(match) {
  const home = match.isHome ? 'Stade Rennais' : match.opponent;
  const away = match.isHome ? match.opponent : 'Stade Rennais';
  const kickoff = Math.floor(new Date(match.date).getTime() / 1000);
  const lieu = match.isHome ? (match.stadium || 'Roazhon Park') : (match.stadium || 'Extérieur');
  const score = match.score ? `Score : **${match.score}**` : 'Score pas encore connu';
  return cardEmbed(
    'Prochain match',
    `${home} – ${away}\n${score}`,
    [
      { name: 'Compétition', value: match.competition || '—', inline: true },
      { name: 'Lieu', value: lieu, inline: true },
      { name: 'Coup d’envoi', value: `<t:${kickoff}:F>`, inline: false },
    ],
    COLORS.primary
  );
}

export async function execute(message) {
  try {
    const local = await prisma.match.findFirst({
      where: {
        guildId: message.guildId,
        status: { not: 'finished' },
        date: { gte: new Date(Date.now() - 3 * 60 * 60 * 1000) },
      },
      orderBy: { date: 'asc' },
    });

    if (!local) {
      await message.reply({
        embeds: [infoEmbed('Calendrier', 'Aucun match à venir n’est enregistré pour le moment.')],
      });
      return;
    }

    try {
      const image = await generateMatchCard(fromLocal(local));
      await message.reply({
        files: [new AttachmentBuilder(image, { name: 'match.png' })],
      });
    } catch (error) {
      logger.error('Erreur de génération de la carte match :', error);
      await message.reply(withCanva(localEmbed(local), 'matchday'));
    }
  } catch (error) {
    logger.error('Erreur match :', error);
    await message.reply({ embeds: [infoEmbed('Erreur', 'Impossible de lire le calendrier pour le moment.')] }).catch(() => {});
  }
}
