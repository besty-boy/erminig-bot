/**
 * Button interaction router — dispatches to specialized handlers.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { errorEmbed, successEmbed } from '../../utils/embeds.js';
import { requireAdmin, requireStaff } from '../../utils/permissions.js';
import { createTicket, closeTicket } from '../../modules/tickets/ticketManager.js';
import { sendRankCard, sendLeaderboard, sendRanksPanel } from '../../modules/levels/levelPanels.js';
import { sendServerInfo } from '../../modules/serverInfo/infoPanels.js';
import { buildMainConfigMessage } from '../../modules/config/panel.js';
import { closeMvpVote } from '../../modules/predictions/predictionManager.js';

export async function handleButton(interaction) {
  const customId = interaction.customId;

  try {
    // ─── Config Buttons ───
    if (customId === 'config-back-to-main') {
      if (!requireAdmin(interaction)) return;
      const configMsg = await buildMainConfigMessage(interaction.guildId);
      await interaction.update(configMsg);
      return;
    }

    if (customId === 'config-btn-add-social') {
      if (!requireAdmin(interaction)) return;
      
      const modal = new ModalBuilder()
        .setCustomId('config-modal-social')
        .setTitle('Flux Réseaux Sociaux (RSS)');

      const platformInput = new TextInputBuilder()
        .setCustomId('social-platform')
        .setLabel('Plateforme (youtube, twitter, tiktok)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ex: youtube')
        .setRequired(true);

      const urlInput = new TextInputBuilder()
        .setCustomId('social-rss-url')
        .setLabel('URL du flux RSS')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ex: https://www.youtube.com/feeds/...')
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(platformInput),
        new ActionRowBuilder().addComponents(urlInput)
      );

      await interaction.showModal(modal);
      return;
    }

    if (customId === 'config-btn-delete-social') {
      if (!requireAdmin(interaction)) return;
      
      const modal = new ModalBuilder()
        .setCustomId('config-modal-delete-social')
        .setTitle('Supprimer un flux social');

      const platformInput = new TextInputBuilder()
        .setCustomId('delete-social-platform')
        .setLabel('Plateforme à supprimer (youtube, twitter, tiktok)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ex: twitter')
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(platformInput));

      await interaction.showModal(modal);
      return;
    }

    // ─── Panel Buttons ───
    if (customId === 'open-ticket') {
      await createTicket(interaction);
      return;
    }

    if (customId === 'close-ticket') {
      await closeTicket(interaction);
      return;
    }

    if (customId === 'view-rank') {
      await sendRankCard(interaction);
      return;
    }

    if (customId === 'view-leaderboard') {
      await sendLeaderboard(interaction, 0);
      return;
    }

    if (customId === 'view-ranks') {
      await sendRanksPanel(interaction);
      return;
    }

    // ─── Leaderboard Pagination ───
    if (customId.startsWith('lb-prev-') || customId.startsWith('lb-next-')) {
      const page = parseInt(customId.split('-')[2], 10);
      await sendLeaderboard(interaction, page);
      return;
    }

    // ─── Server Info ───
    if (customId === 'view-server-info') {
      await sendServerInfo(interaction);
      return;
    }

    // ─── Rules Acceptance ───
    if (customId === 'accept-rules') {
      await handleAcceptRules(interaction);
      return;
    }

    // ─── MVP Close ───
    if (customId.startsWith('mvp-close-')) {
      if (!(await requireStaff(interaction))) return;
      const matchId = customId.split('-')[2];
      await interaction.deferUpdate();
      const closed = await closeMvpVote(matchId, interaction.client);
      if (!closed) {
        await interaction.followUp({
          content: 'Le vote est encore ouvert, ou le résultat est déjà annoncé.',
          ephemeral: true,
        });
      }
      return;
    }
  } catch (error) {
    logger.error(`Error handling button ${customId}:`, error);
    const embed = errorEmbed('Erreur', 'Une erreur est survenue lors du traitement de cette action.');
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ embeds: [embed], ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ embeds: [embed], ephemeral: true }).catch(() => {});
    }
  }
}

async function handleAcceptRules(interaction) {
  let roleAddedText = '';
  let isSuccess = true;
  try {
    const guild = await prisma.guild.findUnique({
      where: { id: interaction.guildId },
      select: { verifiedRoleId: true },
    });

    if (guild?.verifiedRoleId) {
      const roleId = guild.verifiedRoleId;
      // Fetch the role from the guild if it's not present in the cache
      const role = interaction.guild.roles.cache.get(roleId) || await interaction.guild.roles.fetch(roleId).catch(() => null);
      
      if (role) {
        if (interaction.member.roles.cache.has(roleId)) {
          roleAddedText = '\n*(Tu as déjà ce rôle !)*';
        } else {
          await interaction.member.roles.add(role);
          roleAddedText = `\nLe rôle <@&${roleId}> t'a été attribué !`;
        }
      } else {
        logger.warn(`Verified role ID ${roleId} not found in guild ${interaction.guildId}`);
        roleAddedText = `\n⚠️ Le rôle de validation configuré n'existe plus sur ce serveur Discord.`;
        isSuccess = false;
      }
    } else {
      logger.warn(`No verified role configured for guild ${interaction.guildId}`);
      roleAddedText = `\n⚠️ Aucun rôle règlement n'a été configuré sur le bot.`;
      isSuccess = false;
    }
  } catch (err) {
    logger.error('Error assigning rules validation role:', err);
    roleAddedText = `\n❌ Impossible de t'attribuer le rôle. Veuillez vérifier que le rôle du bot est bien positionné au-dessus du rôle de validation dans les paramètres du serveur et qu'il possède la permission "Gérer les rôles".`;
    isSuccess = false;
  }

  if (isSuccess) {
    await interaction.reply({
      embeds: [
        successEmbed(
          'Règlement validé',
          `Merci d'avoir accepté la charte de la communauté ! Bon séjour sur notre serveur ! ⚽${roleAddedText}`
        ),
      ],
      ephemeral: true,
    });
  } else {
    await interaction.reply({
      embeds: [
        errorEmbed(
          'Validation échouée',
          `Tu as accepté le règlement, mais une erreur est survenue lors de l'attribution du rôle :${roleAddedText}`
        ),
      ],
      ephemeral: true,
    });
  }
}
