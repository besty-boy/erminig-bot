import { execFileSync } from 'child_process';
import {
  existsSync, readFileSync, writeFileSync,
  mkdirSync, readdirSync, copyFileSync, rmSync,
} from 'fs';
import { join, dirname, relative } from 'path';
import { tmpdir } from 'os';
import { logger } from './logger.js';

/**
 * Auto-mise à jour du code au démarrage — pensée pour un VPS SFTP-only
 * sans terminal ni git :
 *
 *  - si le dossier est un dépôt git → `git pull --ff-only` (chemin classique)
 *  - sinon → téléchargement du tarball GitHub de la branche et synchronisation
 *    en Node pur (copie des fichiers + suppression de ceux qui ont disparu).
 *
 * Jamais touchés : .env*, *.db, node_modules/, backups/, logs/.
 * Le manifeste `.deploy-manifest` permet de supprimer proprement les fichiers
 * renommés/supprimés entre deux versions.
 */

const PROTECT_DIRS = new Set(['node_modules', '.git', 'backups', 'logs', '.idea', '.vscode']);
const PROTECT_FILES = new Set(['.env', '.env.vps', '.last-install-hash']);
const MANIFEST = '.deploy-manifest';

function isProtected(rel) {
  if (PROTECT_FILES.has(rel)) return true;
  if (/\.db(-journal|-wal|-shm)?$/.test(rel)) return true;
  return rel.split('/').some((part) => PROTECT_DIRS.has(part));
}

function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(relative(base, full).split('\\').join('/'));
  }
  return out;
}

/**
 * Synchronise le contenu de srcDir vers cwd (écrase, ajoute, supprime
 * les fichiers disparus depuis la sync précédente via le manifeste).
 * @returns {{copied: number, deleted: number}}
 */
export function syncFromExtracted(srcDir, cwd = process.cwd()) {
  const incoming = walk(srcDir).sort();

  // Suppressions : présents lors de la sync précédente, absents maintenant
  let deleted = 0;
  if (existsSync(join(cwd, MANIFEST))) {
    const previous = readFileSync(join(cwd, MANIFEST), 'utf8').split('\n').filter(Boolean);
    for (const rel of previous) {
      if (!incoming.includes(rel) && !isProtected(rel) && existsSync(join(cwd, rel))) {
        rmSync(join(cwd, rel));
        deleted += 1;
      }
    }
  }

  // Copie
  let copied = 0;
  for (const rel of incoming) {
    if (isProtected(rel)) continue;
    const dest = join(cwd, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(srcDir, rel), dest);
    copied += 1;
  }

  writeFileSync(join(cwd, MANIFEST), incoming.join('\n'));
  return { copied, deleted };
}

/** Télécharge et extrait le tarball de la branche ; retourne le dossier extrait. */
async function fetchAndExtractTarball(branch) {
  const repo = process.env.GITHUB_REPO || 'besty-boy/erminig-bot';
  const url = `https://api.github.com/repos/${repo}/tarball/${branch}`;
  const headers = { 'User-Agent': 'erminig-bot' };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    const hints = {
      401: ' — GITHUB_TOKEN invalide, expiré ou révoqué : crée un token Contents: Read-only sur le dépôt',
      403: ' — GITHUB_TOKEN sans accès à ce dépôt (Contents: Read-only requis)',
      404: process.env.GITHUB_TOKEN
        ? ' — dépôt ou branche introuvable avec ce GITHUB_TOKEN'
        : ' — repo privé : définis GITHUB_TOKEN dans .env',
    };
    throw new Error(`Téléchargement impossible (${res.status})${hints[res.status] ?? ''}`);
  }
  const tgz = join(tmpdir(), `erminig-update-${Date.now()}.tar.gz`);
  writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));

  const extractDir = join(tmpdir(), `erminig-update-${Date.now()}`);
  mkdirSync(extractDir, { recursive: true });
  execFileSync('tar', ['-xzf', tgz, '-C', extractDir], { timeout: 60_000 });

  // L'archive GitHub contient un unique dossier racine "repo-<sha>"
  const entries = readdirSync(extractDir);
  if (entries.length !== 1) throw new Error('Archive inattendue');
  return join(extractDir, entries[0]);
}

/**
 * Point d'entrée : met à jour le code local avec la branche distante.
 * @returns {Promise<string>} résumé lisible pour les logs
 */
export async function autoUpdate() {
  if (process.env.AUTO_PULL === 'false') return 'auto-pull désactivé';

  const branch = process.env.AUTO_PULL_BRANCH || 'main';

  // ── Chemin git (dev local, VPS avec dépôt cloné) ──
  if (existsSync('.git')) {
    try {
      const sh = (args, timeout = 30_000) =>
        execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout }).trim();
      const dirty = sh(['status', '--porcelain']);
      if (dirty) {
        logger.warn('[boot] working tree non propre — auto-update ignoré pour ne rien écraser.');
        return 'auto-update ignoré (working tree non propre)';
      }
      sh(['fetch', 'origin', branch]);
      const local = sh(['rev-parse', 'HEAD']);
      const remote = sh(['rev-parse', `origin/${branch}`]);
      if (local === remote) return `code déjà à jour (${local.slice(0, 7)})`;
      sh(['merge', '--ff-only', `origin/${branch}`]);
      return `mis à jour ${local.slice(0, 7)} → ${remote.slice(0, 7)} (git)`;
    } catch (error) {
      logger.warn('[boot] git pull échoué, tentative par tarball :', error.message?.slice(0, 150));
    }
  }

  // ── Chemin tarball (VPS SFTP-only, pas de git) ──
  const srcDir = await fetchAndExtractTarball(branch);
  const { copied, deleted } = syncFromExtracted(srcDir);
  return `synchronisé depuis GitHub : ${copied} fichier(s), ${deleted} supprimé(s)`;
}
