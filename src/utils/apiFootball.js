const API_FOOTBALL_URL = 'https://v3.football.api-sports.io';
const API_FOOTBALL_KEY = process.env.FOOTBALL_API_KEY;
export const API_FOOTBALL_TEAM_ID = process.env.FOOTBALL_TEAM_ID || '94';

export async function fetchApiFootball(path) {
  if (!API_FOOTBALL_KEY) {
    throw new Error('FOOTBALL_API_KEY manquante : le suivi des matchs amicaux nécessite une clé api-football.com.');
  }
  const response = await fetch(`${API_FOOTBALL_URL}${path}`, {
    headers: { 'x-apisports-key': API_FOOTBALL_KEY },
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`api-football ${path}: HTTP ${response.status} ${JSON.stringify(data.errors || {})}`);
  }
  return data;
}

export function afEventStatus(event) {
  const s = event.fixture?.status?.short || 'NS';
  if (['FT', 'AET', 'PEN'].includes(s)) return 'finished';
  if (s === 'HT') return 'halftime';
  if (['1H', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP'].includes(s)) return 'live';
  return 'scheduled';
}

export function afEventScore(event) {
  const fulltime = event.score?.fulltime;
  if (fulltime && Number.isInteger(fulltime.home) && Number.isInteger(fulltime.away)) {
    return `${fulltime.home}-${fulltime.away}`;
  }
  const goals = event.goals;
  if (goals && Number.isInteger(goals.home) && Number.isInteger(goals.away)) {
    return `${goals.home}-${goals.away}`;
  }
  return null;
}

let squadAfCache = { data: null, timestamp: 0 };
const SQUAD_AF_TTL = 6 * 60 * 60 * 1000;

export async function fetchSquadAf() {
  const now = Date.now();
  if (squadAfCache.data && now - squadAfCache.timestamp < SQUAD_AF_TTL) return squadAfCache.data;
  const data = await fetchApiFootball(`/players/squads?team=${API_FOOTBALL_TEAM_ID}`);
  squadAfCache = { data, timestamp: now };
  return data;
}

export async function fetchLineupsAf(fixtureId) {
  const data = await fetchApiFootball(`/fixtures/lineups?fixture=${fixtureId}`);
  return data.response || [];
}
