import { Events, ActivityType } from 'discord.js';
import cron from 'node-cron';
import prisma from '../database/client.js';
import { logger } from '../utils/logger.js';
import { safeTask } from '../utils/alerts.js';
import { allowedGuildIds, isGuildAllowed } from '../utils/env.js';
import { scrapeClubNews } from '../modules/clubNews/scraper.js';
import { checkSocialFeeds } from '../modules/socialFeeds/feedParser.js';
import { syncMatches, checkMatchDayNotifications, checkDailyMatchDay } from '../modules/predictions/predictionManager.js';
import { checkVoiceXp } from '../modules/levels/xpManager.js';
import { deployCommands } from '../utils/deployCommands.js';
import { backupDatabase } from '../modules/ops/backup.js';
import { purgeExpiredData } from '../modules/ops/retention.js';
import { writeHeartbeat } from '../modules/ops/heartbeat.js';

export const name = Events.ClientReady;
export const once = true;

const PARIS = 'Europe/Paris';

async function cacheOwnerIds(client) {
  try {
    await client.application.fetch().catch(() => {});
    const owner = client.application?.owner;
    client.ownerIds = new Set();
    if (!owner) return;
    if (owner.members) {
      for (const [memberId] of owner.members) client.ownerIds.add(memberId);
    } else {
      client.ownerIds.add(owner.id);
    }
  } catch (error) {
    logger.error('Failed to fetch bot application owner:', error);
  }
}

/**
 * Optionnel : si `ALLOWED_GUILD_IDS` est défini et non vide, quitte tout serveur
 * hors de cette liste. Liste vide = aucune restriction (mode open-source).
 */
async function enforceAllowedGuilds(client) {
  if (allowedGuildIds().length === 0) return;
  for (const guild of client.guilds.cache.values()) {
    if (isGuildAllowed(guild.id)) continue;
    logger.warn(`[guilds] Serveur hors ALLOWED_GUILD_IDS : ${guild.name} (${guild.id}) — départ.`);
    await safeTask('leaveUnauthorizedGuild', () => guild.leave());
  }
}

async function ensureGuildRecords(client) {
  const guilds = Array.from(client.guilds.cache.values()).filter((guild) => isGuildAllowed(guild.id));
  await Promise.all(guilds.map((guild) =>
    prisma.guild.upsert({
      where: { id: guild.id },
      create: { id: guild.id },
      update: { leftAt: null },
    }).catch((error) => {
      logger.error(`Failed to upsert guild ${guild.id}:`, error);
    })
  ));
}

/**
 * Marque comme « parties » les guildes restées en BDD mais absentes du client
 * (retrait fait hors ligne, panne…). La purge RGPD pourra alors les nettoyer.
 */
async function markDepartedGuilds(client) {
  const present = Array.from(client.guilds.cache.keys());
  if (present.length === 0) {
    logger.warn('[guilds] Aucune guilde en cache — marquage des départs ignoré.');
    return;
  }
  const result = await prisma.guild.updateMany({
    where: { id: { notIn: present }, leftAt: null },
    data: { leftAt: new Date() },
  }).catch((error) => {
    logger.warn(`[guilds] Marquage des guildes parties impossible : ${error.message}`);
    return { count: 0 };
  });
  if (result.count > 0) {
    logger.info(`[guilds] ${result.count} guilde(s) absente(s) marquée(s) comme partie(s).`);
  }
}

async function runStartupTasks(client) {
  logger.info('Initializing startup crawls...');
  await safeTask('startupClubNews', () => scrapeClubNews(client));
  await safeTask('startupSocialFeeds', () => checkSocialFeeds(client));
  await safeTask('startupSyncMatches', () => syncMatches(client));
  await safeTask('startupVoiceXp', () => checkVoiceXp(client));
  await safeTask('startupDailyMatchDay', () => checkDailyMatchDay(client));
  writeHeartbeat(client);
}

function startCronJobs(client) {
  // Le calendrier bouge lentement : 4 h suffisent et préservent le quota
  // football-data.org pour les appels live du jour de match.
  cron.schedule('0 */4 * * *', async () => {
    logger.info('Running scheduled content tasks (scraping + social feeds + calendar)...');
    await safeTask('cronClubNews', () => scrapeClubNews(client));
    await safeTask('cronSocialFeeds', () => checkSocialFeeds(client));
    await safeTask('cronSyncMatches', () => syncMatches(client));
  }, { timezone: PARIS });

  // Vérification quotidienne à 08h00 (Europe/Paris).
  cron.schedule('0 8 * * *', async () => {
    logger.info('Running daily match day check (08h00)...');
    await safeTask('cronDailyMatchDay', () => checkDailyMatchDay(client));
  }, { timezone: PARIS });

  // Toutes les 5 minutes : XP vocal + notifications match. La nuit (1h–6h),
  // une exécution sur six (~30 min) pour économiser la RAM du VPS.
  let tickCount = 0;
  cron.schedule('*/5 * * * *', async () => {
    tickCount += 1;
    writeHeartbeat(client);
    const hour = Number(new Date().toLocaleString('fr-FR', { hour: 'numeric', hour12: false, timeZone: PARIS }));
    const isNight = hour >= 1 && hour < 6;
    if (isNight && tickCount % 6 !== 0) return;

    logger.info('Running 5-minute periodic tasks (voice XP + live feed)...');
    await safeTask('cronVoiceXp', () => checkVoiceXp(client));
    await safeTask('cronMatchNotifications', () => checkMatchDayNotifications(client));
  }, { timezone: PARIS });

  // Sauvegarde SQLite quotidienne (snapshot cohérent, 7 derniers conservés).
  cron.schedule('0 4 * * *', async () => {
    logger.info('Running daily database backup...');
    await safeTask('cronBackup', () => backupDatabase());
  }, { timezone: PARIS });

  // Purge RGPD quotidienne (sanctions, tickets fermés, serveurs partis).
  cron.schedule('20 4 * * *', async () => {
    logger.info('Running daily data retention purge...');
    await safeTask('cronRetention', () => purgeExpiredData());
  }, { timezone: PARIS });

  logger.success('Scheduled tasks initialized successfully.');
}

function startStatusRotation(client) {
  const statuses = [
    '🔴⚫ Stade Rennais F.C.',
    '⚽ Pronostics (/prono)',
    '📰 Actualités du Stade Rennais',
    '👀 Classement de Ligue 1',
  ];
  let index = 0;

  const updateStatus = () => {
    client.user.setActivity(statuses[index], { type: ActivityType.Custom });
    index = (index + 1) % statuses.length;
  };

  updateStatus();
  setInterval(updateStatus, 5 * 60 * 1000);
  logger.info('Rotating status set (every 5 minutes).');
}

export async function execute(client) {
  logger.success(`Bot connecté en tant que ${client.user.tag}`);
  logger.info(`Présent sur ${client.guilds.cache.size} serveur(s).`);

  await enforceAllowedGuilds(client);

  // Déploiement guild-only des commandes slash (/prono).
  if (process.env.AUTO_DEPLOY_COMMANDS !== 'false') {
    await deployCommands({ client }).catch((err) =>
      logger.error('Erreur lors du déploiement des commandes au démarrage :', err)
    );
  }

  await cacheOwnerIds(client);
  await ensureGuildRecords(client);
  await markDepartedGuilds(client);
  await runStartupTasks(client);
  startCronJobs(client);
  startStatusRotation(client);
}
