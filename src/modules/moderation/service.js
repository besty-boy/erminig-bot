import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { errorEmbed, successEmbed, infoEmbed } from '../../utils/embeds.js';
import { requireStaff } from '../../utils/permissions.js';
import { moderationBlockFromMembers, moderationBlock } from '../../utils/moderationGuard.js';

async function sendLog(guild, embed) {
  const config = await prisma.guild.findUnique({
    where: { id: guild.id },
    select: { logChannelId: true },
  }).catch(() => null);
  if (!config?.logChannelId) return;
  const channel = await guild.channels.fetch(config.logChannelId).catch(() => null);
  if (!channel?.isTextBased()) return;
  await channel.send({ embeds: [embed] }).catch((error) => {
    logger.warn(`Salon de logs inaccessible (${guild.id}) : ${error.message}`);
  });
}

export async function recordCase(guildId, { type, targetId, moderatorId, reason, durationSec = null }) {
  await prisma.moderationCase.create({
    data: { guildId, type, targetId, moderatorId, reason: reason || null, durationSec },
  });
}

export async function ensureStaff(interaction) {
  return requireStaff(interaction);
}

export function guardMembers(interaction, action, target) {
  const botMember = interaction.guild.members.me;
  return moderationBlockFromMembers({
    action,
    moderator: interaction.member,
    target,
    botMember,
  });
}

export function guardPermissionsOnly(interaction, action) {
  const me = interaction.guild.members.me;
  return moderationBlock({
    action,
    moderatorId: interaction.user.id,
    moderatorIsOwner: interaction.guild.ownerId === interaction.user.id,
    moderatorPermissions: interaction.member?.permissions?.bitfield ?? 0n,
    botPermissions: me?.permissions?.bitfield ?? 0n,
  });
}

export async function replyGuard(interaction, block) {
  if (!block) return false;
  const payload = { embeds: [errorEmbed('Action impossible', block)], ephemeral: true };
  if (interaction.deferred || interaction.replied) await interaction.editReply(payload);
  else await interaction.reply(payload);
  return true;
}

export async function finishModeration(interaction, { guild, type, targetId, reason, durationSec, title, description }) {
  await recordCase(guild.id, {
    type,
    targetId,
    moderatorId: interaction.user.id,
    reason,
    durationSec,
  });
  const embed = successEmbed(title, description);
  if (interaction.deferred || interaction.replied) await interaction.editReply({ embeds: [embed] });
  else await interaction.reply({ embeds: [embed], ephemeral: true });
  await sendLog(guild, infoEmbed(title, `${description}\n\nPar <@${interaction.user.id}>`));
}
