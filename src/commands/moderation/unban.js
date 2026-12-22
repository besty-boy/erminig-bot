import { PermissionFlagsBits } from 'discord.js';
import { guardPermissionsOnly, replyGuard, finishModeration } from '../../modules/moderation/service.js';
import { errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix } from '../../handlers/prefixHandler.js';

export const name = 'unban';
export const description = 'Retirer un bannissement';
export const usage = '<id> [raison]';
export const staffOnly = true;
export const permissions = PermissionFlagsBits.BanMembers;

export async function execute(message, args) {
  const prefix = getPrefix();
  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardPermissionsOnly(ctx, 'unban'))) return;

  const id = (args[0] || '').replace(/\D/g, '');
  if (!id || id.length < 17 || id.length > 20) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const reason = args.slice(1).join(' ').trim().slice(0, 400) || 'Débannissement';
  try {
    await message.guild.members.unban(id, reason);
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Débannissement refusé', error.message)] });
    return;
  }

  await finishModeration(ctx, {
    guild: message.guild,
    type: 'unban',
    targetId: id,
    reason,
    title: 'Débannissement',
    description: `<@${id}> peut revenir.\n${reason}`,
  });
}
