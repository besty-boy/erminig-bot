import { PermissionFlagsBits } from 'discord.js';
import { guardMembers, replyGuard, finishModeration } from '../../modules/moderation/service.js';
import { errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseMemberArg } from '../../handlers/prefixHandler.js';

export const name = 'kick';
export const description = 'Expulser un membre';
export const usage = '<@membre|id> [raison]';
export const staffOnly = true;
export const permissions = PermissionFlagsBits.KickMembers;

export async function execute(message, args) {
  const prefix = getPrefix();
  const member = await parseMemberArg(message, args[0]);
  if (!member) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardMembers(ctx, 'kick', member))) return;

  const reason = args.slice(1).join(' ').trim().slice(0, 400) || 'Expulsion';
  try {
    await member.kick(reason);
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Expulsion refusée', error.message)] });
    return;
  }

  await finishModeration(ctx, {
    guild: message.guild,
    type: 'kick',
    targetId: member.id,
    reason,
    title: 'Expulsion',
    description: `<@${member.id}> a été expulsé.\n${reason}`,
  });
}
