/**
 * Interaction Router — dispatches Discord interactions to specialized handlers.
 * This replaced the monolithic interactionCreate.js (880+ lines) with a modular architecture.
 */
import { Events } from 'discord.js';
import { logger } from '../utils/logger.js';
import { errorEmbed } from '../utils/embeds.js';

// ─── Handler imports ───
import { handleSlashCommand } from '../interactions/commands.js';
import { handleStringSelectMenu } from '../interactions/selectMenus/index.js';
import { handleChannelSelectMenu } from '../interactions/selectMenus/configChannelSelect.js';
import { handleRoleSelectMenu } from '../interactions/selectMenus/configRoleSelect.js';
import { handleModalSubmit } from '../interactions/modals/index.js';
import { handleButton } from '../interactions/buttons/index.js';

export const name = Events.InteractionCreate;

export async function execute(interaction) {
  try {
    if (interaction.isChatInputCommand()) {
      return await handleSlashCommand(interaction);
    }

    if (interaction.isAutocomplete()) {
      // Handler pour les autocomplete — dispatch vers la commande concernée
      const command = interaction.client.commands.get(interaction.commandName);
      if (command?.autocomplete) {
        return await command.autocomplete(interaction);
      }
      return;
    }

    if (interaction.isStringSelectMenu()) {
      return await handleStringSelectMenu(interaction);
    }

    if (interaction.isChannelSelectMenu()) {
      return await handleChannelSelectMenu(interaction);
    }

    if (interaction.isRoleSelectMenu()) {
      return await handleRoleSelectMenu(interaction);
    }

    if (interaction.isModalSubmit()) {
      return await handleModalSubmit(interaction);
    }

    if (interaction.isButton()) {
      return await handleButton(interaction);
    }
  } catch (error) {
    logger.error(`Unhandled interaction error (type=${interaction.type}, id=${interaction.customId || interaction.commandName}):`, error);

    const embed = errorEmbed('Erreur', "Une erreur est survenue lors du traitement de cette interaction.");
    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [embed], ephemeral: true });
      } else {
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
    } catch {
      // Interaction déjà expirée ou inaccessible
    }
  }
}
