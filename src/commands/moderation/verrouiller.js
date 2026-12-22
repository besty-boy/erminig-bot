import { PermissionFlagsBits, ChannelType } from 'discord.js';
import { guardPermissionsOnly, replyGuard, recordCase } from '../../modules/moderation/service.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, parseChannelArg } from '../../handlers/prefixHandler.js';

export const name = 'verrouiller';
export const description = 'Empêcher @everyone d’écrire dans un salon';
export const usage = '[#salon] [raison]';
export const aliases = ['lock'];
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ManageChannels;

export async function execute(message, args) {
  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardPermissionsOnly(ctx, 'lock'))) return;

  let channel = message.channel;
  let reasonStart = 0;
  if (args[0] && /^<#\d{17,20}>$/.test(args[0])) {
    const parsed = await parseChannelArg(message, args[0]);
    if (parsed && parsed.type === ChannelType.GuildText) {
      channel = parsed;
      reasonStart = 1;
    }
  }
  const reason = args.slice(reasonStart).join(' ').trim().slice(0, 200) || 'Salon verrouillé';

  try {
    await channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false }, { reason });
    await recordCase(message.guildId, {
      type: 'lock',
      targetId: channel.id,
      moderatorId: message.author.id,
      reason,
    });
    await message.reply({ embeds: [successEmbed('Salon verrouillé', `${channel} est fermé à l’écriture.`)] });
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Verrouillage impossible', error.message)] });
  }
}
