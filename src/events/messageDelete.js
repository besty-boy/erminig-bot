import { Events, EmbedBuilder } from 'discord.js';
import prisma from '../database/client.js';
import { BRAND } from '../utils/brand.js';
import { logger } from '../utils/logger.js';

export const name = Events.MessageDelete;

export async function execute(message) {
  try {
    if (!message.guild || message.author?.bot) return;
    const guild = await prisma.guild.findUnique({
      where: { id: message.guild.id },
      select: { logChannelId: true },
    });
    if (!guild?.logChannelId || guild.logChannelId === message.channelId) return;
    const channel = await message.guild.channels.fetch(guild.logChannelId).catch(() => null);
    if (!channel?.isTextBased()) return;
    const content = message.content?.slice(0, 1000) || '*Contenu absent du cache*';
    const embed = new EmbedBuilder()
      .setColor(BRAND.black)
      .setTitle('Message supprimé')
      .setDescription(content)
      .addFields(
        { name: 'Auteur', value: message.author ? `<@${message.author.id}>` : 'Inconnu', inline: true },
        { name: 'Salon', value: `<#${message.channelId}>`, inline: true },
      )
      .setTimestamp()
      .setFooter({ text: BRAND.footer });
    await channel.send({ embeds: [embed] });
  } catch (error) {
    logger.warn(`Log suppression impossible : ${error.message}`);
  }
}
