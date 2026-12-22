import { ChannelType } from 'discord.js';
import prisma from '../../database/client.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { getPrefix, parseChannelArg } from '../../handlers/prefixHandler.js';

export const name = 'setwatchparty';
export const description = 'Définir le salon vocal par défaut pour les Watch Parties (Staff)';
export const usage = '<#salon_vocal|id>';
export const staffOnly = true;

export async function execute(message, args) {
  const prefix = getPrefix();
  const channel = await parseChannelArg(message, args[0]);
  if (!channel || channel.type !== ChannelType.GuildVoice) {
    await message.reply({
      embeds: [errorEmbed('Salon vocal requis', `Usage : \`${prefix}${name} ${usage}\``)],
    });
    return;
  }

  try {
    await prisma.guild.upsert({
      where: { id: message.guildId },
      create: { id: message.guildId, watchPartyChannelId: channel.id },
      update: { watchPartyChannelId: channel.id },
    });

    await message.reply({
      embeds: [successEmbed('Watch Party configurée', `Le salon ${channel} servira de base pour les événements Watch Party des matchs à venir.`)],
    });
  } catch (error) {
    logger.error('Erreur setwatchparty:', error);
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de configurer la Watch Party.')] }).catch(() => {});
  }
}
