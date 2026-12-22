import { PermissionFlagsBits, ChannelType } from 'discord.js';
import { guardPermissionsOnly, replyGuard, recordCase } from '../../modules/moderation/service.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseChannelArg } from '../../handlers/prefixHandler.js';

export const name = 'slowmode';
export const description = 'Régler le mode lent d’un salon';
export const usage = '<secondes 0-21600> [#salon]';
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ManageChannels;

export async function execute(message, args) {
  const prefix = getPrefix();
  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardPermissionsOnly(ctx, 'slowmode'))) return;

  const seconds = Number.parseInt(args[0], 10);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  let channel = message.channel;
  if (args[1]) {
    const parsed = await parseChannelArg(message, args[1]);
    if (parsed && parsed.type === ChannelType.GuildText) channel = parsed;
  }

  try {
    await channel.setRateLimitPerUser(seconds, `Slowmode par ${message.author.tag}`);
    await recordCase(message.guildId, {
      type: 'slowmode',
      targetId: channel.id,
      moderatorId: message.author.id,
      reason: `${seconds} s`,
      durationSec: seconds,
    });
    await message.reply({ embeds: [successEmbed('Mode lent', `${channel} : ${seconds} seconde(s).`)] });
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Mode lent impossible', error.message)] });
  }
}
