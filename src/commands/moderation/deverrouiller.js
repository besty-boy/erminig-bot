import { PermissionFlagsBits, ChannelType } from 'discord.js';
import { guardPermissionsOnly, replyGuard, recordCase } from '../../modules/moderation/service.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, parseChannelArg } from '../../handlers/prefixHandler.js';

export const name = 'deverrouiller';
export const description = 'Rouvrir l’écriture dans un salon';
export const usage = '[#salon]';
export const aliases = ['unlock'];
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ManageChannels;

export async function execute(message, args) {
  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardPermissionsOnly(ctx, 'unlock'))) return;

  let channel = message.channel;
  if (args[0]) {
    const parsed = await parseChannelArg(message, args[0]);
    if (parsed && parsed.type === ChannelType.GuildText) channel = parsed;
  }

  try {
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: null });
    await recordCase(message.guildId, {
      type: 'unlock',
      targetId: channel.id,
      moderatorId: message.author.id,
      reason: 'Salon rouvert',
    });
    await message.reply({ embeds: [successEmbed('Salon rouvert', `${channel} accepte de nouveau les messages.`)] });
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Ouverture impossible', error.message)] });
  }
}
