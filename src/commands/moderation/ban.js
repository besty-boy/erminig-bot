import { PermissionFlagsBits } from 'discord.js';
import { guardMembers, replyGuard, finishModeration } from '../../modules/moderation/service.js';
import { errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseUserArg, parseMemberArg } from '../../handlers/prefixHandler.js';

export const name = 'ban';
export const description = 'Bannir un membre';
export const usage = '<@membre|id> [raison]';
export const staffOnly = true;
export const permissions = PermissionFlagsBits.BanMembers;

export async function execute(message, args) {
  const prefix = getPrefix();
  const user = await parseUserArg(message, args[0]);
  if (!user) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const member = await parseMemberArg(message, args[0]);
  const ctx = createMessageContext(message);
  if (member && await replyGuard(ctx, guardMembers(ctx, 'ban', member))) return;
  if (!member && await replyGuard(ctx, guardMembers(ctx, 'ban', { id: user.id, roles: { highest: { position: 0 } }, guild: message.guild }))) return;

  const reason = args.slice(1).join(' ').trim().slice(0, 400) || 'Bannissement';
  try {
    await message.guild.members.ban(user.id, { deleteMessageSeconds: 0, reason });
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Bannissement refusé', error.message)] });
    return;
  }

  await finishModeration(ctx, {
    guild: message.guild,
    type: 'ban',
    targetId: user.id,
    reason,
    title: 'Bannissement',
    description: `<@${user.id}> a été banni.\n${reason}`,
  });
}
