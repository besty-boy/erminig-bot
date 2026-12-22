import { EmbedBuilder } from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { COLORS } from '../../utils/embeds.js';
import { ensureUser } from '../../utils/ensureUser.js';

import {
  XP_MSG_MIN,
  XP_MSG_MAX,
  XP_REACTION,
  XP_VOICE_PER_5MIN,
  XP_BOOST,
  COOLDOWN_MSG_MS,
  COOLDOWN_REACT_MS,
  RANKS,
  getRankForLevel,
  getNextRank,
  getXpForLevel,
  getXpInCurrentLevel,
} from './constants.js';

export { RANKS, getRankForLevel, getNextRank, getXpForLevel, getXpInCurrentLevel } from './constants.js';

/**
 * Calculate the level from total XP.
 */
export function calculateLevel(totalXp) {
  let level = 0;
  let remaining = totalXp;
  while (remaining >= getXpForLevel(level)) {
    remaining -= getXpForLevel(level);
    level++;
  }
  return level;
}


// ─── Guild existence cache ───
// Les guilds ne sont jamais supprimées en cours d'exécution : une fois l'upsert
// effectué, on évite de le rejouer à chaque gain d'XP (1 requête économisée par appel).
const ensuredGuilds = new Set();

async function ensureGuild(guildId) {
  if (ensuredGuilds.has(guildId)) return;
  await prisma.guild.upsert({
    where: { id: guildId },
    create: { id: guildId },
    update: {},
  });
  ensuredGuilds.add(guildId);
}

// ─── LevelRole cache ───
// Évite de re-fetch les LevelRole à chaque level-up : une seule requête
// par guild toutes les 5 minutes au lieu d'une par level-up.
const levelRoleCache = new Map();
const LEVEL_ROLE_CACHE_TTL = 5 * 60 * 1000;

async function getCachedLevelRoles(guildId) {
  const cached = levelRoleCache.get(guildId);
  if (cached && Date.now() - cached.fetchedAt < LEVEL_ROLE_CACHE_TTL) return cached.roles;
  const roles = await prisma.levelRole.findMany({ where: { guildId }, orderBy: { level: 'asc' } });
  levelRoleCache.set(guildId, { roles, fetchedAt: Date.now() });
  return roles;
}

// ─── Core XP Processing ───

/**
 * Internal: Process XP gain, handle level-up, rank change, and role assignment.
 * Returns { user, leveledUp, oldLevel, newLevel, newRank } or null on error.
 */
async function processXpGain(guildId, discordId, xpAmount, guild, extraData = {}, preloadedUser = null) {
  try {
    await ensureGuild(guildId);

    // Get or create user (skip when the caller already upserted it, e.g. for a cooldown read)
    let user = preloadedUser ?? await ensureUser(discordId, guildId);

    const newTotalXp = user.xp + xpAmount;
    const oldLevel = user.level;
    const newLevel = calculateLevel(newTotalXp);

    // Update user
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        xp: newTotalXp,
        level: newLevel,
        ...extraData,
      },
    });

    const leveledUp = newLevel > oldLevel;
    const oldRank = getRankForLevel(oldLevel);
    const newRank = getRankForLevel(newLevel);
    const rankChanged = newRank.level !== oldRank.level && leveledUp;

    // Assign role if leveled up
    if (leveledUp && guild) {
      await assignLevelRole(guild, discordId, newLevel).catch((err) =>
        logger.error('Error assigning level role:', err)
      );
    }

    return { user, leveledUp, oldLevel, newLevel, newRank: rankChanged ? newRank : null };
  } catch (error) {
    logger.error('Error in processXpGain:', error);
    return null;
  }
}

/**
 * Assign the Discord role corresponding to the user's level.
 * Removes lower-level roles.
 */
async function assignLevelRole(guild, discordId, newLevel) {
  const levelRoles = await getCachedLevelRoles(guild.id);

  if (levelRoles.length === 0) {
    logger.warn(`Aucun rôle de niveau configuré pour la guild ${guild.id}. Lance !setuproles pour les créer automatiquement.`);
    return;
  }

  const member = await guild.members.fetch(discordId).catch(() => null);
  if (!member) return;

  let roleToAssign = null;
  const rolesToRemove = [];

  for (const lr of levelRoles) {
    if (lr.level <= newLevel) {
      if (roleToAssign) rolesToRemove.push(roleToAssign.roleId);
      roleToAssign = lr;
    }
  }

  for (const roleId of rolesToRemove) {
    const role = guild.roles.cache.get(roleId) || await guild.roles.fetch(roleId).catch(() => null);
    if (role && member.roles.cache.has(roleId)) {
      await member.roles.remove(role).catch((err) =>
        logger.error(`Error removing role ${roleId}:`, err)
      );
    }
  }

  if (roleToAssign) {
    const role = guild.roles.cache.get(roleToAssign.roleId) || await guild.roles.fetch(roleToAssign.roleId).catch(() => null);
    if (role && !member.roles.cache.has(roleToAssign.roleId)) {
      await member.roles.add(role).catch((err) =>
        logger.error(`Error adding role ${roleToAssign.roleId}:`, err)
      );
    }
  }
}

// ─── Source-Specific XP Functions ───

/**
 * Process XP gain for a text message.
 */
export async function addXp(message) {
  const { author, guild } = message;

  try {
    await ensureGuild(guild.id);

    const user = await ensureUser(author.id, guild.id);

    // Check cooldown
    if (user.lastMessageTimestamp) {
      const elapsed = Date.now() - new Date(user.lastMessageTimestamp).getTime();
      if (elapsed < COOLDOWN_MSG_MS) return;
    }

    const gained = Math.floor(Math.random() * (XP_MSG_MAX - XP_MSG_MIN + 1)) + XP_MSG_MIN;

    const result = await processXpGain(guild.id, author.id, gained, guild, {
      lastMessageTimestamp: new Date(),
      messageCount: { increment: 1 },
    }, user);

    if (result?.leveledUp) {
      await announceLevelUp(message, result.newLevel, result.newRank);
    }
  } catch (error) {
    logger.error('Error in addXp:', error);
  }
}

/**
 * Process XP gain for a reaction.
 */
export async function addReactionXp(guildId, discordId, guild) {
  try {
    await ensureGuild(guildId);

    const user = await ensureUser(discordId, guildId);

    // Check cooldown
    if (user.lastReactionTimestamp) {
      const elapsed = Date.now() - new Date(user.lastReactionTimestamp).getTime();
      if (elapsed < COOLDOWN_REACT_MS) return;
    }

    await processXpGain(guildId, discordId, XP_REACTION, guild, {
      lastReactionTimestamp: new Date(),
      reactionCount: { increment: 1 },
    }, user);
  } catch (error) {
    logger.error('Error in addReactionXp:', error);
  }
}

/**
 * Process XP gain for time spent in voice channels.
 */
export async function addVoiceXp(guildId, discordId, minutes, guild) {
  try {
    const intervals = Math.floor(minutes / 5);
    if (intervals <= 0) return;

    const xpGained = intervals * XP_VOICE_PER_5MIN;

    await processXpGain(guildId, discordId, xpGained, guild, {
      totalVoiceMinutes: { increment: minutes },
    });
  } catch (error) {
    logger.error('Error in addVoiceXp:', error);
  }
}

/**
 * Process one-shot XP gain for server boost.
 */
export async function addBoostXp(member) {
  try {
    const guildId = member.guild.id;
    const discordId = member.id;

    await ensureGuild(guildId);

    const user = await ensureUser(discordId, guildId);

    if (user.hasReceivedBoostXp) return;

    await processXpGain(guildId, discordId, XP_BOOST, member.guild, {
      hasReceivedBoostXp: true,
    }, user);

    logger.info(`Boost XP awarded to ${discordId} in guild ${guildId}`);
  } catch (error) {
    logger.error('Error in addBoostXp:', error);
  }
}

/**
 * Process manual XP gain from admin command.
 */
export async function addManualXp(guildId, discordId, amount, guild) {
  const result = await processXpGain(guildId, discordId, amount, guild);
  return result;
}

// ─── Announcements (unified) ───

function buildLevelUpEmbed({ userId, avatarUrl, newLevel, newRank }) {
  const rankInfo = newRank ? `\n\n🏟️ **Nouveau rang débloqué : ${newRank.emoji} ${newRank.name}**` : '';
  return new EmbedBuilder()
    .setColor(newRank ? COLORS.gold : COLORS.primary)
    .setTitle(newRank ? '🏆 Promotion !' : '🎉 Niveau supérieur !')
    .setDescription(`<@${userId}> est passé au **niveau ${newLevel}** !${rankInfo}`)
    .setThumbnail(avatarUrl)
    .setTimestamp()
    .setFooter({ text: '🔴 Stade Rennais F.C. • Espace Supporters' });
}

async function sendLevelUpAnnouncement(guild, userId, avatarUrl, newLevel, newRank) {
  const embed = buildLevelUpEmbed({ userId, avatarUrl, newLevel, newRank });
  try {
    const guildConfig = await prisma.guild.findUnique({ where: { id: guild.id }, select: { levelUpChannelId: true } });
    if (!guildConfig?.levelUpChannelId) {
      logger.info(`Level-up channel not configured in guild ${guild.id}, skipping announcement.`);
      return;
    }
    const channel = await guild.channels.fetch(guildConfig.levelUpChannelId).catch(() => null);
    if (!channel) {
      logger.warn(`Level-up channel ${guildConfig.levelUpChannelId} not found in guild ${guild.id}`);
      return;
    }
    await channel.send({ content: `Félicitations <@${userId}> ! 🚀`, embeds: [embed] });
  } catch (error) {
    logger.error('Error sending level-up announcement:', error);
  }
}

/**
 * Send a level-up announcement, optionally with rank unlock info.
 */
async function announceLevelUp(message, newLevel, newRank = null) {
  const avatarUrl = message.author.displayAvatarURL({ dynamic: true, size: 128 });
  await sendLevelUpAnnouncement(message.guild, message.author.id, avatarUrl, newLevel, newRank);
}

/**
 * Send a level-up announcement for voice XP (where there is no message object).
 */
async function announceVoiceLevelUp(guild, memberId, newLevel, newRank = null) {
  const member = await guild.members.fetch(memberId).catch(() => null);
  if (!member) return;
  const avatarUrl = member.user.displayAvatarURL({ dynamic: true, size: 128 });
  await sendLevelUpAnnouncement(guild, memberId, avatarUrl, newLevel, newRank);
}

/**
 * Periodically checks voice channels and awards XP to connected active users.
 */
export async function checkVoiceXp(client) {
  logger.debug('Running periodic voice XP check...');
  for (const [guildId, guild] of client.guilds.cache) {
    try {
      if (guild.voiceStates.cache.size === 0) continue; // Personne en vocal : rien à faire

      for (const [memberId, voiceState] of guild.voiceStates.cache) {
        if (voiceState.member?.user?.bot) continue;
        if (!voiceState.channelId) continue;
        
        // Skip AFK channel if it exists
        if (voiceState.channelId === guild.afkChannelId) continue;
        
        // Process XP gain
        const result = await processXpGain(guildId, memberId, XP_VOICE_PER_5MIN, guild, {
          totalVoiceMinutes: { increment: 5 },
        });
        
        if (result?.leveledUp) {
          await announceVoiceLevelUp(guild, memberId, result.newLevel, result.newRank);
        }
      }
    } catch (error) {
      logger.error(`Error in voice XP cron check for guild ${guildId}:`, error);
    }
  }
}
