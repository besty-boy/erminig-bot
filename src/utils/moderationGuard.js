import { PermissionFlagsBits } from 'discord.js';

const ACTION_PERMISSION = {
  warn: PermissionFlagsBits.ModerateMembers,
  timeout: PermissionFlagsBits.ModerateMembers,
  kick: PermissionFlagsBits.KickMembers,
  ban: PermissionFlagsBits.BanMembers,
  unban: PermissionFlagsBits.BanMembers,
  purge: PermissionFlagsBits.ManageMessages,
  slowmode: PermissionFlagsBits.ManageChannels,
  lock: PermissionFlagsBits.ManageChannels,
  unlock: PermissionFlagsBits.ManageChannels,
};

const HIERARCHY_ACTIONS = new Set(['warn', 'timeout', 'kick', 'ban']);

function hasPerm(bits, flag) {
  if (flag == null) return true;
  try {
    return (BigInt(bits ?? 0) & BigInt(flag)) === BigInt(flag);
  } catch {
    return false;
  }
}

/**
 * @returns {string|null} message d'erreur en français, ou null si l'action est possible
 */
export function moderationBlock({
  action,
  moderatorId = null,
  targetId = null,
  moderatorIsOwner = false,
  targetIsOwner = false,
  targetIsSelfBot = false,
  moderatorHighest = 0,
  targetHighest = 0,
  botHighest = 0,
  moderatorPermissions = 0n,
  botPermissions = 0n,
}) {
  if (targetIsSelfBot) {
    return 'Je ne peux pas appliquer cette action sur moi-même.';
  }
  if (targetId && moderatorId && targetId === moderatorId && action !== 'unban') {
    return 'Tu ne peux pas utiliser cette action sur toi-même.';
  }
  if (targetIsOwner && action !== 'unban') {
    return 'Impossible : ce membre est le propriétaire du serveur.';
  }

  const needed = ACTION_PERMISSION[action];
  if (needed && !moderatorIsOwner && !hasPerm(moderatorPermissions, needed)) {
    return 'Il te manque la permission Discord pour cette action.';
  }
  if (needed && !hasPerm(botPermissions, needed)) {
    return 'Il me manque la permission Discord pour cette action. Vérifie le rôle du bot et sa place dans la hiérarchie.';
  }

  if (HIERARCHY_ACTIONS.has(action)) {
    if (!moderatorIsOwner && moderatorHighest <= targetHighest) {
      return 'Son rôle est au-dessus du tien ou au même niveau. Discord refuse cette action.';
    }
    if (botHighest <= targetHighest) {
      return 'Mon rôle est en dessous du sien ou au même niveau. Monte le rôle du bot au-dessus du sien.';
    }
  }

  return null;
}

export function moderationBlockFromMembers({ action, moderator, target, botMember }) {
  const guild = moderator?.guild || target?.guild || botMember?.guild;
  return moderationBlock({
    action,
    moderatorId: moderator?.id || null,
    targetId: target?.id || null,
    moderatorIsOwner: Boolean(guild && moderator && moderator.id === guild.ownerId),
    targetIsOwner: Boolean(guild && target && target.id === guild.ownerId),
    targetIsSelfBot: Boolean(target && botMember && target.id === botMember.id),
    moderatorHighest: moderator?.roles?.highest?.position ?? 0,
    targetHighest: target?.roles?.highest?.position ?? 0,
    botHighest: botMember?.roles?.highest?.position ?? 0,
    moderatorPermissions: moderator?.permissions?.bitfield ?? 0n,
    botPermissions: botMember?.permissions?.bitfield ?? 0n,
  });
}
