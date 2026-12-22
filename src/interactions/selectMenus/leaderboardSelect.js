/**
 * Leaderboard select menu handler (XP & Predictions).
 */
import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { cardEmbed, errorEmbed } from '../../utils/embeds.js';
import { sendLeaderboard } from '../../modules/levels/levelPanels.js';

export async function handleLeaderboardSelect(interaction) {
  const choice = interaction.values[0];
  await interaction.deferUpdate();

  try {
    const selectRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('leaderboard-select')
        .setPlaceholder('Choisis un classement')
        .addOptions(
          new StringSelectMenuOptionBuilder()
            .setLabel('XP / Niveaux')
            .setDescription('Classement par activité et niveaux')
            .setValue('lb-xp')
            .setEmoji('📈')
            .setDefault(choice === 'lb-xp'),
          new StringSelectMenuOptionBuilder()
            .setLabel('Classement Pronostics')
            .setDescription('Top pronostiqueurs de la saison')
            .setValue('lb-prono')
            .setEmoji('🔮')
            .setDefault(choice === 'lb-prono'),
        ),
    );

    if (choice === 'lb-xp') {
      await sendLeaderboard(interaction, 0);
    } else if (choice === 'lb-prono') {
      const usersWithPredictions = await prisma.user.findMany({
        where: { guildId: interaction.guildId },
        include: { predictions: { where: { pointsEarned: { not: null } } } },
      });

      const leaderboard = usersWithPredictions
        .map((u) => ({
          discordId: u.discordId,
          points: u.predictions.reduce((sum, p) => sum + (p.pointsEarned || 0), 0),
          exacts: u.predictions.filter((p) => p.pointsEarned === 3).length,
        }))
        .filter((u) => u.points > 0)
        .sort((a, b) => b.points - a.points || b.exacts - a.exacts)
        .slice(0, 10);

      let rankingText;
      if (leaderboard.length === 0) {
        rankingText = '*Aucun point n\'a encore été marqué cette saison.*';
      } else {
        rankingText = leaderboard.map((entry, idx) => {
          let medal = '◽';
          if (idx === 0) medal = '🥇';
          else if (idx === 1) medal = '🥈';
          else if (idx === 2) medal = '🥉';
          return `${medal} <@${entry.discordId}> • **${entry.points} pts** (${entry.exacts} score(s) exact(s))`;
        }).join('\n');
      }

      const embed = cardEmbed('🔮 Classement des Pronostiqueurs', rankingText);
      await interaction.editReply({ embeds: [embed], components: [selectRow] });
    }
  } catch (err) {
    logger.error('Erreur leaderboard-select:', err);
    await interaction.editReply({ embeds: [errorEmbed('Erreur', 'Impossible de charger ce classement.')], components: [] });
  }
}
