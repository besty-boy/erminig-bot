/**
 * Modal submit router.
 */
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { requireAdmin } from '../../utils/permissions.js';
import { buildMainConfigMessage } from '../../modules/config/panel.js';

export async function handleModalSubmit(interaction) {
  if (interaction.customId === 'config-modal-social') {
    return await handleSocialModal(interaction);
  }
  if (interaction.customId === 'config-modal-delete-social') {
    return await handleDeleteSocialModal(interaction);
  }
}

async function handleSocialModal(interaction) {
  if (!requireAdmin(interaction)) return;
  
  const platform = interaction.fields.getTextInputValue('social-platform').toLowerCase().trim();
  const feedUrl = interaction.fields.getTextInputValue('social-rss-url').trim();

  if (!['youtube', 'twitter', 'tiktok'].includes(platform)) {
    await interaction.reply({
      content: '❌ Plateforme invalide. Choisis uniquement : `youtube`, `twitter` ou `tiktok`.',
      ephemeral: true,
    });
    return;
  }

  try {
    const existingFeed = await prisma.socialFeed.findFirst({
      where: {
        guildId: interaction.guildId,
        platform,
      },
    });

    if (existingFeed) {
      await prisma.socialFeed.update({
        where: { id: existingFeed.id },
        data: { feedUrl },
      });
    } else {
      await prisma.socialFeed.create({
        data: {
          guildId: interaction.guildId,
          platform,
          feedUrl,
        },
      });
    }

    const configMsg = await buildMainConfigMessage(interaction.guildId);
    await interaction.reply({
      content: `✅ Flux social **${platform.toUpperCase()}** configuré avec succès !`,
      ephemeral: true,
    });
    
    // Update the message where the modal was opened
    await interaction.message.edit(configMsg).catch(() => {});
  } catch (error) {
    logger.error('Error saving modal social config:', error);
    await interaction.reply({
      content: '❌ Impossible de configurer le flux social.',
      ephemeral: true,
    });
  }
}

async function handleDeleteSocialModal(interaction) {
  if (!requireAdmin(interaction)) return;
  
  const platform = interaction.fields.getTextInputValue('delete-social-platform').toLowerCase().trim();

  if (!['youtube', 'twitter', 'tiktok'].includes(platform)) {
    await interaction.reply({
      content: '❌ Plateforme invalide. Choisis uniquement : `youtube`, `twitter` ou `tiktok`.',
      ephemeral: true,
    });
    return;
  }

  try {
    const deleteResult = await prisma.socialFeed.deleteMany({
      where: {
        guildId: interaction.guildId,
        platform,
      },
    });

    const configMsg = await buildMainConfigMessage(interaction.guildId);
    
    if (deleteResult.count > 0) {
      await interaction.reply({
        content: `✅ Flux social **${platform.toUpperCase()}** supprimé avec succès !`,
        ephemeral: true,
      });
    } else {
      await interaction.reply({
        content: `⚠️ Aucun flux social **${platform.toUpperCase()}** n'est configuré pour ce serveur.`,
        ephemeral: true,
      });
    }
    
    // Update the message where the modal was opened
    await interaction.message.edit(configMsg).catch(() => {});
  } catch (error) {
    logger.error('Error deleting modal social config:', error);
    await interaction.reply({
      content: '❌ Impossible de supprimer le flux social.',
      ephemeral: true,
    });
  }
}
