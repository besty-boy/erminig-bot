import { Events, EmbedBuilder } from 'discord.js';
import prisma from '../database/client.js';
import { COLORS, BRAND } from '../utils/embeds.js';
import { logger } from '../utils/logger.js';
import { withCanva } from '../utils/canvaAssets.js';

export const name = Events.GuildMemberAdd;

export async function execute(member) {
  try {
    const guildConfig = await prisma.guild.findUnique({
      where: { id: member.guild.id },
      select: { welcomeChannelId: true },
    });

    if (!guildConfig?.welcomeChannelId) return;

    const channel = await member.guild.channels.fetch(guildConfig.welcomeChannelId).catch(() => null);
    if (!channel) {
      logger.warn(`Welcome channel ${guildConfig.welcomeChannelId} not found in guild ${member.guild.id}`);
      return;
    }

    const memberCount = member.guild.memberCount;

    const embed = new EmbedBuilder()
      .setColor(COLORS.primary)
      .setTitle('Bienvenue')
      .setDescription(`<@${member.id}>, bienvenue sur **${member.guild.name}** ! 🔴⚫`)
      .setThumbnail(member.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'Membre', value: member.user.tag, inline: true },
        { name: 'Membres du serveur', value: `**${memberCount}**`, inline: true },
      )
      .setTimestamp()
      .setFooter({ text: BRAND.footer });

    await channel.send(withCanva(embed, 'bienvenue'));
  } catch (error) {
    logger.error(`Error sending welcome message in guild ${member.guild.id}:`, error);
  }
}
