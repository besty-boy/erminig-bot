import { Events } from 'discord.js';
import prisma from '../database/client.js';
import { logger } from '../utils/logger.js';
import { allowedGuildIds, isGuildAllowed } from '../utils/env.js';
import { sendAlert } from '../utils/alerts.js';
import { deployCommands } from '../utils/deployCommands.js';

export const name = Events.GuildCreate;

export async function execute(guild) {
  // Optionnel : si ALLOWED_GUILD_IDS est défini et non vide, refuse les autres serveurs.
  if (allowedGuildIds().length > 0 && !isGuildAllowed(guild.id)) {
    logger.warn(`[guilds] Serveur hors ALLOWED_GUILD_IDS : ${guild.name} (${guild.id}) — départ.`);
    await sendAlert(
      `guild:${guild.id}`,
      'Serveur refusé',
      `Le bot a été invité sur **${guild.name}** (\`${guild.id}\`), absent de \`ALLOWED_GUILD_IDS\`. Il a quitté le serveur.`
    );
    await guild.leave().catch((error) => logger.error(`[guilds] Départ impossible de ${guild.id}:`, error));
    return;
  }

  try {
    await prisma.guild.upsert({
      where: { id: guild.id },
      create: { id: guild.id },
      update: { leftAt: null },
    });
    logger.info(`Joined new guild: ${guild.name} (${guild.id})`);
  } catch (error) {
    logger.error(`Error initializing guild ${guild.id}:`, error);
  }

  // Déploie immédiatement les commandes sur le serveur qui vient d'inviter
  // le bot (sans attendre le prochain redémarrage).
  if (process.env.AUTO_DEPLOY_COMMANDS !== 'false') {
    await deployCommands({ client: guild.client, guildIds: [guild.id], force: true })
      .catch((error) => logger.error(`[guilds] Déploiement des commandes impossible sur ${guild.id}:`, error));
  }
}
