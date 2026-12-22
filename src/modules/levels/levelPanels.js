import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  AttachmentBuilder,
} from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { ensureUser } from '../../utils/ensureUser.js';
import { cardEmbed, COLORS } from '../../utils/embeds.js';
import { getXpForLevel, getXpInCurrentLevel, getRankForLevel, getNextRank } from './constants.js';
import { generateRankCardImage } from '../../utils/imageGenerator.js';

/**
 * Format minutes into a readable duration string (e.g. "2h 35min").
 */
function formatVoiceTime(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

/**
 * Generate and send the rank card for a user (ephemeral reply).
 */
export async function sendRankCard(interaction, forcedUser = null, ephemeral = true) {
  try {
    // If deferred/replied elsewhere, check that. Otherwise defer check.
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral });
    }

    const targetUser = forcedUser || interaction.user;

    // Get or create user record
    const user = await ensureUser(targetUser.id, interaction.guildId);

    const xpForNext = getXpForLevel(user.level);
    const xpInLevel = getXpInCurrentLevel(user.xp);
    const percentage = Math.min(100, Math.floor((xpInLevel / xpForNext) * 100));

    // Build premium progress bar (15 characters wide)
    const barLength = 15;
    const filled = Math.round((xpInLevel / xpForNext) * barLength);
    const empty = barLength - filled;
    const progressBar = '▰'.repeat(filled) + '▱'.repeat(empty);

    // Calculate rank position
    const higherCount = await prisma.user.count({
      where: {
        guildId: interaction.guildId,
        xp: { gt: user.xp },
      },
    });
    const rank = higherCount + 1;

    // Get current and next rank
    const currentRank = getRankForLevel(user.level);
    const nextRank = getNextRank(user.level);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('view-leaderboard')
        .setLabel('Classement')
        .setEmoji('🏆')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('view-ranks')
        .setLabel('Divisions')
        .setEmoji('🏟️')
        .setStyle(ButtonStyle.Secondary)
    );

    // Generate graphics rank card
    const cardBuffer = await generateRankCardImage({
      username: targetUser.displayName,
      avatarUrl: targetUser.displayAvatarURL({ extension: 'png', size: 256 }),
      level: user.level,
      standing: rank,
      totalXp: user.xp,
      xpInLevel,
      xpForNext,
      divisionName: currentRank.name,
      divisionEmoji: currentRank.emoji,
      messageCount: user.messageCount || 0,
      voiceMinutes: user.totalVoiceMinutes || 0,
      reactionCount: user.reactionCount || 0,
    });

    const attachment = new AttachmentBuilder(cardBuffer, { name: 'profile-card.png' });

    await interaction.editReply({ files: [attachment], components: [row] });
  } catch (error) {
    logger.error('Error generating rank card:', error);
    const errEmbed = cardEmbed('Erreur', 'Impossible de récupérer ton profil pour le moment. Réessaie plus tard.');
    await interaction.editReply({ embeds: [errEmbed] }).catch(() => {});
  }
}

/**
 * Generate and send the paginated leaderboard (ephemeral reply).
 */
export async function sendLeaderboard(interaction, page = 0) {
  try {
    const isUpdate = interaction.isButton() && (interaction.customId.startsWith('lb-') || interaction.customId === 'view-leaderboard');
    
    if (!interaction.deferred && !interaction.replied) {
      if (isUpdate && interaction.customId !== 'view-leaderboard') {
        await interaction.deferUpdate();
      } else {
        await interaction.deferReply();
      }
    }

    const limit = 10;
    const skip = page * limit;

    const [totalUsers, users] = await Promise.all([
      prisma.user.count({ where: { guildId: interaction.guildId } }),
      prisma.user.findMany({
        where: { guildId: interaction.guildId },
        orderBy: { xp: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalUsers / limit));
    
    if (users.length === 0 && page > 0) {
      // Fallback if page is out of bounds
      return sendLeaderboard(interaction, 0);
    }

    const medals = ['🥇', '🥈', '🥉'];
    let leaderboardText = '';

    if (users.length === 0) {
      leaderboardText = '*Aucun membre n\'a encore gagné d\'XP sur ce serveur.*';
    } else {
      leaderboardText = users
        .map((user, index) => {
          const overallRank = skip + index + 1;
          const rankDisplay = overallRank <= 3 ? medals[overallRank - 1] : `**#${overallRank}**`;
          const userRank = getRankForLevel(user.level);
          return `${rankDisplay} <@${user.discordId}> — ${userRank.emoji} \`${userRank.name}\` • Niv. \`${user.level}\` • \`${user.xp.toLocaleString('fr-FR')} XP\``;
        })
        .join('\n');
    }

    const embed = cardEmbed(
      '🏆 Classement des Supporters',
      `Classement général XP du serveur.\n\n${leaderboardText}`
    );
    embed.addFields({ name: 'Page', value: `\`${page + 1} / ${totalPages}\``, inline: true });

    // Build category select menu row
    const selectRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('leaderboard-select')
        .setPlaceholder('Choisis un classement')
        .addOptions(
          new StringSelectMenuOptionBuilder()
            .setLabel('XP / Niveaux')
            .setDescription('Classement par activité et niveaux')
            .setValue('lb-xp')
            .setEmoji('📈')
            .setDefault(true),
          new StringSelectMenuOptionBuilder()
            .setLabel('Classement Pronostics')
            .setDescription('Top pronostiqueurs de la saison')
            .setValue('lb-prono')
            .setEmoji('🔮'),
        ),
    );

    // Build buttons row
    const buttonRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`lb-prev-${page - 1}`)
        .setLabel('Précédent')
        .setEmoji('◀️')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(page <= 0),
      new ButtonBuilder()
        .setCustomId('view-rank')
        .setLabel('Mon Rang')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('view-ranks')
        .setLabel('Divisions')
        .setEmoji('🏟️')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`lb-next-${page + 1}`)
        .setLabel('Suivant')
        .setEmoji('▶️')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(page >= totalPages - 1)
    );

    await interaction.editReply({ embeds: [embed], components: [selectRow, buttonRow] });
  } catch (error) {
    logger.error('Error generating leaderboard:', error);
    const errEmbed = cardEmbed('Erreur', 'Impossible de récupérer le classement pour le moment.');
    await interaction.editReply({ embeds: [errEmbed] }).catch(() => {});
  }
}

/**
 * Generate and send the ranks hierarchy panel (ephemeral reply).
 */
export async function sendRanksPanel(interaction) {
  try {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }

    // Import RANKS here to avoid circular dependency issues at top level
    const { RANKS, getXpForLevel: getXpFn } = await import('./constants.js');

    function getTotalXpForLevel(targetLevel) {
      let total = 0;
      for (let i = 0; i < targetLevel; i++) {
        total += getXpFn(i);
      }
      return total;
    }

    const ranksDisplay = RANKS.map((rank, index) => {
      const totalXp = getTotalXpForLevel(rank.level);
      const isFirst = index === 0;
      const isLast = index === RANKS.length - 1;

      let connector = '├';
      if (isFirst) connector = '┌';
      if (isLast) connector = '└';

      const xpDisplay = rank.level === 0 ? 'Départ' : `${totalXp.toLocaleString('fr-FR')} XP`;

      return `${connector}─ ${rank.emoji} **${rank.name}** — Niveau ${rank.level} *(${xpDisplay})*`;
    }).join('\n');

    const embed = cardEmbed(
      '🏟️ Hiérarchie des Rangs',
      `Progresse dans les paliers de supporters du Stade Rennais F.C. en étant actif sur le serveur !\n\n` +
      `**📊 Sources d'XP :**\n` +
      `> 💬 Messages : \`15-25 XP\` (cooldown 60s)\n` +
      `> 👍 Réactions : \`5 XP\` (cooldown 30s)\n` +
      `> 🎙️ Vocal : \`10 XP / 5 min\`\n` +
      `> 💎 Boost serveur : \`500 XP\` (unique)\n\n` +
      `**⚽ Divisions :**\n${ranksDisplay}`
    );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('view-rank')
        .setLabel('Mon Rang')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('view-leaderboard')
        .setLabel('Classement')
        .setEmoji('🏆')
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.editReply({ embeds: [embed], components: [row] });
  } catch (error) {
    logger.error('Error generating ranks panel:', error);
    const errEmbed = cardEmbed('Erreur', 'Impossible de récupérer la liste des rangs.');
    await interaction.editReply({ embeds: [errEmbed] }).catch(() => {});
  }
}
