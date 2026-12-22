import 'dotenv/config';
import { execFileSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { logger } from './utils/logger.js';
import { autoUpdate } from './utils/selfUpdate.js';

/**
 * Bootstrap Erminig — s'exécute AVANT le chargement du bot (src/app.js).
 *
 * Séquence au démarrage (VPS 1 Go, panel WISP SFTP-only) :
 *   1. auto-update : `git pull --ff-only` si dépôt présent, sinon
 *      téléchargement du tarball GitHub + synchro Node pur
 *      (voir src/utils/selfUpdate.js) → un redémarrage panel suffit à déployer
 *   2. npm install si package-lock.json a changé depuis la dernière install
 *   3. npx prisma generate & applyMigrations (schéma BDD synchronisé)
 *   4. import dynamique de src/app.js — les modules fraîchement mis à jour
 *      sont bien ceux exécutés (un import statique serait déjà résolu).
 *      Le déploiement des commandes slash est fait dans ready.js (guild-only).
 *
 * Désactivable avec AUTO_PULL=false. Ne touche jamais aux fichiers non
 * trackés (.env, *.db, backups/, logs/) et ne force rien : en cas d'échec,
 * on démarre avec le code local.
 */

function sh(cmd, args, timeout = 60_000) {
  return execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout,
  }).toString().trim();
}

function installDepsIfNeeded() {
  try {
    const lock = readFileSync('package-lock.json', 'utf8');
    const hash = createHash('sha256').update(lock).digest('hex');
    const stampFile = '.last-install-hash';
    const previous = existsSync(stampFile) ? readFileSync(stampFile, 'utf8').trim() : '';
    if (previous === hash) return;
    logger.info('[boot] package-lock.json modifié — npm install...');
    sh('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], 600_000);
    writeFileSync(stampFile, hash);
    logger.info('[boot] Dépendances installées ✓');
  } catch (error) {
    logger.warn('[boot] Install des dépendances ignorée/échouée :', error.message?.slice(0, 200));
  }
}

// Auto-update : git si dépôt présent, sinon tarball GitHub (VPS SFTP-only).
// Un échec n'empêche jamais le démarrage avec le code local.
try {
  const summary = await autoUpdate();
  logger.info(`[boot] ${summary}`);
} catch (error) {
  logger.warn('[boot] Auto-update impossible, démarrage avec le code local :', error.message?.slice(0, 200));
}

// Version réellement exécutée + branche suivie : sans ça, un AUTO_PULL_BRANCH
// figé sur un ancien tag fait tourner le bot sur du code périmé sans le dire.
try {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const branch = process.env.AUTO_PULL_BRANCH || 'main';
  const pull = process.env.AUTO_PULL === 'false' ? 'auto-pull désactivé' : `auto-pull ${branch}`;
  logger.info(`[boot] Erminig v${version} — ${pull}`);
} catch {
  // package.json illisible : ce n'est pas bloquant.
}

installDepsIfNeeded();

// Migrations versionnées. Pas de `db push --accept-data-loss`.
// Un échec n'empêche pas le démarrage, mais il est signalé (log + webhook) :
// le bot tournerait avec un client Prisma plus récent que la base (P2022).
try {
  const localPrisma = './node_modules/.bin/prisma';
  if (existsSync(localPrisma)) {
    execFileSync(localPrisma, ['generate'], { stdio: 'inherit', timeout: 120_000 });
  } else {
    execFileSync('npx', ['--yes', 'prisma', 'generate'], { stdio: 'inherit', timeout: 120_000 });
  }
  const { applyMigrations } = await import('./database/applyMigrations.js');
  await applyMigrations();
  globalThis.__erminigMigrationsApplied = true;
} catch (error) {
  logger.error('[boot] Erreur de migration :', error);
  const { sendAlert } = await import('./utils/alerts.js');
  await sendAlert(
    'boot:migrations',
    'Migrations Prisma en échec',
    `${error?.message || error}\nLe bot démarre mais la base ne correspond pas au schéma.`
  );
}

// Chargement du bot APRÈS le pull et les migrations → c'est bien le code frais qui tourne
await import('./app.js');
