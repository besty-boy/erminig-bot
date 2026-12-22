import { Events, EmbedBuilder } from 'discord.js';
import prisma from '../database/client.js';
import { BRAND } from '../utils/brand.js';
import { logger } from '../utils/logger.js';

export const name = Events.MessageUpdate;

export async function execute(oldMessage, newMessage) {
  try {
    if (!newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage.content === newMessage.content) return;
    const guild = await prisma.guild.findUnique({
      where: { id: newMessage.guild.id },
      select: { logChannelId: true },
    });
    if (!guild?.logChannelId || guild.logChannelId === newMessage.channelId) return;
    const channel = await newMessage.guild.channels.fetch(guild.logChannelId).catch(() => null);
    if (!channel?.isTextBased()) return;
    const before = oldMessage.content?.slice(0, 500) || '*Ancien contenu absent du cache*';
    const after = newMessage.content?.slice(0, 500) || '*Vide*';
    const embed = new EmbedBuilder()
      .setColor(BRAND.red)
      .setTitle('Message modifié')
      .addFields(
        { name: 'Auteur', value: newMessage.author ? `<@${newMessage.author.id}>` : 'Inconnu', inline: true },
        { name: 'Salon', value: `<#${newMessage.channelId}>`, inline: true },
        { name: 'Avant', value: before },
        { name: 'Après', value: after },
      )
      .setTimestamp()
      .setFooter({ text: BRAND.footer });
    await channel.send({ embeds: [embed] });
  } catch (error) {
    logger.warn(`Log édition impossible : ${error.message}`);
  }
}
