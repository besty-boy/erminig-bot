import prisma from '../database/client.js';

/**
 * Ensure a user exists in the database, creating them if needed.
 * Returns the database user record.
 */
export async function ensureUser(discordId, guildId) {
  return prisma.user.upsert({
    where: { discordId_guildId: { discordId, guildId } },
    create: { discordId, guildId },
    update: {},
  });
}
