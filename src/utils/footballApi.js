const FOOTBALL_DATA_API = process.env.FOOTBALL_DATA_API_URL || 'https://api.football-data.org/v4';
export const RENNES_TEAM_ID = process.env.FOOTBALL_DATA_TEAM_ID || '529';

export async function fetchFootball(path) {
  if (!process.env.FOOTBALL_DATA_TOKEN) {
    throw new Error('FOOTBALL_DATA_TOKEN manquante : le suivi des matchs nécessite une clé football-data.org.');
  }
  const response = await fetch(`${FOOTBALL_DATA_API}${path}`, {
    headers: { Accept: 'application/json', 'X-Auth-Token': process.env.FOOTBALL_DATA_TOKEN },
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`football-data.org ${path}: HTTP ${response.status} ${data.message || ''}`.trim());
  }
  return data;
}

let squadCache = { data: null, timestamp: 0 };
const SQUAD_CACHE_TTL = 6 * 60 * 60 * 1000; // 6h — l'effectif bouge lentement

export async function fetchSquad() {
  const now = Date.now();
  if (squadCache.data && now - squadCache.timestamp < SQUAD_CACHE_TTL) return squadCache.data;
  const data = await fetchFootball(`/teams/${RENNES_TEAM_ID}`);
  squadCache = { data, timestamp: now };
  return data;
}

export function normalizePosition(pos) {
  if (!pos) return '';
  const p = String(pos).toUpperCase();
  // football-data.org : Goalkeeper / Defence / Midfield / Offence  (+ variantes)
  if (p.includes('GOAL')) return 'GK';
  if (p.includes('DEF')) return 'DEF';
  if (p.includes('MID')) return 'MID';
  if (p.includes('OFF') || p.includes('FOR') || p.includes('ATT') || p.includes('FWD') || p.includes('STRIKER')) return 'FWD';
  // déjà normalisé
  if (['GK', 'DEF', 'MID', 'FWD'].includes(p)) return p;
  return p;
}

let scorersCache = {
  data: null,
  timestamp: 0,
  competition: null,
};
const SCORERS_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/**
 * Fetches top scorers & assists for a competition from football-data.org with caching.
 * @param {string} competition Competition code (e.g. 'FL1' for Ligue 1)
 * @param {number} limit Maximum number of scorers to retrieve
 * @returns {Promise<Object>} The scorers response data
 */
export async function fetchCompetitionScorers(competition = 'FL1', limit = 50) {
  const now = Date.now();
  if (
    scorersCache.data &&
    scorersCache.competition === competition &&
    now - scorersCache.timestamp < SCORERS_CACHE_TTL
  ) {
    return scorersCache.data;
  }

  const data = await fetchFootball(`/competitions/${competition}/scorers?limit=${limit}`);
  scorersCache = {
    data,
    timestamp: now,
    competition,
  };
  return data;
}
