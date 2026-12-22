import { PermissionFlagsBits } from 'discord.js';
import prisma from '../database/client.js';
import { logger } from './logger.js';

/**
 * Check if the user is the owner (or team member) of the bot application.
 */
export function isBotOwnerSync(userId, client) {
  if (client.ownerIds) {
    return client.ownerIds.has(userId);
  }
  // Fallback if not ready/cached yet
  const owner = client.application?.owner;
  if (owner) {
    if (owner.members) return owner.members.has(userId);
    return owner.id === userId;
  }
  return false;
}

/**
 * Check if the interaction member has Administrator permission or is the Bot Owner.
 */
export function isAdmin(interaction) {
  const isAppOwner = isBotOwnerSync(interaction.user?.id, interaction.client);
  if (isAppOwner) return true;
  return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
}

/**
 * Check if the interaction member has the staff role configured for this guild.
 * Falls back to Administrator check if no staff role is configured.
 */
export async function isStaff(interaction) {
  const isOwner = interaction.guild?.ownerId === interaction.user?.id;
  const isAppOwner = isBotOwnerSync(interaction.user?.id, interaction.client);
  if (isOwner || isAppOwner || isAdmin(interaction)) return true;

  try {
    const guild = await prisma.guild.findUnique({
      where: { id: interaction.guildId },
      select: { staffRoleId: true },
    });

    if (!guild?.staffRoleId) return false;

    return interaction.member.roles.cache.has(guild.staffRoleId);
  } catch {
    return false;
  }
}

/**
 * Check if the message author has the staff role configured for this guild or is Admin.
 */
export async function checkStaffMessage(message) {
  const isOwner = message.guild?.ownerId === message.author.id;
  const isAppOwner = isBotOwnerSync(message.author.id, message.client);
  const isAdminUser = message.member?.permissions.has(PermissionFlagsBits.Administrator) ?? false;
  logger.info(`[Permissions] Utilisateur : ${message.author.tag}, Est Proprio Bot : ${isAppOwner}, Est Propriétaire : ${isOwner}, Est Admin : ${isAdminUser}`);

  if (isOwner || isAppOwner || isAdminUser) return true;

  try {
    const guild = await prisma.guild.findUnique({
      where: { id: message.guildId },
      select: { staffRoleId: true },
    });

    logger.info(`[Permissions] Serveur : ${message.guildId}, Rôle Staff configuré : ${guild?.staffRoleId}`);

    if (!guild?.staffRoleId) {
      logger.info('[Permissions] Accès refusé : Aucun rôle staff configuré et l\'utilisateur n\'est pas administrateur ni propriétaire.');
      return false;
    }

    const hasRole = message.member.roles.cache.has(guild.staffRoleId);
    logger.info(`[Permissions] L'utilisateur a le rôle staff : ${hasRole}`);
    return hasRole;
  } catch (error) {
    logger.error('Erreur lors de la vérification des permissions :', error);
    return false;
  }
}

/**
 * Guard: reply with an error if the user is not an admin.
 * Returns true if the user IS an admin (safe to proceed), false otherwise.
 */
export function requireAdmin(interaction) {
  if (isAdmin(interaction)) return true;

  interaction.reply({
    content: '🚫 Cette commande est réservée aux administrateurs.',
    ephemeral: true,
  });
  return false;
}

/**
 * Guard: reply with an error if the user is not staff.
 * Returns true if the user IS staff (safe to proceed), false otherwise.
 */
export async function requireStaff(interaction) {
  if (await isStaff(interaction)) return true;

  await interaction.reply({
    content: '🚫 Cette commande est réservée au staff.',
    ephemeral: true,
  });
  return false;
}
