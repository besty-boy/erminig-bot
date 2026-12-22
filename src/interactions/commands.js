/**
 * Slash Command dispatcher.
 */
import { logger } from '../utils/logger.js';
import { errorEmbed } from '../utils/embeds.js';
import { isStaff } from '../utils/permissions.js';

export async function handleSlashCommand(interaction) {
  const command = interaction.client.commands.get(interaction.commandName);

  if (!command) {
    logger.warn(`Unknown command: ${interaction.commandName}`);
    return;
  }

  try {
    // Défense centrale : même si une commande oublie sa propre vérification,
    // un flag `staffOnly` suffit à bloquer un membre non staff.
    if (command.staffOnly && !(await isStaff(interaction))) {
      await interaction.reply({
        embeds: [errorEmbed('Accès refusé', 'Cette commande est réservée au staff du serveur.')],
        ephemeral: true,
      }).catch(() => {});
      return;
    }

    await command.execute(interaction);
  } catch (error) {
    logger.error(`Error executing /${interaction.commandName}:`, error);

    const embed = errorEmbed(
      'Erreur',
      "Une erreur est survenue lors de l'exécution de cette commande."
    );

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ embeds: [embed], ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ embeds: [embed], ephemeral: true }).catch(() => {});
    }
  }
}
