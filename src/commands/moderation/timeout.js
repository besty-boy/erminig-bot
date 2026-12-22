import { PermissionFlagsBits } from 'discord.js';
import { guardMembers, replyGuard, finishModeration } from '../../modules/moderation/service.js';
import { errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseMemberArg } from '../../handlers/prefixHandler.js';

export const name = 'timeout';
export const description = 'Mettre un membre en sourdine temporaire';
export const usage = '<@membre|id> <duree: 60s|5m|10m|1h|1d|7d|secondes> [raison]';
export const aliases = ['mute'];
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ModerateMembers;

function parseDurationSeconds(raw) {
  if (!raw) return null;
  const match = String(raw).trim().toLowerCase().match(/^(\d+)(s|m|h|d|j)?$/);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  const unit = match[2] || 's';
  const mult = unit === 'm' ? 60 : unit === 'h' ? 3600 : (unit === 'd' || unit === 'j') ? 86400 : 1;
  const seconds = value * mult;
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 2419200) return null; // Discord max: 28 days
  return seconds;
}

export async function execute(message, args) {
  const prefix = getPrefix();
  const member = await parseMemberArg(message, args[0]);
  const seconds = parseDurationSeconds(args[1]);

  if (!member || !seconds) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardMembers(ctx, 'timeout', member))) return;

  const reason = args.slice(2).join(' ').trim().slice(0, 400) || 'Timeout';
  try {
    await member.timeout(seconds * 1000, reason);
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Timeout refusé', error.message)] });
    return;
  }

  await finishModeration(ctx, {
    guild: message.guild,
    type: 'timeout',
    targetId: member.id,
    reason,
    durationSec: seconds,
    title: 'Timeout',
    description: `<@${member.id}> pendant ${seconds} s.\n${reason}`,
  });
}
