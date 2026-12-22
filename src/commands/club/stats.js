import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import prisma from '../../database/client.js';
import { cardEmbed, errorEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { fetchCompetitionScorers, RENNES_TEAM_ID } from '../../utils/footballApi.js';

export const name = 'stats';
export const description = 'Consulter les statistiques de la saison du club (MVP, Buteurs, Passeurs)';

export async function buildMvpRanking(guildId) {
  const players = await prisma.player.findMany({
    where: { guildId, mvpCount: { gt: 0 } },
    orderBy: [{ mvpCount: 'desc' }, { name: 'asc' }],
  });

  if (!players.length) {
    return '*Aucun Homme du match enregistré pour le moment sur ce serveur.*';
  }

  return players
    .map((p, i) => `${['🥇', '🥈', '🥉'][i] || '◽'} **${p.name}** — **${p.mvpCount}** trophée(s)`)
    .join('\n');
}

export async function buildScorerRanking(guildId) {
  try {
    const data = await fetchCompetitionScorers('FL1', 50);
    const scorers = data.scorers || [];

    if (scorers.length === 0) {
      return '*Aucun buteur enregistré pour le moment dans la compétition.*';
    }

    const topScorers = scorers.slice(0, 10);
    let ranking = topScorers.map((s, i) => {
      const medal = ['🥇', '🥈', '🥉'][i] || '◽';
      const team = s.team.shortName || s.team.name;
      const isRennes = String(s.team.id) === String(RENNES_TEAM_ID) || s.team.name.includes('Rennes');
      const rennesTag = isRennes ? ' 🔴⚫' : '';
      const penStr = s.penalties ? ` (${s.penalties} pen.)` : '';
      return `${medal} **${s.player.name}** (*${team}*)${rennesTag} — **${s.goals}** but(s)${penStr}`;
    }).join('\n');

    const rennesOthers = scorers
      .slice(10)
      .filter((s) => String(s.team.id) === String(RENNES_TEAM_ID) || s.team.name.includes('Rennes'));

    if (rennesOthers.length > 0) {
      ranking += '\n\n**🔴⚫ Autres buteurs du Stade Rennais :**\n' +
        rennesOthers.map((s) => `◽ **${s.player.name}** — **${s.goals}** but(s)`).join('\n');
    }

    return ranking;
  } catch (err) {
    logger.warn('Buteurs football-data indisponibles :', err.message);
    return '*Classement des buteurs indisponible. Aucun repli local n’est affiché.*';
  }
}

export async function buildAssistRanking(guildId) {
  try {
    const data = await fetchCompetitionScorers('FL1', 50);
    const scorers = data.scorers || [];

    const passers = scorers
      .filter((s) => (s.assists || 0) > 0)
      .sort((a, b) => b.assists - a.assists || b.goals - a.goals);

    if (passers.length === 0) {
      return '*Aucune passe décisive enregistrée pour le moment dans la compétition.*';
    }

    const topPassers = passers.slice(0, 10);
    let ranking = topPassers.map((s, i) => {
      const medal = ['🥇', '🥈', '🥉'][i] || '◽';
      const team = s.team.shortName || s.team.name;
      const isRennes = String(s.team.id) === String(RENNES_TEAM_ID) || s.team.name.includes('Rennes');
      const rennesTag = isRennes ? ' 🔴⚫' : '';
      const goalsStr = s.goals ? ` • ${s.goals} but(s)` : '';
      return `${medal} **${s.player.name}** (*${team}*)${rennesTag} — **${s.assists}** passe(s)${goalsStr}`;
    }).join('\n');

    const rennesPassersOthers = passers
      .slice(10)
      .filter((s) => String(s.team.id) === String(RENNES_TEAM_ID) || s.team.name.includes('Rennes'));

    if (rennesPassersOthers.length > 0) {
      ranking += '\n\n**🔴⚫ Autres passeurs du Stade Rennais :**\n' +
        rennesPassersOthers.map((s) => `◽ **${s.player.name}** — **${s.assists}** passe(s)`).join('\n');
    }

    return ranking;
  } catch (err) {
    logger.warn('Passeurs football-data indisponibles :', err.message);
    return '*Classement des passeurs indisponible. Aucun repli local n’est affiché.*';
  }
}

export function createStatsSelectMenu(selectedCategory = 'stats-mvp') {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('stats-select')
      .setPlaceholder('Choisis une catégorie de statistiques')
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('Palmarès MVP')
          .setDescription('Les Hommes du Match de la saison')
          .setValue('stats-mvp')
          .setEmoji('🏆')
          .setDefault(selectedCategory === 'stats-mvp'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Classement des Buteurs')
          .setDescription('Les meilleurs buteurs (Ligue 1 & Stade Rennais)')
          .setValue('stats-scorers')
          .setEmoji('⚽')
          .setDefault(selectedCategory === 'stats-scorers'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Classement des Passeurs')
          .setDescription('Les meilleurs passeurs décisifs (Ligue 1 & Stade Rennais)')
          .setValue('stats-assists')
          .setEmoji('🎯')
          .setDefault(selectedCategory === 'stats-assists'),
      )
  );
}

export async function execute(message) {
  try {
    const mvpRanking = await buildMvpRanking(message.guildId);
    const embed = cardEmbed('🏆 Palmarès Homme du Match', mvpRanking);
    const row = createStatsSelectMenu('stats-mvp');

    await message.reply({ embeds: [embed], components: [row] });
  } catch (error) {
    logger.error('Erreur stats:', error);
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de récupérer les statistiques.')] }).catch(() => {});
  }
}
