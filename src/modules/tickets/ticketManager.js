import {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ComponentType,
} from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { ensureUser } from '../../utils/ensureUser.js';
import { COLORS, errorEmbed } from '../../utils/embeds.js';

/**
 * Create a new support ticket.
 */
export async function createTicket(interaction) {
  try {
    await interaction.deferReply({ ephemeral: true });

    const { user, guild } = interaction;

    // Fetch guild config
    const guildConfig = await prisma.guild.findUnique({
      where: { id: guild.id },
    });

    // Ensure user exists in DB
    const dbUser = await ensureUser(user.id, guild.id);

    // Check for existing open ticket
    const existingTicket = await prisma.ticket.findFirst({
      where: {
        userId: dbUser.id,
        guildId: guild.id,
        status: 'open',
      },
    });

    if (existingTicket) {
      await interaction.editReply({
        content: `Tu as déjà un ticket ouvert : <#${existingTicket.channelId}>`,
      });
      return;
    }

    // Build permission overwrites
    const permissionOverwrites = [
      {
        id: guild.id, // @everyone
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
        ],
      },
    ];

    // Add staff role if configured
    if (guildConfig?.staffRoleId) {
      permissionOverwrites.push({
        id: guildConfig.staffRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      });
    }

    // Sanitize username for channel name
    const sanitizedName = user.username.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 20);

    // Create the ticket channel
    const ticketChannel = await guild.channels.create({
      name: `ticket-${sanitizedName}`,
      type: ChannelType.GuildText,
      parent: guildConfig?.ticketCategoryId || null,
      permissionOverwrites,
      topic: `Ticket ouvert par ${user.tag}`,
    });

    // Explicitly set permission overwrites to prevent category inheritance overrides
    await ticketChannel.permissionOverwrites.set(permissionOverwrites).catch((err) => {
      logger.error(`Failed to explicitly set permission overwrites for ticket ${ticketChannel.id}:`, err);
    });

    // Save ticket in DB
    await prisma.ticket.create({
      data: {
        guildId: guild.id,
        userId: dbUser.id,
        channelId: ticketChannel.id,
        status: 'open',
      },
    });

    // Send welcome message in the ticket channel
    const ticketEmbed = new EmbedBuilder()
      .setColor(COLORS.primary)
      .setTitle('🎫 Ticket ouvert')
      .setDescription(
        'Bienvenue dans ton ticket !\nDécris ton problème ou ta demande et le staff te répondra rapidement.'
      )
      .addFields({ name: '👤 Ouvert par', value: `<@${user.id}>`, inline: true })
      .setTimestamp()
      .setFooter({ text: 'Stade Rennais F.C. • Support' });

    const closeButton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('close-ticket')
        .setLabel('Fermer le ticket')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger)
    );

    await ticketChannel.send({ embeds: [ticketEmbed], components: [closeButton] });

    // Reply to the user
    await interaction.editReply({
      content: `Ton ticket a été créé : <#${ticketChannel.id}>`,
    });

    logger.info(`Ticket created: ${ticketChannel.name} by ${user.tag} in ${guild.name}`);
  } catch (error) {
    logger.error('Error creating ticket:', error);

    const embed = errorEmbed('Erreur', 'Impossible de créer le ticket. Réessaie plus tard.');
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ embeds: [embed] }).catch(() => {});
    } else {
      await interaction.reply({ embeds: [embed], ephemeral: true }).catch(() => {});
    }
  }
}

/**
 * Close an existing ticket (with confirmation).
 */
export async function closeTicket(interaction) {
  try {
    // Find the ticket by channelId
    const ticket = await prisma.ticket.findFirst({
      where: {
        channelId: interaction.channelId,
        status: 'open',
      },
    });

    if (!ticket) {
      await interaction.reply({
        content: "Ce salon n'est pas un ticket ou le ticket est déjà fermé.",
        ephemeral: true,
      });
      return;
    }

    // Confirmation buttons
    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('confirm-close')
        .setLabel('Confirmer la fermeture')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('✅'),
      new ButtonBuilder()
        .setCustomId('cancel-close')
        .setLabel('Annuler')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    const confirmMsg = await interaction.reply({
      content: '⚠️ Es-tu sûr de vouloir fermer ce ticket ?',
      components: [confirmRow],
      fetchReply: true,
    });

    // Await button response
    try {
      const buttonInteraction = await confirmMsg.awaitMessageComponent({
        componentType: ComponentType.Button,
        time: 30_000,
      });

      if (buttonInteraction.customId === 'confirm-close') {
        await buttonInteraction.update({
          content: '🔒 Ce ticket sera fermé dans 5 secondes...',
          components: [],
        });

        // Update DB
        await prisma.ticket.update({
          where: { id: ticket.id },
          data: {
            status: 'closed',
            closedAt: new Date(),
          },
        });

        // Log to log channel if configured
        try {
          const guildConfig = await prisma.guild.findUnique({
            where: { id: ticket.guildId },
            select: { logChannelId: true },
          });

          if (guildConfig?.logChannelId) {
            const logChannel = await interaction.guild.channels
              .fetch(guildConfig.logChannelId)
              .catch(() => null);

            if (logChannel) {
              const duration = Math.round(
                (Date.now() - new Date(ticket.createdAt).getTime()) / 60_000
              );

              const logEmbed = new EmbedBuilder()
                .setColor(COLORS.neutral)
                .setTitle('🔒 Ticket fermé')
                .addFields(
                  { name: 'Salon', value: `#${interaction.channel.name}`, inline: true },
                  { name: 'Fermé par', value: `<@${interaction.user.id}>`, inline: true },
                  { name: 'Durée', value: `${duration} minute(s)`, inline: true },
                )
                .setTimestamp()
                .setFooter({ text: 'Stade Rennais F.C. • Support' });

              await logChannel.send({ embeds: [logEmbed] });
            }
          }
        } catch (logError) {
          logger.error('Error logging ticket closure:', logError);
        }

        // Delete channel after 5 seconds
        setTimeout(async () => {
          try {
            await interaction.channel.delete().catch(() => {});
          } catch {
            logger.error('Error deleting ticket channel');
          }
        }, 5_000);

        logger.info(`Ticket closed: ${interaction.channel.name} by ${interaction.user.tag}`);
      } else {
        await buttonInteraction.update({
          content: '❌ Fermeture annulée.',
          components: [],
        });
      }
    } catch {
      // Timeout — no response within 30s
      await confirmMsg.edit({
        content: '⏰ Temps écoulé — fermeture annulée.',
        components: [],
      }).catch(() => {});
    }
  } catch (error) {
    logger.error('Error closing ticket:', error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: 'Une erreur est survenue lors de la fermeture du ticket.',
        ephemeral: true,
      }).catch(() => {});
    }
  }
}
