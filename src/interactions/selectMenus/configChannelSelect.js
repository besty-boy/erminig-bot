/**
 * Channel select menu handler — saves channel config selections.
 */
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { requireAdmin } from '../../utils/permissions.js';
import { buildMainConfigMessage } from '../../modules/config/panel.js';

// Maps customId → Prisma field name & display label
const CHANNEL_FIELDS = {
  'config-select-welcome': { field: 'welcomeChannelId', label: 'Salon de bienvenue' },
  'config-select-leave': { field: 'leaveChannelId', label: 'Salon de départ' },
  'config-select-levelup': { field: 'levelUpChannelId', label: 'Salon level-up' },
  'config-select-log': { field: 'logChannelId', label: 'Salon de logs' },
  'config-select-news': { field: 'newsChannelId', label: 'Salon actu club' },
  'config-select-compo': { field: 'compoChannelId', label: 'Salon des compositions' },
  'config-select-twitter': { field: 'twitterChannelId', label: 'Salon Twitter' },
  'config-select-youtube': { field: 'youtubeChannelId', label: 'Salon YouTube' },
  'config-select-tiktok': { field: 'tiktokChannelId', label: 'Salon TikTok' },
  'config-select-matchday': { field: 'matchDayChannelId', label: 'Salon Jour de Match' },
  'config-select-suggestion': { field: 'suggestionChannelId', label: 'Salon suggestions' },
  'config-select-tickets-cat': { field: 'ticketCategoryId', label: 'Catégorie tickets' },
};

export async function handleChannelSelectMenu(interaction) {
  if (!requireAdmin(interaction)) return;
  const customId = interaction.customId;
  const channelId = interaction.values[0];

  const config = CHANNEL_FIELDS[customId];
  if (!config) return;

  try {
    const updateData = { [config.field]: channelId };

    await prisma.guild.upsert({
      where: { id: interaction.guildId },
      create: { id: interaction.guildId, ...updateData },
      update: updateData,
    });

    // Update screen and go back to main configuration overview
    const configMsg = await buildMainConfigMessage(interaction.guildId);
    await interaction.update(configMsg);
  } catch (error) {
    logger.error(`Error saving channel config for ${customId}:`, error);
  }
}
