/**
 * Panel deployment select menu handler.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { successEmbed, errorEmbed, panelEmbed } from '../../utils/embeds.js';
import { requireAdmin } from '../../utils/permissions.js';

const DEFAULT_RULES_DESC =
  `📜 Un **règlement intérieur** est nécessaire au bon fonctionnement de la communauté, nul ne peut ignorer ces règles.\n\n` +
  `> **1.** Les [__Conditions d'utilisation de Discord__](<https://discord.com/terms> 'Conditions d'utilisation de Discord') sont à respecter tout comme la [__Charte d'utilisation de la communauté__](<https://discord.com/guidelines> 'Charte d\'utilisation de la communauté Discord').\n` +
  `> **2.** La **publicité** est interdite, sous quelque forme que ce soit (Streaming illégal et liens non officiels compris).\n` +
  `> **3.** Respectez le sujet de chaque salon et **soyez pertinent**.\n` +
  `> **4.** Aucun **NSFW** n'est autorisé sur le serveur.\n` +
  `> **5.** Gardez une **énergie positive**.\n` +
  `> **6.** Ne discutez pas des **actions de la modération** en public.\n` +
  `> **7.** Ne pas **spam ou troll** sous quelque forme que ce soit.\n` +
  `> **8.** Gardez un **profil approprié**.\n` +
  `> **9.** Seul le **français** est accepté.\n` +
  `> **10.** Ne **mentionnez** pas sans raison liée à la discussion.\n\n` +
  `ℹ️ Tout écart au règlement sera pénalisé par des **Cartons Jaunes** 🟨 ou **Cartons Rouges** 🟥 à la seule discrétion des modérateurs.\n\n` +
  `• Certains canaux peuvent avoir des **règles spécifiques**. Veuillez vérifier les **messages épinglés** et les **sujets des salons** avant de les utiliser.\n` +
  `• Nos règles s'appliquent également dans les **canaux vocaux**.\n` +
  `• Cette **liste est non exhaustive**. Le staff se réserve le droit à l'appréciation finale du règlement.`;

const PANELS = {
  'panel-tickets': {
    defaultTitle: 'Support — Ouvrir un ticket',
    defaultDesc: "Besoin d'aide, d'une information ou d'un contact avec le staff ?\n\nClique sur le bouton ci-dessous pour ouvrir un ticket privé.\nUn membre de notre équipe te répondra rapidement.",
    titleField: 'panelTicketsTitle',
    descField: 'panelTicketsDesc',
    button: () =>
      new ButtonBuilder()
        .setCustomId('open-ticket')
        .setLabel('Ouvrir un ticket')
        .setEmoji('📩')
        .setStyle(ButtonStyle.Primary),
  },
  'panel-levels': {
    defaultTitle: 'Espace Niveaux & Classement',
    defaultDesc: "Gagne de l'XP et progresse en envoyant des messages sur le serveur !\n\nUtilise les boutons ci-dessous pour consulter ton statut en direct ou afficher le classement général du serveur.",
    titleField: 'panelLevelsTitle',
    descField: 'panelLevelsDesc',
    button: () => [
      new ButtonBuilder()
        .setCustomId('view-rank')
        .setLabel('Mon Rang')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('view-leaderboard')
        .setLabel('Classement')
        .setEmoji('🏆')
        .setStyle(ButtonStyle.Secondary),
    ],
  },
  'panel-info': {
    defaultTitle: 'Informations & Statistiques',
    defaultDesc: 'Prends le pouls du club en consultant les statistiques clés et informations du serveur en temps réel.',
    titleField: 'panelInfoTitle',
    descField: 'panelInfoDesc',
    button: () =>
      new ButtonBuilder()
        .setCustomId('view-server-info')
        .setLabel('Infos du serveur')
        .setEmoji('📋')
        .setStyle(ButtonStyle.Secondary),
  },
  'panel-rules': {
    defaultTitle: 'Charte & Règlement de la communauté',
    defaultDesc: null, // uses DEFAULT_RULES_DESC
    titleField: 'panelRulesTitle',
    descField: 'panelRulesDesc',
    button: () =>
      new ButtonBuilder()
        .setCustomId('accept-rules')
        .setLabel('Accepter le règlement')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success),
  },
};

export async function handlePanelDeploy(interaction) {
  if (!requireAdmin(interaction)) return;

  const choice = interaction.values[0];
  const channel = interaction.channel;
  const panelConfig = PANELS[choice];

  if (!panelConfig) return;

  try {
    const guildData = await prisma.guild.findUnique({
      where: { id: interaction.guildId },
    });

    const title = guildData?.[panelConfig.titleField] || panelConfig.defaultTitle;
    const desc = guildData?.[panelConfig.descField] || panelConfig.defaultDesc || DEFAULT_RULES_DESC;
    const embed = panelEmbed(title, desc);

    const buttons = panelConfig.button();
    const row = new ActionRowBuilder().addComponents(
      ...(Array.isArray(buttons) ? buttons : [buttons])
    );

    await channel.send({ embeds: [embed], components: [row] });
    await interaction.reply({
      embeds: [successEmbed('Déploiement', 'Le panel a été envoyé avec succès dans ce salon !')],
      ephemeral: true,
    });
  } catch (error) {
    logger.error('Error deploying panel:', error);
    await interaction.reply({
      embeds: [errorEmbed('Erreur', 'Impossible de déployer le panel dans ce salon.')],
      ephemeral: true,
    });
  }
}
