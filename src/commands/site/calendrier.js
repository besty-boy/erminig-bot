import prisma from '../../database/client.js';
import { cardEmbed, infoEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { withCanva } from '../../utils/canvaAssets.js';

export const name = 'calendrier';
export const description = 'Les prochaines rencontres du Stade Rennais';
export const aliases = ['cal', 'fixtures'];

export async function execute(message) {
  try {
    const cutoff = new Date(Date.now() - 3 * 3600 * 1000);
    const upcoming = await prisma.match.findMany({
      where: {
        guildId: message.guildId,
        status: { not: 'finished' },
        date: { gte: cutoff },
      },
      orderBy: { date: 'asc' },
      take: 5,
    });

    if (!upcoming.length) {
      await message.reply({
        embeds: [infoEmbed('Calendrier', 'Aucune rencontre à venir n’est enregistrée pour le moment.')],
      });
      return;
    }

    const lines = upcoming.map((match) => {
      const home = match.isHome ? 'Stade Rennais' : match.opponent;
      const away = match.isHome ? match.opponent : 'Stade Rennais';
      const ts = Math.floor(new Date(match.date).getTime() / 1000);
      const comp = match.competition ? ` — *${match.competition}*` : '';
      return `• **${home} – ${away}**${comp}\n<t:${ts}:F>`;
    }).join('\n\n');

    const embed = cardEmbed('Calendrier', lines);
    await message.reply(withCanva(embed, 'matchday'));
  } catch (error) {
    logger.error('Erreur calendrier :', error);
    await message.reply({ embeds: [infoEmbed('Erreur', 'Impossible de lire le calendrier.')] }).catch(() => {});
  }
}
