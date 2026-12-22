import prisma from '../../database/client.js';
import { fetchFootball, RENNES_TEAM_ID } from '../../utils/footballApi.js';
import { logger } from '../../utils/logger.js';
import { cardEmbed } from '../../utils/embeds.js';
import { getRoazhonMatches, ensureLocalMatchFromRoazhon, isRoazhonTribuneConfigured } from '../../utils/roazhonTribuneApi.js';

const SCOUTING_COOLDOWN_MS = 30_000;
const scoutingCooldowns = new Map();

export const name = 'scouting';
export const description = 'Analyse du prochain adversaire : forme récente et historique des confrontations';

function formEmoji(result, isHome) {
  const isWin = (isHome && result.home > result.away) || (!isHome && result.away > result.home);
  const isDraw = result.home === result.away;
  if (isWin) return '🟢';
  if (isDraw) return '🟡';
  return '🔴';
}

function formatMatch(event) {
  const home = event.homeTeam?.name || '?';
  const away = event.awayTeam?.name || '?';
  const homeScore = event.score?.fullTime?.home ?? event.score?.regularTime?.home ?? '?';
  const awayScore = event.score?.fullTime?.away ?? event.score?.regularTime?.away ?? '?';
  const date = new Date(event.utcDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `${date}  ${home} ${homeScore} - ${awayScore} ${away}`;
}

export async function execute(message) {
  const userId = message.author.id;
  const last = scoutingCooldowns.get(userId) || 0;
  const remaining = SCOUTING_COOLDOWN_MS - (Date.now() - last);
  if (remaining > 0) {
    const waitSec = Math.ceil(remaining / 1000);
    await message.reply({ content: `⏳ Patience ! Réessaye dans **${waitSec}s** (cooldown scouting 30s).` }).catch(() => {});
    return;
  }
  scoutingCooldowns.set(userId, Date.now());
  if (scoutingCooldowns.size > 500) {
    const cutoff = Date.now() - SCOUTING_COOLDOWN_MS * 2;
    for (const [k, v] of scoutingCooldowns) if (v < cutoff) scoutingCooldowns.delete(k);
  }

  try {
    let match = null;
    if (isRoazhonTribuneConfigured()) {
      const rtData = await getRoazhonMatches({ upcoming: true }).catch(() => null);
      const targetRt = (rtData?.has_match_today && rtData.today_match && rtData.today_match.status !== 'finished')
        ? rtData.today_match
        : rtData?.next_match;
      if (targetRt) {
        match = await ensureLocalMatchFromRoazhon(message.guildId, targetRt);
      }
    }

    if (!match) {
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
      match = await prisma.match.findFirst({
        where: {
          guildId: message.guildId,
          status: 'scheduled',
          date: { gte: twelveHoursAgo },
        },
        orderBy: { date: 'asc' },
      });
    }

    if (!match) {
      await message.reply({ content: '❌ Aucun match à venir planifié pour le moment.' });
      return;
    }

    let opponentId = null;
    if (match.externalId && !String(match.externalId).startsWith('af-')) {
      try {
        const eventData = await fetchFootball(`/matches/${match.externalId}`);
        const event = eventData.match || eventData;
        const opponentTeam = String(event.homeTeam?.id) === String(RENNES_TEAM_ID) ? event.awayTeam : event.homeTeam;
        opponentId = opponentTeam?.id;
      } catch {
        logger.warn(`Impossible de récupérer l'event ${match.externalId} pour le scouting.`);
      }
    }

    let formLines = match.externalId ? '*Données non disponibles.*' : '*Match non officiel ou données API indisponibles.*';
    if (opponentId) {
      try {
        const formData = await fetchFootball(`/teams/${opponentId}/matches?status=FINISHED`);
        const matches = (formData.matches || [])
          .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate))
          .slice(0, 5);

        if (matches.length > 0) {
          formLines = matches
            .map((evt) => {
              const isHome = String(evt.homeTeam?.id) === String(opponentId);
              const result = {
                home: evt.score?.fullTime?.home ?? evt.score?.regularTime?.home ?? 0,
                away: evt.score?.fullTime?.away ?? evt.score?.regularTime?.away ?? 0,
              };
              return `${formEmoji(result, isHome)} ${formatMatch(evt)}`;
            })
            .join('\n');
        }
      } catch (err) {
        logger.warn('Erreur récupération forme adversaire:', err.message);
      }
    }

    let h2hLines = match.externalId ? '*Données non disponibles.*' : '*Match non officiel ou données API indisponibles.*';
    if (match.externalId && !String(match.externalId).startsWith('af-')) {
      try {
        const h2hData = await fetchFootball(`/matches/${match.externalId}/head2head?limit=10`);
        const h2hMatches = (h2hData.matches || [])
          .filter((evt) => evt.status === 'FINISHED')
          .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate))
          .slice(0, 5);

        if (h2hMatches.length > 0) {
          h2hLines = h2hMatches
            .map((evt) => {
              const isRennesHome = String(evt.homeTeam?.id) === String(RENNES_TEAM_ID);
              const result = {
                home: evt.score?.fullTime?.home ?? evt.score?.regularTime?.home ?? 0,
                away: evt.score?.fullTime?.away ?? evt.score?.regularTime?.away ?? 0,
              };
              const indicator = isRennesHome
                ? (result.home > result.away ? '🟢' : result.home === result.away ? '🟡' : '🔴')
                : (result.away > result.home ? '🟢' : result.home === result.away ? '🟡' : '🔴');
              return `${indicator} ${formatMatch(evt)}`;
            })
            .join('\n');
        }
      } catch (err) {
        logger.warn('Erreur récupération H2H:', err.message);
      }
    }

    const dateStr = new Date(match.date).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
      timeZone: 'Europe/Paris',
    });

    const embed = cardEmbed(
      `🔍 Scouting — ${match.opponent}`,
      `**${match.competition || 'Championnat'}**\n` +
      `${match.isHome ? '🏟️ Domicile' : '✈️ Extérieur'} — ${match.stadium || 'Stade inconnu'}\n` +
      `📅 ${dateStr}`
    )
      .addFields(
        { name: '📊 Forme récente (5 derniers matchs)', value: formLines, inline: false },
        { name: '⚔️ Dernières confrontations', value: h2hLines, inline: false },
      )
      .setTimestamp()
      .setFooter({ text: '🔴 Stade Rennais F.C. • Scouting' });

    if (match.opponentLogoUrl) {
      embed.setThumbnail(match.opponentLogoUrl);
    }

    await message.reply({ embeds: [embed] });
  } catch (error) {
    logger.error('Erreur scouting:', error);
    await message.reply({ content: '❌ Impossible de générer le rapport de scouting.' }).catch(() => {});
  }
}
