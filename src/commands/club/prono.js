import {
  SlashCommandBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} from 'discord.js';
import prisma from '../../database/client.js';
import { errorEmbed, infoEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { generatePredictionCard } from '../../utils/imageGenerator.js';
import { ensureUser } from '../../utils/ensureUser.js';
import {
  isRoazhonTribuneConfigured,
  getRoazhonMatches,
  ensureLocalMatchFromRoazhon,
  submitRoazhonPrediction,
  getRoazhonAccountLinkUrl,
} from '../../utils/roazhonTribuneApi.js';

export const data = new SlashCommandBuilder()
  .setName('prono')
  .setDescription('Pronostiquer le score du prochain match de Rennes')
  .addIntegerOption((opt) =>
    opt
      .setName('score_rennes')
      .setDescription('Score du Stade Rennais')
      .setRequired(true)
      .setMinValue(0)
  )
  .addIntegerOption((opt) =>
    opt
      .setName('score_adversaire')
      .setDescription('Score de l\'équipe adverse')
      .setRequired(true)
      .setMinValue(0)
  );

export async function execute(interaction) {
  try {
    await interaction.deferReply();

    const { user, guildId } = interaction;

    const dbUser = await ensureUser(user.id, guildId);

    const scoreRennes = interaction.options.getInteger('score_rennes');
    const scoreOpponent = interaction.options.getInteger('score_adversaire');

    // Source locale prioritaire ; enrichissement optionnel via Roazhon Tribune si configuré
    let match = null;
    if (isRoazhonTribuneConfigured()) {
      const rtData = await getRoazhonMatches({ upcoming: true }).catch(() => null);
      const targetRt = (rtData?.has_match_today && rtData.today_match && rtData.today_match.status !== 'finished')
        ? rtData.today_match
        : rtData?.next_match;

      if (targetRt) {
        match = await ensureLocalMatchFromRoazhon(guildId, targetRt).catch((err) => {
          logger.warn(`[prono] Synchronisation match Roazhon Tribune ignorée : ${err.message}`);
          return null;
        });
      }
    }

    if (!match) {
      match = await prisma.match.findFirst({
        where: { guildId, status: 'scheduled', date: { gte: new Date() } },
        orderBy: { date: 'asc' },
      });
    }

    if (!match) {
      await interaction.editReply({
        embeds: [infoEmbed('Pronostics', 'Aucun match à venir n\'est planifié ou tous les matchs ont déjà été joués.')],
      });
      return;
    }

    const now = new Date();
    if (now > new Date(match.date)) {
      await interaction.editReply({
        embeds: [errorEmbed('Pronostic impossible', `Les pronostics pour le match face à **${match.opponent}** sont fermés car la rencontre a déjà débuté.`)],
      });
      return;
    }

    await prisma.prediction.upsert({
      where: { matchId_userId: { matchId: match.id, userId: dbUser.id } },
      create: { matchId: match.id, userId: dbUser.id, predictedRennes: scoreRennes, predictedOpponent: scoreOpponent },
      update: { predictedRennes: scoreRennes, predictedOpponent: scoreOpponent },
    });

    const displayName = interaction.member?.displayName || user.displayName || user.username;
    const cardBuffer = await generatePredictionCard({
      opponent: match.opponent,
      opponentLogoUrl: match.opponentLogoUrl,
      stadium: match.stadium,
      date: match.date,
      scoreRennes,
      scoreOpponent,
      isHome: match.isHome,
      competition: match.competition,
      username: displayName,
      avatarUrl: user.displayAvatarURL({ extension: 'png', size: 128 }),
    });

    const attachment = new AttachmentBuilder(cardBuffer, { name: 'prediction.png' });
    await interaction.editReply({ files: [attachment] });

    // Option B : synchronisation best-effort vers Roazhon Tribune si configuré
    if (isRoazhonTribuneConfigured() && match.roazhonMatchId) {
      const syncResult = await submitRoazhonPrediction({
        matchId: match.roazhonMatchId,
        discordUserId: user.id,
        predictedRennes: scoreRennes,
        predictedOpponent: scoreOpponent,
        displayName,
      }).catch((err) => {
        logger.warn(`[prono] Synchronisation Roazhon Tribune ignorée : ${err.message}`);
        return null;
      });

      if (syncResult?.unlinked) {
        const linkUrl = syncResult.linkUrl || getRoazhonAccountLinkUrl();
        const followUpPayload = {
          content: 'Ton pronostic est bien enregistré ici. Pour le synchroniser aussi avec ton compte Roazhon Tribune, lie ton compte Discord :',
          flags: MessageFlags.Ephemeral,
        };
        if (linkUrl) {
          followUpPayload.components = [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setLabel('Lier mon compte Discord')
                .setStyle(ButtonStyle.Link)
                .setURL(linkUrl)
            ),
          ];
        }
        await interaction.followUp(followUpPayload).catch((err) => {
          logger.warn(`[prono] Notification de liaison ignorée : ${err.message}`);
        });
      }
    }
  } catch (error) {
    logger.error('Error in /prono command:', error);
    const payload = { embeds: [errorEmbed('Erreur', 'Impossible de traiter la demande de pronostics.')] };
    if (interaction.deferred || interaction.replied) await interaction.editReply(payload);
    else await interaction.reply({ ...payload, ephemeral: true });
  }
}
