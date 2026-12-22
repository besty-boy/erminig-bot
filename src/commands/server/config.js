import { PermissionFlagsBits } from 'discord.js';
import { buildMainConfigMessage } from '../../modules/config/panel.js';
import { errorEmbed } from '../../utils/embeds.js';

export const name = 'config';
export const description = 'Configurer les salons et les rôles du serveur';
export const staffOnly = true;
export const permissions = PermissionFlagsBits.Administrator;

export async function execute(message) {
  try {
    const panel = await buildMainConfigMessage(message.guildId);
    await message.reply(panel);
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Configuration', 'Impossible d’ouvrir le panneau.')] });
  }
}
