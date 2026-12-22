import { logger } from './logger.js';
import prisma from '../database/client.js';
import { silenceFlagsForFinishedImport } from './announcePolicy.js';
import { secretFingerprint, secretPitfalls, roazhonTribuneIssues } from './env.js';

/**
 * Adaptateur optionnel pour l'API Roazhon Tribune (matchs + synchronisation `/prono`).
 * Entièrement facultatif : sans ROAZHON_TRIBUNE_URL, le bot fonctionne en mode autonome
 * avec football-data.org / API-Football et SQLite local.
 */

const BASE_URL = process.env.ROAZHON_TRIBUNE_URL?.replace(/\/+$/, '') || '';
const SECRET = process.env.ROAZHON_TRIBUNE_SECRET || process.env.DISCORD_BOT_SECRET || '';
const REQUEST_TIMEOUT_MS = 8_000;

/**
 * Suffixe de log pour les réponses 401 : aide à repérer un secret différent
 * entre le bot et le site, sans jamais journaliser sa valeur.
 */
function authHint(status) {
  if (status !== 401) return '';
  const pitfalls = secretPitfalls(SECRET);
  const detail = pitfalls.length > 0 ? ` (${pitfalls.join(', ')})` : '';
  return ` — secret envoyé : ${secretFingerprint(SECRET)}${detail}`;
}

/**
 * Vérifie si la connexion à Roazhon Tribune est configurée.
 */
export function isRoazhonTribuneConfigured() {
  return Boolean(BASE_URL);
}

/**
 * Problèmes de configuration du client API, à journaliser au démarrage.
 * Retourne [] lorsque l'intégration n'est pas configurée.
 * @returns {string[]}
 */
export function roazhonTribuneConfigIssues() {
  return roazhonTribuneIssues({ url: BASE_URL, secret: SECRET });
}

/**
 * URL publique de liaison de compte Discord côté Roazhon Tribune.
 * @returns {string|null}
 */
export function getRoazhonAccountLinkUrl() {
  const explicit = process.env.ROAZHON_TRIBUNE_LINK_URL?.trim();
  if (explicit) return explicit;
  const publicBase = (process.env.ROAZHON_TRIBUNE_PUBLIC_URL || BASE_URL).replace(/\/+$/, '');
  if (!publicBase) return null;
  return `${publicBase}/compte`;
}

/**
 * Prépare les headers d'authentification pour Roazhon Tribune.
 */
function getHeaders() {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (SECRET) {
    headers['x-bot-key'] = SECRET;
    headers['Authorization'] = `Bearer ${SECRET}`;
  }
  return headers;
}

/**
 * Récupère le calendrier des matchs depuis Roazhon Tribune.
 * @param {Object} options
 * @param {boolean} [options.today=false] - Filtrer sur le(s) match(s) du jour (Europe/Paris)
 * @param {boolean} [options.upcoming=false] - Filtrer sur les matchs à venir
 * @param {boolean} [options.sync=false] - Déclencher la synchronisation côté site avant lecture
 * @param {number} [options.limit=100] - Limite de résultats
 */
export async function getRoazhonMatches(options = {}) {
  if (!isRoazhonTribuneConfigured()) return null;

  try {
    const url = new URL(`${BASE_URL}/api/bot/matches`);
    if (options.today) url.searchParams.set('today', 'true');
    if (options.upcoming) url.searchParams.set('upcoming', 'true');
    if (options.sync) url.searchParams.set('sync', 'true');
    if (options.limit) url.searchParams.set('limit', String(options.limit));

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: getHeaders(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      logger.warn(`[RoazhonTribune] GET /api/bot/matches a répondu ${res.status}${authHint(res.status)}`);
      return null;
    }

    return await res.json();
  } catch (err) {
    logger.error('[RoazhonTribune] Erreur lors de la récupération des matchs:', err.message);
    return null;
  }
}

/**
 * Vérifie si un match est programmé aujourd'hui sur Roazhon Tribune.
 */
export async function getRoazhonTodayMatch() {
  const data = await getRoazhonMatches({ today: true });
  return data?.today_match || null;
}

/**
 * Récupère le prochain match à venir depuis Roazhon Tribune.
 */
export async function getRoazhonNextMatch() {
  const data = await getRoazhonMatches({ upcoming: true });
  return data?.next_match || null;
}

/**
 * Envoie un pronostic `/prono` vers Roazhon Tribune (Option B, best-effort).
 * @param {{ matchId: string, discordUserId: string, predictedRennes: number, predictedOpponent: number, displayName?: string }} payload
 * @returns {Promise<{ ok: true, data: any } | { ok: false, unlinked: true, linkUrl: string|null, status?: number, code?: string } | { ok: false, error: string, status?: number, code?: string }>}
 */
export async function submitRoazhonPrediction({
  matchId,
  discordUserId,
  predictedRennes,
  predictedOpponent,
  displayName,
}) {
  if (!isRoazhonTribuneConfigured()) {
    return { ok: false, error: 'Roazhon Tribune non configuré' };
  }

  try {
    const res = await fetch(`${BASE_URL}/api/bot/predictions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        matchId,
        discordUserId,
        predictedRennes,
        predictedOpponent,
        ...(displayName ? { displayName } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      return { ok: true, data };
    }

    if (res.status === 404 || res.status === 401 || data?.code === 'ACCOUNT_NOT_LINKED') {
      if (res.status === 401) {
        logger.warn(`[RoazhonTribune] POST /api/bot/predictions a répondu 401${authHint(res.status)}`);
      }
      return {
        ok: false,
        unlinked: true,
        linkUrl: data?.linkUrl || getRoazhonAccountLinkUrl(),
        status: res.status,
        code: data?.code,
      };
    }

    logger.warn(`[RoazhonTribune] POST /api/bot/predictions a répondu ${res.status}`);
    return {
      ok: false,
      status: res.status,
      code: data?.code,
      error: data?.error || 'Erreur lors de la synchronisation du pronostic sur Roazhon Tribune',
    };
  } catch (err) {
    logger.error('[RoazhonTribune] Erreur lors de l\'envoi du pronostic:', err.message);
    return {
      ok: false,
      error: 'Impossible de joindre le site Roazhon Tribune pour le moment.',
    };
  }
}

/**
 * Assure qu'un match provenant de Roazhon Tribune est présent dans le cache SQLite
 * de la guild spécifiée (nécessaire pour l'ancrage des relations Prisma de pronostics).
 */
export async function ensureLocalMatchFromRoazhon(guildId, rm) {
  if (!rm?.id || !guildId) return null;
  const matchDate = new Date(rm.match_date);
  const targetExternalId = rm.external_id || `rt-${rm.id}`;

  const existing = await prisma.match.findFirst({
    where: {
      guildId,
      OR: [
        { roazhonMatchId: rm.id },
        { externalId: targetExternalId },
      ],
    },
  });

  const finished = rm.status === 'finished';
  const status = finished ? 'finished' : (rm.status === 'upcoming' ? 'scheduled' : (rm.status || 'scheduled'));
  const targetLogo = rm.opponent_logo_url || rm.opponentLogoUrl || null;
  const silence = silenceFlagsForFinishedImport({
    existingStatus: existing?.status || null,
    matchDate,
    finished,
  });

  if (existing) {
    return prisma.match.update({
      where: { id: existing.id },
      data: {
        roazhonMatchId: rm.id,
        externalId: targetExternalId,
        opponent: rm.opponent,
        isHome: rm.is_home,
        date: matchDate,
        stadium: rm.stadium || null,
        competition: rm.competition || 'Ligue 1',
        status,
        score: rm.score,
        ...(targetLogo && existing.opponentLogoUrl !== targetLogo ? { opponentLogoUrl: targetLogo } : {}),
        ...(silence || {}),
      },
    });
  }

  return prisma.match.create({
    data: {
      guildId,
      roazhonMatchId: rm.id,
      externalId: targetExternalId,
      opponent: rm.opponent,
      opponentLogoUrl: targetLogo || null,
      isHome: rm.is_home,
      date: matchDate,
      stadium: rm.stadium || null,
      competition: rm.competition || 'Ligue 1',
      status,
      score: rm.score,
      ...(silence || {}),
    },
  });
}
