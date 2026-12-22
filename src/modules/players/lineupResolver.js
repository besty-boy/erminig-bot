import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { fetchFootball } from '../../utils/footballApi.js';
import { fetchLineupsAf } from '../../utils/apiFootball.js';

function normalizeName(n) { return String(n || '').trim().replace(/\s+/g, ' '); }

/**
 * Récupère le XI + banc Rennes depuis football-data.org (matchs officiels).
 * Retourne { starters: string[], bench: string[] } ou null si indisponible.
 */
export async function fetchLineupFootballData(match) {
  if (!match.externalId || match.externalId.startsWith('af-')) return null;
  try {
    const data = await fetchFootball(`/matches/${match.externalId}`);
    const event = data.match || data;
    const rennesTeam = match.isHome ? event.homeTeam : event.awayTeam;
    const starters = (rennesTeam?.lineup || [])
      .map((e) => normalizeName(e.name || e.player?.name))
      .filter(Boolean);
    const bench = (rennesTeam?.bench || rennesTeam?.substitutes || [])
      .map((e) => normalizeName(e.name || e.player?.name))
      .filter(Boolean);
    if (!starters.length) return null;
    return { starters, bench };
  } catch (e) {
    logger.warn(`Lineup football-data indisponible pour ${match.externalId}: ${e.message}`);
    return null;
  }
}

/**
 * Récupère le XI + banc Rennes depuis api-football (amicaux af-).
 */
export async function fetchLineupApiFootball(match) {
  if (!match.externalId?.startsWith('af-')) return null;
  const fixtureId = match.externalId.slice(3);
  if (!fixtureId) return null;
  try {
    const lineups = await fetchLineupsAf(fixtureId);
    // api-football renvoie 2 lineups (home/away), on prend celui de Rennes (team id 94)
    const apiId = process.env.FOOTBALL_TEAM_ID || '94';
    const rennesLineup = lineups.find((l) => String(l.team?.id) === String(apiId))
      || (match.isHome ? lineups[0] : lineups[1]);
    if (!rennesLineup) return null;
    const starters = (rennesLineup.startXI || [])
      .map((e) => normalizeName(e.player?.name))
      .filter(Boolean);
    const bench = (rennesLineup.substitutes || [])
      .map((e) => normalizeName(e.player?.name))
      .filter(Boolean);
    if (!starters.length) return null;
    return { starters, bench };
  } catch (e) {
    logger.warn(`Lineup api-football indisponible pour ${fixtureId}: ${e.message}`);
    return null;
  }
}

/**
 * Résout le XI pour un match donné.
 * 1) snapshot en BDD (remplis par publishLineup)
 * 2) API live correspondante
 * Retourne { starters, bench } ou null.
 * Persiste le snapshot si trouvé et pas encore en BDD.
 */
export async function resolveMatchLineup(match) {
  // 1) snapshot déjà connu
  if (match.lineupSnapshot) {
    try {
      const parsed = typeof match.lineupSnapshot === 'string' ? JSON.parse(match.lineupSnapshot) : match.lineupSnapshot;
      if (parsed?.starters?.length) return parsed;
    } catch {}
  }
  // 2) fetch live
  let lineup = null;
  if (match.externalId?.startsWith('af-')) {
    lineup = await fetchLineupApiFootball(match);
  } else if (match.externalId) {
    lineup = await fetchLineupFootballData(match);
  }
  if (lineup && !match.lineupSnapshot) {
    // Persiste pour le vote MVP (évite de re-fetch à l'ouverture)
    await prisma.match.update({
      where: { id: match.id },
      data: { lineupSnapshot: JSON.stringify(lineup) },
    }).catch(() => {});
    match.lineupSnapshot = JSON.stringify(lineup);
  }
  return lineup;
}
