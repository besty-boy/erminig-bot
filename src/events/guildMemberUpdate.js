import { Events } from 'discord.js';
import { addBoostXp } from '../modules/levels/xpManager.js';
import { logger } from '../utils/logger.js';

export const name = Events.GuildMemberUpdate;

export async function execute(oldMember, newMember) {
  // Ignore bots
  if (newMember.user.bot) return;

  // Check if member started boosting (wasn't boosting before, is now)
  const wasBoosting = !!oldMember.premiumSince;
  const isBoosting = !!newMember.premiumSince;

  if (!wasBoosting && isBoosting) {
    try {
      await addBoostXp(newMember);
    } catch (error) {
      logger.error('Error processing boost XP:', error);
    }
  }
}
