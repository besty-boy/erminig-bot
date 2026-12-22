/**
 * Règles pures de la maintenance : rétention et sauvegardes.
 * Aucun accès BDD/fichier ici — testable directement.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Date limite avant laquelle les données sont expirées.
 * @param {number} days
 * @param {Date} [now]
 * @returns {Date}
 */
export function retentionCutoff(days, now = new Date()) {
  return new Date(now.getTime() - days * DAY_MS);
}

/**
 * Nom de sauvegarde triable chronologiquement (ordre lexicographique).
 * @param {Date} [date]
 * @returns {string}
 */
export function backupFileName(date = new Date()) {
  const stamp = date.toISOString().replace(/[:.]/g, '-');
  return `erminig-${stamp}.db`;
}

/**
 * Fichiers à supprimer pour ne conserver que les `keep` plus récents.
 * @param {string[]} files
 * @param {number} keep
 * @returns {string[]}
 */
export function filesToPrune(files, keep) {
  const limit = Math.max(0, Number(keep) || 0);
  return [...files].sort().reverse().slice(limit);
}
