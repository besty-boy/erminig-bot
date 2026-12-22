// ─── XP Configuration ───
export const XP_MSG_MIN = 15;
export const XP_MSG_MAX = 25;
export const XP_REACTION = 5;
export const XP_VOICE_PER_5MIN = 10;
export const XP_BOOST = 500;
export const COOLDOWN_MSG_MS = 60_000;   // 60s
export const COOLDOWN_REACT_MS = 30_000; // 30s

// Paliers de supporters. Les seuils de niveau sont inchangés pour ne pas
// casser l'XP déjà gagnée ni les LevelRole existants (le nom du rôle change
// au prochain /setuproles).
export const RANKS = [
  { level: 0,  name: 'Visiteur',      emoji: '🚪' },
  { level: 5,  name: 'Supporter',     emoji: '🔴' },
  { level: 10, name: 'Tribune',       emoji: '📣' },
  { level: 15, name: 'Kop',           emoji: '🥁' },
  { level: 20, name: 'Roazhon Park',  emoji: '🏟️' },
  { level: 25, name: 'Rouge et Noir', emoji: '⚫' },
  { level: 30, name: 'Fidèle',        emoji: '❤️' },
  { level: 40, name: 'Pilier',        emoji: '🧱' },
  { level: 50, name: 'Erminig',       emoji: '🦡' },
];

export const RETIRED_RANK_NAMES = [
  'District', 'Régional', 'National 3', 'National 2', 'National',
  'Ligue 2', 'Ligue 1', 'Europa League', 'Champions League',
];

/**
 * Get the rank for a given level (highest rank where rank.level <= level).
 */
export function getRankForLevel(level) {
  let current = RANKS[0];
  for (const rank of RANKS) {
    if (rank.level <= level) current = rank;
    else break;
  }
  return current;
}

/**
 * Get the next rank after the current level, or null if at max.
 */
export function getNextRank(level) {
  for (const rank of RANKS) {
    if (rank.level > level) return rank;
  }
  return null;
}

/**
 * Calculate the XP required to complete a given level.
 * Formula: 5 * level² + 50 * level + 100
 */
export function getXpForLevel(level) {
  return 5 * level * level + 50 * level + 100;
}

/**
 * Calculate the XP earned within the current level.
 */
export function getXpInCurrentLevel(totalXp) {
  let remaining = totalXp;
  let level = 0;
  while (remaining >= getXpForLevel(level)) {
    remaining -= getXpForLevel(level);
    level++;
  }
  return remaining;
}
