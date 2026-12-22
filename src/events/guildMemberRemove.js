import { Events, EmbedBuilder } from 'discord.js';
import prisma from '../database/client.js';
import { COLORS, BRAND } from '../utils/embeds.js';
import { withCanva } from '../utils/canvaAssets.js';
import { logger } from '../utils/logger.js';

export const name = Events.GuildMemberRemove;

export async function execute(member) {
  try {
    const guildConfig = await prisma.guild.findUnique({
      where: { id: member.guild.id },
      select: { leaveChannelId: true },
    });

    if (!guildConfig?.leaveChannelId) return;

    const channel = await member.guild.channels.fetch(guildConfig.leaveChannelId).catch(() => null);
    if (!channel) {
      logger.warn(`Leave channel ${guildConfig.leaveChannelId} not found in guild ${member.guild.id}`);
      return;
    }

    const memberCount = member.guild.memberCount;

    const embed = new EmbedBuilder()
      .setColor(COLORS.neutral)
      .setTitle('👋 Départ')
      .setDescription(`**${member.user.tag}** a quitté le serveur.`)
      .setThumbnail(member.displayAvatarURL({ dynamic: true, size: 256 }))
      .addFields(
        { name: '👥 Nous sommes maintenant', value: `**${memberCount}** membres`, inline: true },
      )
      .setTimestamp()
      .setFooter({ text: BRAND.footer });

    await channel.send(withCanva(embed, 'habillage'));
  } catch (error) {
    logger.error(`Error sending leave message in guild ${member.guild.id}:`, error);
  }
}
