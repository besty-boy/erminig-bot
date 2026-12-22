import { Events } from 'discord.js';
import { addReactionXp } from '../modules/levels/xpManager.js';
import { logger } from '../utils/logger.js';

export const name = Events.MessageReactionAdd;

export async function execute(reaction, user) {
  // Handle partial reactions (old messages)
  if (reaction.partial) {
    try {
      await reaction.fetch();
    } catch (error) {
      logger.error('Error fetching partial reaction:', error);
      return;
    }
  }

  // Ignore bots and DMs
  if (user.bot || !reaction.message.guild) return;

  try {
    await addReactionXp(
      reaction.message.guild.id,
      user.id,
      reaction.message.guild
    );
  } catch (error) {
    logger.error('Error processing reaction XP:', error);
  }
}
