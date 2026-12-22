import { PermissionFlagsBits } from 'discord.js';
import { guardMembers, replyGuard, finishModeration } from '../../modules/moderation/service.js';
import { errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseMemberArg } from '../../handlers/prefixHandler.js';

export const name = 'avertissement';
export const description = 'Avertir un membre';
export const usage = '<@membre|id> <raison>';
export const aliases = ['warn'];
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ModerateMembers;

export async function execute(message, args) {
  const prefix = getPrefix();
  const member = await parseMemberArg(message, args[0]);
  const reason = args.slice(1).join(' ').trim().slice(0, 400);

  if (!member || !reason) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardMembers(ctx, 'warn', member))) return;

  await member.send(`Avertissement sur **${message.guild.name}** : ${reason}`).catch(() => {});
  await finishModeration(ctx, {
    guild: message.guild,
    type: 'warn',
    targetId: member.id,
    reason,
    title: 'Avertissement',
    description: `<@${member.id}> — ${reason}`,
  });
}
