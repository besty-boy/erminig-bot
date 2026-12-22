import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { COLORS } from '../../utils/embeds.js';
import { matchLabel, parseScore } from './matchSync.js';
import { markAndSend, notificationEmbed } from './livePolling.js';

/** Attribue les points sans les réattribuer : le résultat est recalculé uniquement pour ce match. */
export async function calculatePredictionPoints(matchId, finalScore, client) {
  const actual = parseScore(finalScore);
  if (!actual) throw new Error(`Score final invalide : ${finalScore}`);
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new Error(`Match ${matchId} introuvable`);
  const predictions = await prisma.prediction.findMany({ where: { matchId } });
  const rennes = match.isHome ? actual.home : actual.away;
  const opponent = match.isHome ? actual.away : actual.home;
  const outcome = Math.sign(rennes - opponent);
  await prisma.$transaction(predictions.map((prediction) => {
    const exact = prediction.predictedRennes === rennes && prediction.predictedOpponent === opponent;
    const correctOutcome = Math.sign(prediction.predictedRennes - prediction.predictedOpponent) === outcome;
    return prisma.prediction.update({ where: { id: prediction.id }, data: { pointsEarned: exact ? 3 : correctOutcome ? 1 : 0 } });
  }));
  if (client) await updatePronoLeaderRole(match.guildId, client);
}

export async function updatePronoLeaderRole(guildId, client) {
  const config = await prisma.guild.findUnique({ where: { id: guildId }, select: { pronoRoleId: true } });
  if (!config?.pronoRoleId) return;
  const guild = await client.guilds.fetch(guildId).catch((e) => { logger.warn('Failed to fetch guild for prono role', e.message); return null; });
  const role = guild && await guild.roles.fetch(config.pronoRoleId).catch((e) => { logger.warn('Failed to fetch prono role', e.message); return null; });
  if (!guild || !role) return;
  // Une seule requête sur predictions (au lieu de user + include predictions) : agrégation en mémoire
  const predictions = await prisma.prediction.findMany({
    where: { pointsEarned: { not: null }, match: { guildId } },
    select: { userId: true, pointsEarned: true },
  });
  if (!predictions.length) return;
  const byUser = new Map();
  for (const p of predictions) {
    const entry = byUser.get(p.userId) || { points: 0, exacts: 0 };
    entry.points += p.pointsEarned;
    if (p.pointsEarned === 3) entry.exacts += 1;
    byUser.set(p.userId, entry);
  }
  // Besoin du discordId : un seul fetch users pour les IDs concernés
  const userIds = [...byUser.keys()];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, discordId: true } });
  const discordByUserId = new Map(users.map((u) => [u.id, u.discordId]));
  const leaderboard = [...byUser.entries()].map(([userId, stats]) => ({
    id: discordByUserId.get(userId),
    points: stats.points,
    exacts: stats.exacts,
  })).filter((u) => u.id && u.points > 0).sort((a, b) => b.points - a.points || b.exacts - a.exacts);
  if (!leaderboard.length) return;
  await guild.members.fetch().catch((e) => logger.warn('Failed to fetch members for prono role', e.message));
  await Promise.all([...role.members.values()].filter((member) => member.id !== leaderboard[0].id)
    .map((member) => member.roles.remove(role).catch((e) => logger.warn(`Failed to remove role from ${member.id}`, e.message))));
  const winner = await guild.members.fetch(leaderboard[0].id).catch((e) => { logger.warn('Failed to fetch winner for prono role', e.message); return null; });
  if (winner && !winner.roles.cache.has(role.id)) await winner.roles.add(role).catch((e) => logger.warn('Failed to add prono role to winner', e.message));
}

export async function announcePredictionResults(match, guild, client) {
  const predictions = await prisma.prediction.findMany({ where: { matchId: match.id }, include: { user: true }, orderBy: { pointsEarned: 'desc' } });
  const exacts = predictions.filter((prediction) => prediction.pointsEarned === 3);
  const outcomes = predictions.filter((prediction) => prediction.pointsEarned === 1);
  const winnerLine = exacts.length
    ? `🏆 **Score exact :** ${exacts.map((prediction) => `<@${prediction.user.discordId}>`).join(', ')}`
    : '🏆 **Score exact :** personne cette fois.';
  const outcomeLine = outcomes.length
    ? `✅ **Bon résultat :** ${outcomes.map((prediction) => `<@${prediction.user.discordId}>`).join(', ')}`
    : '';
  await markAndSend(match, 'predictionResultsSent', client, guild, {
    embeds: [notificationEmbed('🔮 Résultats des pronostics',
      `**${matchLabel(match)}**\n\n${winnerLine}${outcomeLine ? `\n${outcomeLine}` : ''}\n\n` +
      `${predictions.length} pronostic(s) enregistré(s). 3 pts pour le score exact, 1 pt pour le bon résultat.`)],
  });
}

export async function finalizeMatch(match, guild, client, finalScore) {
  await prisma.match.update({ where: { id: match.id }, data: { score: finalScore, status: 'finished', finishedAt: new Date() } });
  const updated = { ...match, score: finalScore, status: 'finished' };
  await markAndSend(updated, 'fullTimeSent', client, guild, {
    embeds: [notificationEmbed('🏁 FIN DU MATCH', `Score final : **${matchLabel(updated)}**\n\nMerci d’avoir vibré avec les Rouges ! 🔴⚫`)],
  });
  await calculatePredictionPoints(match.id, finalScore, client);
  await announcePredictionResults(updated, guild, client);
}
