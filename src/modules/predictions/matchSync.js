import { GuildScheduledEventEntityType } from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { fetchFootball, RENNES_TEAM_ID } from '../../utils/footballApi.js';
import { fetchApiFootball, API_FOOTBALL_TEAM_ID, afEventStatus, afEventScore } from '../../utils/apiFootball.js';
import { normalizeLogoUrl } from '../../utils/imageGenerator.js';
import { isRoazhonTribuneConfigured, getRoazhonMatches } from '../../utils/roazhonTribuneApi.js';
import { silenceFlagsForFinishedImport } from '../../utils/announcePolicy.js';

const PARIS_TIME_ZONE = 'Europe/Paris';
const SYNC_LOOKBACK_DAYS = Number(process.env.FOOTBALL_DATA_SYNC_LOOKBACK_DAYS || 60);
const SYNC_LOOKAHEAD_DAYS = Number(process.env.FOOTBALL_DATA_SYNC_LOOKAHEAD_DAYS || 365);

export function parseScore(score) {
  const match = /^(\d+)\s*-\s*(\d+)$/.exec(score || '');
  return match ? { home: Number(match[1]), away: Number(match[2]) } : null;
}

export function matchLabel(match, score = match.score) {
  if (score) {
    return match.isHome
      ? `Stade Rennais ${score} ${match.opponent}`.trim()
      : `${match.opponent} ${score} Stade Rennais`.trim();
  }
  return match.isHome
    ? `Stade Rennais - ${match.opponent}`
    : `${match.opponent} - Stade Rennais`;
}

export function parisParts(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PARIS_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  }).formatToParts(date).reduce((parts, part) => ({ ...parts, [part.type]: part.value }), {});
}

export function parisDate(date) {
  const parts = parisParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function footballSeason(date) {
  if (process.env.FOOTBALL_DATA_SEASON) return process.env.FOOTBALL_DATA_SEASON;
  const parts = parisParts(date);
  return Number(parts.month) >= 7 ? parts.year : String(Number(parts.year) - 1);
}

export function isSameParisDay(first, second) {
  const a = parisParts(first);
  const b = parisParts(second);
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function eventScore(event) {
  const home = event.score?.fullTime?.home ?? event.score?.regularTime?.home;
  const away = event.score?.fullTime?.away ?? event.score?.regularTime?.away;
  return Number.isInteger(home) && Number.isInteger(away) ? `${home}-${away}` : null;
}

export function eventStatus(event) {
  const status = event.status || 'SCHEDULED';
  if (status === 'FINISHED') return 'finished';
  if (status === 'PAUSED') return 'halftime';
  if (['LIVE', 'IN_PLAY'].includes(status)) return 'live';
  return 'scheduled';
}

export async function fetchRennesEvents() {
  const now = new Date();
  const season = footballSeason(now);
  const from = parisDate(new Date(now.getTime() - SYNC_LOOKBACK_DAYS * 24 * 60 * 60 * 1000));
  const to = parisDate(new Date(now.getTime() + SYNC_LOOKAHEAD_DAYS * 24 * 60 * 60 * 1000));
  const data = await fetchFootball(`/teams/${RENNES_TEAM_ID}/matches?season=${season}&dateFrom=${from}&dateTo=${to}`);
  const unique = new Map();
  for (const event of data.matches || []) unique.set(String(event.id), event);
  return [...unique.values()];
}

export async function fetchApiFootballFriendlies() {
  if (!process.env.FOOTBALL_API_KEY) return [];
  const now = new Date();
  const season = footballSeason(now);
  const from = parisDate(new Date(now.getTime() - SYNC_LOOKBACK_DAYS * 24 * 60 * 60 * 1000));
  const to = parisDate(new Date(now.getTime() + SYNC_LOOKAHEAD_DAYS * 24 * 60 * 60 * 1000));
  const data = await fetchApiFootball(`/fixtures?team=${API_FOOTBALL_TEAM_ID}&season=${season}&from=${from}&to=${to}`);
  return (data.response || []).filter((event) => {
    const type = event.league?.type || '';
    const name = event.league?.name || '';
    return type === 'Friendly' || name.includes('Amical');
  });
}

export function eventToMatch(event) {
  const isHome = String(event.homeTeam?.id) === String(RENNES_TEAM_ID);
  const opponent = isHome ? event.awayTeam : event.homeTeam;
  const rawCrest = opponent?.crest || null;
  return {
    externalId: String(event.id),
    opponent: opponent?.name || 'Adversaire inconnu',
    opponentLogoUrl: normalizeLogoUrl(rawCrest),
    stadium: event.venue || null,
    competition: event.competition?.name || null,
    date: new Date(event.utcDate),
    score: eventStatus(event) === 'finished' ? eventScore(event) : null,
    isHome,
    status: eventStatus(event),
  };
}

export function afEventToMatch(event) {
  const isHome = String(event.teams?.home?.id) === String(API_FOOTBALL_TEAM_ID);
  const opponent = isHome ? event.teams?.away : event.teams?.home;
  const rawLogo = opponent?.logo || null;
  return {
    externalId: 'af-' + (event.fixture?.id || ''),
    opponent: opponent?.name || 'Adversaire inconnu',
    opponentLogoUrl: normalizeLogoUrl(rawLogo),
    stadium: event.fixture?.venue?.name || null,
    competition: event.league?.name || 'Match amical',
    date: new Date(event.fixture?.date || new Date()),
    score: afEventScore(event),
    isHome,
    status: afEventStatus(event),
  };
}

function isMatchSimilar(existing, opponentName, date) {
  const cleanExisting = (existing.opponent || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanOpponent = (opponentName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const nameMatch = cleanExisting.includes(cleanOpponent) || cleanOpponent.includes(cleanExisting);
  const timeDiff = Math.abs(new Date(existing.date).getTime() - new Date(date).getTime());
  // 4 jours (96h) pour couvrir les décalages de programmation TV Ligue 1 et UEFA (du vendredi au lundi)
  const windowToleranceMs = 4 * 24 * 60 * 60 * 1000;
  return nameMatch && timeDiff <= windowToleranceMs;
}

/**
 * Synchronise les matchs depuis la base de données de Roazhon Tribune (PostgreSQL).
 * Lie directement les IDs de match (roazhonMatchId) et le calendrier officiel.
 */
export async function syncMatchesFromRoazhon(client, preloadedByGuild = null) {
  if (!isRoazhonTribuneConfigured()) return false;
  try {
    const data = await getRoazhonMatches({ limit: 200 });
    const rtMatches = data?.matches;
    if (!rtMatches || !rtMatches.length) return false;

    const guilds = await prisma.guild.findMany({ where: { leftAt: null } });
    if (guilds.length === 0) return false;

    let created = 0;
    let updated = 0;

    for (const guild of guilds) {
      const existingMatches = preloadedByGuild?.get(guild.id)
        ?? await prisma.match.findMany({ where: { guildId: guild.id } });

      const byRoazhonId = new Map(
        existingMatches.filter((m) => m.roazhonMatchId).map((m) => [m.roazhonMatchId, m])
      );
      const byExternalId = new Map(
        existingMatches.filter((m) => m.externalId).map((m) => [m.externalId, m])
      );

      for (const rm of rtMatches) {
        const matchDate = new Date(rm.match_date);
        const targetExternalId = rm.external_id || `rt-${rm.id}`;
        const existing = byRoazhonId.get(rm.id)
          ?? (rm.external_id ? byExternalId.get(rm.external_id) : null)
          ?? existingMatches.find((m) => isMatchSimilar(m, rm.opponent, matchDate));

        if (existing) {
          const updates = {};
          if (existing.roazhonMatchId !== rm.id) updates.roazhonMatchId = rm.id;
          if (existing.externalId !== targetExternalId) updates.externalId = targetExternalId;
          if (rm.opponent && existing.opponent !== rm.opponent) updates.opponent = rm.opponent;
          if (existing.isHome !== rm.is_home) updates.isHome = rm.is_home;
          if (rm.competition && existing.competition !== rm.competition) updates.competition = rm.competition;
          if (rm.stadium && existing.stadium !== rm.stadium) updates.stadium = rm.stadium;
          const targetLogo = rm.opponent_logo_url || rm.opponentLogoUrl || null;
          if (targetLogo && existing.opponentLogoUrl !== targetLogo) updates.opponentLogoUrl = targetLogo;

          // Statut et score uniquement. Les drapeaux d'annonce restent au cycle Discord.
          if (rm.status === 'finished') {
            if (existing.status !== 'finished') updates.status = 'finished';
            if (rm.score && existing.score !== rm.score) updates.score = rm.score;
          } else if (rm.status && existing.status !== 'finished') {
            const mappedStatus = rm.status === 'upcoming' ? 'scheduled' : rm.status;
            if (existing.status !== mappedStatus) updates.status = mappedStatus;
            if (rm.score && existing.score !== rm.score) updates.score = rm.score;
          }

          const dateChanged = !existing.dateLocked && Math.abs(new Date(existing.date).getTime() - matchDate.getTime()) > 60000;
          if (dateChanged) {
            updates.date = matchDate;
            if (matchDate.getTime() > Date.now()) {
              Object.assign(updates, {
                notifMorningSent: false,
                notif2hSent: false,
                notif30mSent: false,
                notifKickoffSent: false,
                halftimeSent: false,
                compoPosted: false,
              });
            }
          }

          if (Object.keys(updates).length > 0) {
            await prisma.match.update({ where: { id: existing.id }, data: updates });
            updated++;
          }
        } else {
          const finished = rm.status === 'finished';
          const status = finished ? 'finished' : (rm.status === 'upcoming' ? 'scheduled' : (rm.status || 'scheduled'));
          const silence = silenceFlagsForFinishedImport({
            existingStatus: null,
            matchDate,
            finished,
          });
          await prisma.match.create({
            data: {
              guildId: guild.id,
              roazhonMatchId: rm.id,
              externalId: targetExternalId,
              opponent: rm.opponent,
              opponentLogoUrl: rm.opponent_logo_url || rm.opponentLogoUrl || null,
              isHome: rm.is_home,
              date: matchDate,
              stadium: rm.stadium || null,
              competition: rm.competition || 'Ligue 1',
              status,
              score: rm.score,
              ...(silence || {}),
            },
          });
          created++;
        }
      }
    }
    logger.info(`Calendrier Roazhon Tribune synchronisé : ${rtMatches.length} match(s) (${created} créé(s), ${updated} mis à jour).`);
    return true;
  } catch (error) {
    logger.error('Échec de la synchronisation des matchs Roazhon Tribune:', error);
    return false;
  }
}

/**
 * Synchronise une liste normalisée de matchs (football-data.org / API-Football)
 * dans le cache SQLite de chaque serveur actif.
 */
async function syncNormalizedMatches(normalizedMatches, guilds, preloadedByGuild = null) {
  if (!normalizedMatches.length || !guilds.length) return { created: 0, updated: 0 };

  let created = 0;
  let updated = 0;

  for (const guild of guilds) {
    const existingMatches = preloadedByGuild?.get(guild.id)
      ?? await prisma.match.findMany({ where: { guildId: guild.id } });

    const byExternalId = new Map(
      existingMatches.filter((m) => m.externalId).map((m) => [m.externalId, m])
    );

    for (const incoming of normalizedMatches) {
      if (!incoming?.externalId) continue;
      const matchDate = new Date(incoming.date);
      if (Number.isNaN(matchDate.getTime())) continue;

      const existing = byExternalId.get(incoming.externalId)
        ?? existingMatches.find((m) => isMatchSimilar(m, incoming.opponent, matchDate));

      if (existing) {
        const updates = {};
        if (!existing.externalId) updates.externalId = incoming.externalId;
        if (incoming.opponent && existing.opponent !== incoming.opponent) updates.opponent = incoming.opponent;
        if (existing.isHome !== incoming.isHome) updates.isHome = incoming.isHome;
        if (incoming.competition && existing.competition !== incoming.competition) updates.competition = incoming.competition;
        if (incoming.stadium && existing.stadium !== incoming.stadium) updates.stadium = incoming.stadium;
        if (incoming.opponentLogoUrl && existing.opponentLogoUrl !== incoming.opponentLogoUrl) {
          updates.opponentLogoUrl = incoming.opponentLogoUrl;
        }

        // Ne jamais écraser un match déjà finalisé avec score
        const isAlreadyFinal = existing.status === 'finished' && Boolean(existing.score);
        if (!isAlreadyFinal) {
          if (incoming.status === 'finished') {
            if (existing.status !== 'finished') updates.status = 'finished';
            if (incoming.score && existing.score !== incoming.score) updates.score = incoming.score;
          } else if (incoming.status && existing.status !== incoming.status) {
            updates.status = incoming.status;
          }
          if (incoming.score && existing.score !== incoming.score) updates.score = incoming.score;
        }

        const dateChanged = !existing.dateLocked && Math.abs(new Date(existing.date).getTime() - matchDate.getTime()) > 60000;
        if (dateChanged) {
          updates.date = matchDate;
          if (matchDate.getTime() > Date.now()) {
            Object.assign(updates, {
              notifMorningSent: false,
              notif2hSent: false,
              notif30mSent: false,
              notifKickoffSent: false,
              halftimeSent: false,
              compoPosted: false,
            });
          }
        }

        if (Object.keys(updates).length > 0) {
          const saved = await prisma.match.update({ where: { id: existing.id }, data: updates });
          byExternalId.set(saved.externalId, saved);
          const idx = existingMatches.findIndex((m) => m.id === existing.id);
          if (idx >= 0) existingMatches[idx] = saved;
          updated++;
        }
      } else {
        const finished = incoming.status === 'finished';
        const silence = silenceFlagsForFinishedImport({
          existingStatus: null,
          matchDate,
          finished,
        });
        const saved = await prisma.match.create({
          data: {
            guildId: guild.id,
            externalId: incoming.externalId,
            opponent: incoming.opponent,
            opponentLogoUrl: incoming.opponentLogoUrl || null,
            isHome: incoming.isHome,
            date: matchDate,
            stadium: incoming.stadium || null,
            competition: incoming.competition || 'Ligue 1',
            status: incoming.status || 'scheduled',
            score: incoming.score || null,
            ...(silence || {}),
          },
        });
        existingMatches.push(saved);
        byExternalId.set(saved.externalId, saved);
        created++;
      }
    }
  }

  return { created, updated };
}

/**
 * Synchronise le calendrier et les résultats depuis football-data.org + API-Football (amicaux)
 * par défaut, puis enrichit optionnellement depuis Roazhon Tribune si configuré.
 */
export async function syncMatches(client) {
  try {
    const guilds = await prisma.guild.findMany({ where: { leftAt: null } });
    if (guilds.length === 0) return;

    const normalized = [];

    if (process.env.FOOTBALL_DATA_TOKEN) {
      try {
        const events = await fetchRennesEvents();
        for (const event of events) normalized.push(eventToMatch(event));
      } catch (err) {
        logger.warn(`Synchronisation football-data.org indisponible : ${err.message}`);
      }
    } else {
      logger.info('FOOTBALL_DATA_TOKEN non configuré : synchronisation football-data.org ignorée.');
    }

    if (process.env.FOOTBALL_API_KEY) {
      try {
        const friendlies = await fetchApiFootballFriendlies();
        for (const event of friendlies) normalized.push(afEventToMatch(event));
      } catch (err) {
        logger.warn(`Synchronisation amicaux API-Football indisponible : ${err.message}`);
      }
    }

    if (normalized.length > 0) {
      const { created, updated } = await syncNormalizedMatches(normalized, guilds);
      logger.info(`Calendrier public synchronisé : ${normalized.length} match(s) (${created} créé(s), ${updated} mis à jour).`);
    }

    if (isRoazhonTribuneConfigured()) {
      await syncMatchesFromRoazhon(client).catch((err) => {
        logger.warn(`Enrichissement Roazhon Tribune ignoré : ${err.message}`);
      });
    }

    if (client) {
      await syncWatchParties(client);
    }
  } catch (error) {
    logger.error('Échec de la synchronisation des matchs:', error);
  }
}

export async function syncWatchParties(client) {
  if (!client) return;
  try {
    const guilds = await prisma.guild.findMany({ where: { watchPartyChannelId: { not: null }, leftAt: null } });
    for (const guildConfig of guilds) {
      const discordGuild = await client.guilds?.fetch(guildConfig.id).catch((e) => { logger.warn('Failed to fetch discord guild in watch parties', e.message); return null; });
      if (!discordGuild) continue;

      // Un seul appel API par guild : la collection complète au lieu d'un fetch par événement.
      const scheduledEvents = await discordGuild.scheduledEvents.fetch().catch((e) => { logger.warn('Failed to fetch scheduled events', e.message); return null; });

      const now = new Date();
      const upcoming = await prisma.match.findMany({
        where: {
          guildId: guildConfig.id,
          status: 'scheduled',
          date: { gte: now, lte: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { date: 'asc' },
      });

      for (const match of upcoming) {
        try {
          const name = match.isHome
            ? `Stade Rennais - ${match.opponent}`
            : `${match.opponent} - Stade Rennais`;
          const description = match.competition
            ? `${match.competition} — ${match.stadium || 'Roazhon Park'}`
            : `${match.stadium || 'Roazhon Park'}`;

          if (match.discordEventId) {
            const existingEvent = scheduledEvents?.get(match.discordEventId) ?? null;
            if (existingEvent && !existingEvent.isCanceled()) {
              if (existingEvent.name !== name || existingEvent.scheduledStartTimestamp !== match.date.getTime()) {
                await existingEvent.edit({
                  name,
                  scheduledStartTime: match.date,
                  entityMetadata: { location: match.stadium || 'Roazhon Park' },
                  description,
                });
              }
              continue;
            }
          }

          const created = await discordGuild.scheduledEvents.create({
            name,
            scheduledStartTime: match.date,
            entityType: GuildScheduledEventEntityType.External,
            entityMetadata: { location: match.stadium || 'Roazhon Park' },
            description,
            reason: 'Watch Party automatique — synchronisation calendrier SRFC',
          });

          await prisma.match.update({
            where: { id: match.id },
            data: { discordEventId: created.id },
          });
        } catch (err) {
          logger.warn(`Watch Party impossible pour ${match.opponent} sur ${guildConfig.id}: ${err.message}`);
        }
      }

      const finishedOrCancelled = await prisma.match.findMany({
        where: {
          guildId: guildConfig.id,
          discordEventId: { not: null },
          status: { in: ['finished'] },
        },
      });

      for (const match of finishedOrCancelled) {
        const existingEvent = scheduledEvents?.get(match.discordEventId) ?? null;
        if (existingEvent && !existingEvent.isCanceled()) {
          await existingEvent.delete().catch(() => {});
        }
        await prisma.match.update({
          where: { id: match.id },
          data: { discordEventId: null },
        }).catch((e) => logger.error('Failed to clear discordEventId in DB', e));
      }
    }
  } catch (error) {
    logger.error('Échec de la synchronisation des Watch Parties:', error);
  }
}
