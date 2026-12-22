/**
 * Role select menu handler — saves role config selections.
 */
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { requireAdmin } from '../../utils/permissions.js';
import { buildMainConfigMessage } from '../../modules/config/panel.js';

const ROLE_FIELDS = {
  'config-select-staff-role': 'staffRoleId',
  'config-select-verified-role': 'verifiedRoleId',
  'config-select-prono-role': 'pronoRoleId',
};

export async function handleRoleSelectMenu(interaction) {
  if (!requireAdmin(interaction)) return;
  const customId = interaction.customId;
  const roleId = interaction.values[0];

  const field = ROLE_FIELDS[customId];
  if (!field) return;

  try {
    await prisma.guild.upsert({
      where: { id: interaction.guildId },
      create: { id: interaction.guildId, [field]: roleId },
      update: { [field]: roleId },
    });

    const configMsg = await buildMainConfigMessage(interaction.guildId);
    await interaction.update(configMsg);
  } catch (error) {
    logger.error('Error saving role config:', error);
  }
}
