import 'dotenv/config';
import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { logger } from './utils/logger.js';
import { sendAlert } from './utils/alerts.js';
import { allowedGuildIds } from './utils/env.js';
import prisma from './database/client.js';
import { loadCommands } from './handlers/commandHandler.js';
import { loadPrefixCommands } from './handlers/prefixHandler.js';
import { loadEvents } from './handlers/eventHandler.js';

// Garde-fou : `src/index.js` applique les migrations avant d'importer ce
// fichier. Si le bot est démarré directement sur `src/app.js` (commande du
// panel, pm2 mal configuré…), on les applique ici pour éviter un client
// Prisma plus récent que la base — sinon toutes les requêtes échouent en
// P2022 (« column does not exist »).
if (!globalThis.__erminigMigrationsApplied) {
  logger.warn('[boot] Migrations non exécutées par src/index.js — application avant connexion Discord.');
  try {
    const { applyMigrations } = await import('./database/applyMigrations.js');
    await applyMigrations();
    globalThis.__erminigMigrationsApplied = true;
  } catch (error) {
    logger.error('[boot] Migrations Prisma en échec :', error);
    await sendAlert(
      'boot:migrations',
      'Migrations Prisma en échec',
      `${error?.message || error}\nLe bot démarre mais la base ne correspond pas au schéma.`
    );
  }
}

// Client Discord — seuls les intents réellement utilisés sont demandés.
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

// Chargement des commandes (slash + préfixe) et des événements
await loadCommands(client);
await loadPrefixCommands(client);
await loadEvents(client);

const allowed = allowedGuildIds();
if (allowed.length > 0) {
  logger.info(`[boot] Serveurs autorisés : ${allowed.join(', ')}`);
} else {
  logger.warn('[boot] ALLOWED_GUILD_IDS non défini — le bot acceptera n’importe quel serveur. À définir en production.');
}

client.login(process.env.DISCORD_TOKEN).catch(async (error) => {
  logger.error('Failed to login to Discord:', error);
  await sendAlert('login', 'Connexion Discord impossible', error?.message || String(error));
  process.exit(1);
});

// ── Gestion globale des erreurs ──
process.on('unhandledRejection', (error) => {
  logger.error('Unhandled promise rejection:', error);
  sendAlert('unhandledRejection', 'Promesse rejetée non gérée', error?.message || String(error));
});

process.on('uncaughtException', async (error) => {
  logger.error('Uncaught exception:', error);
  await sendAlert('uncaughtException', 'Crash du bot', error?.stack || error?.message || String(error));
  process.exit(1);
});

// Graceful shutdown : ferme le client Discord, la BDD puis les logs.
async function gracefulShutdown(signal) {
  logger.info(`Signal ${signal} reçu — arrêt propre...`);
  try {
    await client.destroy();
  } catch (error) {
    logger.warn('Erreur lors du destroy du client Discord:', error.message);
  }
  try {
    await prisma.$disconnect();
  } catch (error) {
    logger.warn('Erreur lors de la fermeture de la base:', error.message);
  }
  logger.close();
  process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
