import { EmbedBuilder } from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { COLORS } from '../../utils/embeds.js';
import { BRAND } from '../../utils/brand.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { fetchFootball, RENNES_TEAM_ID } from '../../utils/footballApi.js';
import { fetchApiFootball, afEventStatus, afEventScore } from '../../utils/apiFootball.js';
import { matchLabel, isSameParisDay, parisParts, eventScore, eventStatus, syncMatchesFromRoazhon } from './matchSync.js';
import { finalizeMatch } from './predictionScoring.js';
import { fetchLineupFootballData, fetchLineupApiFootball } from '../players/lineupResolver.js';
import { isRoazhonTribuneConfigured, getRoazhonMatches, ensureLocalMatchFromRoazhon } from '../../utils/roazhonTribuneApi.js';

export async function getTextChannel(client, guildId, channelId) {
  if (!channelId || !client?.guilds) return null;
  const guild = await client.guilds.fetch(guildId).catch((e) => { logger.warn('Failed to fetch guild in livePolling', e.message); return null; });
  if (!guild) return null;
  const channel = await guild.channels.fetch(channelId).catch((e) => { logger.warn('Failed to fetch channel in livePolling', e.message); return null; });
  return channel?.isTextBased?.() ? channel : null;
}

export async function sendMatchMessage(client, guild, payload) {
  const targetChannelId = guild.matchDayChannelId || guild.newsChannelId;
  const channel = await getTextChannel(client, guild.id, targetChannelId);
  if (!channel) return false;
  const body = payload?.embeds?.length && !payload.files
    ? { ...payload, ...withCanva(payload.embeds[0], 'matchday') }
    : payload;
  await channel.send(body);
  return true;
}

export async function markAndSend(match, field, client, guild, payload) {
  const claimed = await prisma.match.updateMany({
    where: { id: match.id, [field]: false },
    data: { [field]: true },
  });
  if (!claimed.count) return false;
  try {
    const sent = await sendMatchMessage(client, guild, payload);
    if (!sent) throw new Error('Salon Jour de Match introuvable ou non configuré.');
    return true;
  } catch (error) {
    await prisma.match.update({ where: { id: match.id }, data: { [field]: false } }).catch((e) => logger.error('Failed to rollback match', e));
    throw error;
  }
}

export function notificationEmbed(title, description, color = COLORS.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: BRAND.footer });
}

export async function publishScheduledNotifications(match, guild, client, now) {
  const kickoff = new Date(match.date);
  const remaining = kickoff.getTime() - now.getTime();

  if (remaining > 0 && isSameParisDay(kickoff, now) && Number(parisParts(now).hour) >= 7) {
    await markAndSend(match, 'notifMorningSent', client, guild, {
      embeds: [notificationEmbed('🔴 Jour de match !',
        `Aujourd’hui, les Rouges affrontent **${match.opponent}** ${match.isHome ? 'au Roazhon Park' : 'à l’extérieur'} !\n\n` +
        `🕘 Coup d’envoi : <t:${Math.floor(kickoff.getTime() / 1000)}:t>\n` +
        `🔮 Ton prono avant le coup d’envoi : \`/prono\``)],
    });
  }

  if (remaining > 30 * 60 * 1000 && remaining <= 2 * 60 * 60 * 1000) {
    await markAndSend(match, 'notif2hSent', client, guild, {
      embeds: [notificationEmbed('⏰ Plus que 2 heures',
        `**${matchLabel(match)}** approche !\n\nC’est le moment de poser ton score avec \`/prono\`. 🔮`)],
    });
  }

  if (remaining > 0 && remaining <= 30 * 60 * 1000) {
    await markAndSend(match, 'notif30mSent', client, guild, {
      embeds: [notificationEmbed('🚨 30 minutes avant le match',
        `**${matchLabel(match)}** démarre dans 30 minutes.\n\nDernière ligne droite pour les pronos, après le coup d’envoi c’est fermé !`)],
    });
  }
}

export async function publishLineup(match, guild, client) {
  if (!match.externalId || match.compoPosted) return;
  try {
    // Délègue le fetch au resolver (support officiel + amicaux af-)
    let lineup = null;
    if (match.externalId.startsWith('af-')) {
      lineup = await fetchLineupApiFootball(match);
    } else {
      lineup = await fetchLineupFootballData(match);
    }
    if (!lineup?.starters?.length) return;

    const embed = notificationEmbed('📋 Composition officielle',
      `**${matchLabel(match)}**\n\n` +
      `**XI de départ**\n${lineup.starters.map((name) => `• ${name}`).join('\n')}\n\n` +
      `**Banc**\n${lineup.bench.length ? lineup.bench.map((name) => `• ${name}`).join('\n') : 'Non communiqué'}`);
    const channel = await getTextChannel(client, guild.id, guild.compoChannelId || guild.matchDayChannelId);
    if (!channel) return;
    await channel.send({ embeds: [embed] });
    await prisma.match.update({ where: { id: match.id }, data: { compoPosted: true, lineupSnapshot: JSON.stringify(lineup) } });
    // garde en mémoire pour le vote MVP qui peut s'ouvrir peu après
    match.lineupSnapshot = JSON.stringify(lineup);
    if (guild.compoChannelId && guild.compoChannelId !== guild.matchDayChannelId) {
      await sendMatchMessage(client, guild, { content: `📋 La compo officielle est disponible dans <#${guild.compoChannelId}> !` });
    }
  } catch (error) {
    logger.warn(`Composition indisponible pour ${match.externalId}: ${error.message}`);
  }
}

export async function publishGoals(match, guild, client) {
  if (!match.externalId) return;
  try {
    const data = await fetchFootball(`/matches/${match.externalId}`);
    const event = data.match || data;
    const goals = event.goals || [];
    for (const incident of goals) {
      const scoredByHome = String(incident.team?.id) === String(event.homeTeam?.id);
      const scoredByRennes = scoredByHome === match.isHome;
      const teamId = incident.team?.id || (scoredByRennes ? RENNES_TEAM_ID : 'opponent');
      const externalId = String(incident.id || `${incident.minute || '?'}-${teamId}-${incident.scorer?.id || incident.scorer?.name || 'goal'}`);
      const created = await prisma.matchIncident.create({
        data: {
          matchId: match.id,
          externalId,
          type: 'goal',
          minute: incident.minute || null,
          playerName: incident.scorer?.name || null,
          isHome: scoredByHome,
        },
      }).catch((error) => error.code === 'P2002' ? null : Promise.reject(error));
      if (!created) continue;

      // Tenir à jour le compteur buts du joueur s'il fait partie de l'effectif seedé
      if (scoredByRennes && incident.scorer?.name) {
        await prisma.player.update({
          where: { name_guildId: { name: incident.scorer.name, guildId: guild.id } },
          data: { goals: { increment: 1 } },
        }).catch(() => {
          // Joueur non trouvé dans l'effectif (but CSC, remplaçant non seedé) — on ignore
        });
      }

      const scorer = incident.scorer?.name || 'But';
      const team = scoredByRennes ? 'Stade Rennais' : match.opponent;
      const score = eventScore(event) || 'en cours';
      await sendMatchMessage(client, guild, {
        embeds: [notificationEmbed('⚽ BUUUUUT !', `**${team}** — ${scorer} (${incident.minute || '?'}’)\n\nScore : **${matchLabel(match, score)}**`, COLORS.success)],
      });
    }
  } catch (error) {
    logger.warn(`Événements live indisponibles pour ${match.externalId}: ${error.message}`);
  }
}

export async function pollApiFootballMatch(match, guild, client, now) {
  if (!process.env.FOOTBALL_API_KEY) return;
  const fixtureId = match.externalId.slice(3);
  try {
    const data = await fetchApiFootball(`/fixtures?id=${fixtureId}`);
    const event = data.response?.[0];
    if (!event) return;
    const status = afEventStatus(event);
    const score = afEventScore(event);
    await prisma.match.update({ where: { id: match.id }, data: { status } });
    if ((status === 'live' || status === 'halftime') && !match.notifKickoffSent) {
      await markAndSend(match, 'notifKickoffSent', client, guild, {
        embeds: [notificationEmbed('🔥 COUP D\'ENVOI !',
          `C'est parti pour **${matchLabel(match)}** !\n\n🔒 Les pronostics sont maintenant fermés. Allez Rennes !`)],
      });
    }
    if (status === 'halftime') {
      await markAndSend(match, 'halftimeSent', client, guild, {
        embeds: [notificationEmbed('⏸️ MI-TEMPS', `À la pause : **${matchLabel(match, score || '0-0')}**`)],
      });
    }
    if (status === 'finished' && score) await finalizeMatch(match, guild, client, score);
  } catch (error) {
    logger.warn(`Suivi live API-Football indisponible pour ${fixtureId}: ${error.message}`);
  }
}

export async function processMatch(match, guild, client, now) {
  await publishScheduledNotifications(match, guild, client, now);
  if (match.status === 'finished' && match.score) {
    await finalizeMatch(match, guild, client, match.score);
    return;
  }

  const timeUntilKickoff = new Date(match.date).getTime() - now.getTime();
  const inLineupWindow = timeUntilKickoff <= 90 * 60 * 1000 && timeUntilKickoff >= -3 * 60 * 60 * 1000;

  // Phase B: live polling for API-Football friendlies (no compo/buts en v1)
  if (match.externalId?.startsWith('af-')) {
    if (timeUntilKickoff > 10 * 60 * 1000 || timeUntilKickoff < -3 * 60 * 60 * 1000) return;
    await pollApiFootballMatch(match, guild, client, now);
    return;
  }

  // Ligue Europa (calendrier statique uel-) : notifications uniquement, pas de
  // suivi live — football-data.org (offre gratuite) ne couvre pas l'UEL.
  // Le score se finalise à la main via /resultat.
  if (match.externalId?.startsWith('uel-')) return;

  // Suivi live football-data.org : compo, buts, mi-temps et score final.
  if (!isFootballDataMatchId(match.externalId)) return;
  if (inLineupWindow) await publishLineup(match, guild, client);
  if (timeUntilKickoff > 10 * 60 * 1000 || timeUntilKickoff < -3 * 60 * 60 * 1000) return;
  try {
    const data = await fetchFootball(`/matches/${match.externalId}`);
    const event = data.match || data;
    if (!event) return;
    const status = eventStatus(event);
    const score = eventScore(event);
    if (status !== 'finished') {
      await prisma.match.update({ where: { id: match.id }, data: { status } });
    }
    if ((status === 'live' || status === 'halftime') && !match.notifKickoffSent) {
      await markAndSend(match, 'notifKickoffSent', client, guild, {
        embeds: [notificationEmbed('🔥 COUP D’ENVOI !', `C’est parti pour **${matchLabel(match)}** !\n\n🔒 Les pronostics sont maintenant fermés. Allez Rennes !`)],
      });
    }
    if (status === 'live' || status === 'halftime') await publishGoals(match, guild, client);
    if (status === 'halftime') {
      await markAndSend(match, 'halftimeSent', client, guild, {
        embeds: [notificationEmbed('⏸️ MI-TEMPS', `À la pause : **${matchLabel(match, score || '0-0')}**`)],
      });
    }
    if (status === 'finished' && score) {
      await finalizeMatch(match, guild, client, score);
    }
  } catch (error) {
    logger.warn(`Suivi live indisponible pour ${match.externalId}: ${error.message}`);
  }
}

/** Exécuté toutes les cinq minutes : notifications, live et résultats. */
export function isFootballDataMatchId(externalId) {
  return typeof externalId === 'string' && /^[0-9]+$/.test(externalId);
}

export async function checkMatchDayNotifications(client) {
  try {
    const now = new Date();
    if (isRoazhonTribuneConfigured()) {
      await syncMatchesFromRoazhon(client).catch((error) => {
        logger.warn(`Rafraîchissement calendrier Roazhon Tribune : ${error.message}`);
      });
    }
    const guilds = await prisma.guild.findMany({ where: { matchDayChannelId: { not: null }, leftAt: null } });
    if (guilds.length === 0) return;

    const guildIds = guilds.map((g) => g.id);
    const windowStart = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + 30 * 60 * 60 * 1000);

    const relevantMatches = await prisma.match.findMany({
      where: {
        guildId: { in: guildIds },
        date: { gte: windowStart, lte: windowEnd },
        OR: [
          { status: { not: 'finished' } },
          { fullTimeSent: false },
          { predictionResultsSent: false },
        ],
      },
      orderBy: { date: 'asc' },
    });

    const matchesByGuild = new Map(guildIds.map((id) => [id, []]));
    for (const match of relevantMatches) matchesByGuild.get(match.guildId)?.push(match);

    for (const guild of guilds) {
      const guildMatches = matchesByGuild.get(guild.id) ?? [];
      for (const match of guildMatches) await processMatch(match, guild, client, now);
    }
  } catch (error) {
    logger.error('Erreur du cycle notifications match:', error);
  }
}

/**
 * Vérification quotidienne : demande si un match a lieu aujourd'hui et active la chaîne de messages.
 * Exécuté chaque matin à 08h00 (cron) et au démarrage du bot.
 */
export async function checkDailyMatchDay(client) {
  try {
    const now = new Date();
    logger.info('[Jour de Match] Vérification quotidienne du calendrier...');

    const guilds = await prisma.guild.findMany({ where: { leftAt: null } });
    if (guilds.length === 0) return { hasMatch: false, count: 0 };

    // 1. Tente d'interroger directement Roazhon Tribune (source de vérité unique)
    let rtData = null;
    if (isRoazhonTribuneConfigured()) {
      rtData = await getRoazhonMatches({ upcoming: true }).catch((e) => {
        logger.warn('[Jour de Match] Appel Roazhon Tribune non bloquant :', e.message);
        return null;
      });
    }

    if (rtData) {
      const todayMatchRt = rtData.today_match;
      const nextMatchRt = rtData.next_match;
      const hasMatchToday = Boolean(rtData.has_match_today && todayMatchRt && todayMatchRt.status !== 'finished');

      if (hasMatchToday) {
        const kickoff = new Date(todayMatchRt.match_date);
        const timeStr = kickoff.toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Europe/Paris',
        });
        logger.info(`🔴 [Jour de Match] Match aujourd'hui (source Roazhon Tribune) : ${matchLabel(todayMatchRt)} (${todayMatchRt.competition || 'Ligue 1'}) à ${timeStr} !`);

        for (const guild of guilds) {
          const localMatch = await ensureLocalMatchFromRoazhon(guild.id, todayMatchRt);
          if (localMatch) {
            await processMatch(localMatch, guild, client, now);
          }
        }
      } else {
        const nextInfo = nextMatchRt
          ? `${matchLabel(nextMatchRt)} le ${new Date(nextMatchRt.match_date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })}`
          : 'aucun match programmé';
        for (const guild of guilds) {
          logger.info(`ℹ️ [Jour de Match] Aucun match aujourd'hui pour guild ${guild.id}. Prochain match : ${nextInfo}.`);
        }
      }

      await checkMatchDayNotifications(client);
      return { hasMatch: hasMatchToday, count: hasMatchToday ? guilds.length : 0 };
    }

    // Repli local si Roazhon Tribune est temporairement inaccessible
    let todayMatchesCount = 0;
    for (const guild of guilds) {
      const allUpcoming = await prisma.match.findMany({
        where: {
          guildId: guild.id,
          status: { not: 'finished' },
          score: null,
        },
        orderBy: { date: 'asc' },
      });

      const todayMatch = allUpcoming.find((m) => {
        const matchDate = new Date(m.date);
        const isToday = isSameParisDay(matchDate, now);
        const hoursSinceKickoff = (now.getTime() - matchDate.getTime()) / (3600 * 1000);
        return isToday && hoursSinceKickoff < 3;
      });

      if (todayMatch) {
        todayMatchesCount++;
        const kickoff = new Date(todayMatch.date);
        const timeStr = kickoff.toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Europe/Paris',
        });
        logger.info(`🔴 [Jour de Match] Match aujourd'hui (repli local) pour guild ${guild.id} : ${matchLabel(todayMatch)} (${todayMatch.competition || 'Ligue 1'}) à ${timeStr} !`);
        await processMatch(todayMatch, guild, client, now);
      } else {
        const next = allUpcoming.find((m) => new Date(m.date).getTime() > now.getTime())
          ?? await prisma.match.findFirst({
            where: {
              guildId: guild.id,
              date: { gt: now },
              status: { not: 'finished' },
            },
            orderBy: { date: 'asc' },
          });

        const nextInfo = next
          ? `${matchLabel(next)} le ${new Date(next.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })}`
          : 'aucun match programmé';
        logger.info(`ℹ️ [Jour de Match] Aucun match aujourd'hui pour guild ${guild.id}. Prochain match : ${nextInfo}.`);
      }
    }

    await checkMatchDayNotifications(client);
    return { hasMatch: todayMatchesCount > 0, count: todayMatchesCount };
  } catch (error) {
    logger.error('Erreur lors du check quotidien Jour de Match :', error);
    return { hasMatch: false, error: error.message };
  }
}

