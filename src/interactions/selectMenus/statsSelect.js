/**
 * Stats select menu handler (MVP rankings, top scorers & top assists).
 */
import { logger } from '../../utils/logger.js';
import { cardEmbed, errorEmbed } from '../../utils/embeds.js';
import {
  buildMvpRanking,
  buildScorerRanking,
  buildAssistRanking,
  createStatsSelectMenu,
} from '../../commands/club/stats.js';

export async function handleStatsSelect(interaction) {
  const choice = interaction.values[0];

  await interaction.deferUpdate();

  try {
    const row = createStatsSelectMenu(choice);

    if (choice === 'stats-mvp') {
      const ranking = await buildMvpRanking(interaction.guildId);
      const embed = cardEmbed('🏆 Palmarès Homme du Match', ranking);
      await interaction.editReply({ embeds: [embed], components: [row] });
    } else if (choice === 'stats-scorers') {
      const ranking = await buildScorerRanking(interaction.guildId);
      const embed = cardEmbed('⚽ Classement des Buteurs (Ligue 1)', ranking);
      await interaction.editReply({ embeds: [embed], components: [row] });
    } else if (choice === 'stats-assists') {
      const ranking = await buildAssistRanking(interaction.guildId);
      const embed = cardEmbed('🎯 Classement des Passeurs (Ligue 1)', ranking);
      await interaction.editReply({ embeds: [embed], components: [row] });
    }
  } catch (err) {
    logger.error('Erreur stats-select:', err);
    await interaction.editReply({
      embeds: [errorEmbed('Erreur', 'Impossible de charger cette catégorie de statistiques.')],
      components: [],
    });
  }
}
