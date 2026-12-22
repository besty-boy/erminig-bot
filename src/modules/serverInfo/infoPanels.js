import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { cardEmbed } from '../../utils/embeds.js';

/**
 * Generate and send server information card (ephemeral reply).
 */
export async function sendServerInfo(interaction) {
  try {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }

    const { guild } = interaction;

    // Fetch stats from DB
    const [totalTrackedUsers, totalTicketsOpen, totalTicketsClosed] = await Promise.all([
      prisma.user.count({
        where: { guildId: guild.id },
      }),
      prisma.ticket.count({
        where: { guildId: guild.id, status: 'open' },
      }),
      prisma.ticket.count({
        where: { guildId: guild.id, status: 'closed' },
      }),
    ]);

    // Format guild creation date
    const creationDate = guild.createdAt.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const embed = cardEmbed(`Infos de ${guild.name}`, `Voici les statistiques et informations générales du serveur.`)
      .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || null)
      .addFields(
        { name: '📅 Création du serveur', value: creationDate, inline: true },
        { name: '👥 Nombre de membres', value: `\`${guild.memberCount}\``, inline: true },
        { name: '👑 Propriétaire', value: `<@${guild.ownerId}>`, inline: true },
        { name: '✨ Utilisateurs enregistrés', value: `\`${totalTrackedUsers}\``, inline: true },
        { name: '🎫 Tickets Ouverts', value: `\`${totalTicketsOpen}\``, inline: true },
        { name: '🔒 Tickets Fermés', value: `\`${totalTicketsClosed}\``, inline: true }
      );

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    logger.error('Error generating server info card:', error);
    const errEmbed = cardEmbed('Erreur', 'Impossible de récupérer les statistiques du serveur pour le moment.');
    await interaction.editReply({ embeds: [errEmbed] }).catch(() => {});
  }
}
