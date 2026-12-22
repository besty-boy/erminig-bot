/**
 * Config main menu select handler — displays sub-configuration panels.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} from 'discord.js';
import { logger } from '../../utils/logger.js';
import { infoEmbed } from '../../utils/embeds.js';
import { requireAdmin } from '../../utils/permissions.js';
import { getPrefix } from '../../handlers/prefixHandler.js';

// ─── Configuration options: maps menu choice to sub-config UI ───
const CONFIG_OPTIONS = {
  'setup-welcome': {
    title: '👋 Configuration Salon de Bienvenue',
    desc: 'Définis le salon pour envoyer les messages de bienvenue aux nouveaux supporters.',
    menuType: 'channel',
    customId: 'config-select-welcome',
    placeholder: 'Définir le salon de bienvenue',
    channelType: ChannelType.GuildText,
  },
  'setup-leave': {
    title: '👋 Configuration Salon de Départ',
    desc: "Définis le salon pour envoyer les messages lors du départ d'un membre.",
    menuType: 'channel',
    customId: 'config-select-leave',
    placeholder: 'Définir le salon de départ',
    channelType: ChannelType.GuildText,
  },
  'setup-levelup': {
    title: '📈 Configuration Salon Level-Up',
    desc: 'Définis le salon pour les annonces de passage de niveau.',
    menuType: 'channel',
    customId: 'config-select-levelup',
    placeholder: 'Définir le salon de level-up',
    channelType: ChannelType.GuildText,
  },
  'setup-tickets-cat': {
    title: '🎫 Configuration Catégorie Tickets',
    desc: 'Définis la catégorie dans laquelle seront créés les salons de tickets.',
    menuType: 'channel',
    customId: 'config-select-tickets-cat',
    placeholder: 'Définir la catégorie des tickets',
    channelType: ChannelType.GuildCategory,
  },
  'setup-staff-role': {
    title: '👮 Configuration Rôle Staff',
    desc: "Définis le rôle qui aura accès aux commandes d'administration et de modération du bot.",
    menuType: 'role',
    customId: 'config-select-staff-role',
    placeholder: 'Définir le rôle staff',
  },
  'setup-verified-role': {
    title: '✅ Configuration Rôle Règlement',
    desc: 'Définis le rôle attribué automatiquement lorsque le règlement est accepté.',
    menuType: 'role',
    customId: 'config-select-verified-role',
    placeholder: 'Définir le rôle règlement (Membre)',
  },
  'setup-prono-role': {
    title: '👑 Configuration Rôle Leader Pronos',
    desc: 'Définis le rôle attribué automatiquement au n°1 du classement des pronostics à la fin de chaque match.',
    menuType: 'role',
    customId: 'config-select-prono-role',
    placeholder: 'Définir le rôle Leader Pronos',
  },
  'setup-log': {
    title: '📋 Configuration Salon de Logs',
    desc: 'Définis le salon où seront envoyées les actions administratives et de modération.',
    menuType: 'channel',
    customId: 'config-select-log',
    placeholder: 'Définir le salon de logs',
    channelType: ChannelType.GuildText,
  },
  'setup-news': {
    title: '📰 Configuration Salon Actu Club',
    desc: 'Définis le salon où seront partagées les actualités du site du club.',
    menuType: 'channel',
    customId: 'config-select-news',
    placeholder: 'Définir le salon actu club',
    channelType: ChannelType.GuildText,
  },
  'setup-compo': {
    title: '📋 Configuration Salon Compositions',
    desc: "Définis le salon où seront publiées les compositions d'équipe officielles.",
    menuType: 'channel',
    customId: 'config-select-compo',
    placeholder: 'Définir le salon des compositions',
    channelType: ChannelType.GuildText,
  },
  'setup-twitter': {
    title: '🐦 Configuration Salon Twitter',
    desc: 'Définis le salon où seront partagés les tweets du club.',
    menuType: 'channel',
    customId: 'config-select-twitter',
    placeholder: 'Définir le salon Twitter',
    channelType: ChannelType.GuildText,
  },
  'setup-youtube': {
    title: '🎥 Configuration Salon YouTube',
    desc: 'Définis le salon où seront publiées les vidéos YouTube du club.',
    menuType: 'channel',
    customId: 'config-select-youtube',
    placeholder: 'Définir le salon YouTube',
    channelType: ChannelType.GuildText,
  },
  'setup-tiktok': {
    title: '🎵 Configuration Salon TikTok',
    desc: 'Définis le salon où seront publiées les vidéos TikTok du club.',
    menuType: 'channel',
    customId: 'config-select-tiktok',
    placeholder: 'Définir le salon TikTok',
    channelType: ChannelType.GuildText,
  },
  'setup-suggestion': {
    title: 'Suggestions',
    desc: `Salon où la commande \`${getPrefix()}suggestion\` publie les idées.`,
    menuType: 'channel',
    customId: 'config-select-suggestion',
    placeholder: 'Salon suggestions',
    channelType: ChannelType.GuildText,
  },
  'setup-matchday': {
    title: '⚽ Configuration Salon Jour de Match',
    desc: 'Définis le salon des alertes match, du live, des pronostics, des résultats et du MVP.',
    menuType: 'channel',
    customId: 'config-select-matchday',
    placeholder: 'Définir le salon Jour de Match',
    channelType: ChannelType.GuildText,
  },
};

export async function handleConfigMenuMain(interaction) {
  if (!requireAdmin(interaction)) return;
  const choice = interaction.values[0];

  // Special case: RSS social feeds — uses buttons, not a select menu
  if (choice === 'setup-social-rss') {
    const embed = infoEmbed('📱 Configuration des Flux Sociaux RSS', 'Ajoute des flux RSS automatisés pour le repost en direct de YouTube, Twitter/X ou TikTok.');
    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('config-btn-add-social')
        .setLabel('Ajouter / Modifier un flux')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('➕'),
      new ButtonBuilder()
        .setCustomId('config-btn-delete-social')
        .setLabel('Supprimer un flux')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️'),
      new ButtonBuilder()
        .setCustomId('config-back-to-main')
        .setLabel('Retour')
        .setStyle(ButtonStyle.Secondary)
    );
    await interaction.update({ embeds: [embed], components: [actionRow] });
    return;
  }

  const config = CONFIG_OPTIONS[choice];
  if (!config) return;

  try {
    const embed = infoEmbed(config.title, config.desc);

    let selectMenu;
    if (config.menuType === 'channel') {
      selectMenu = new ChannelSelectMenuBuilder()
        .setCustomId(config.customId)
        .setPlaceholder(config.placeholder)
        .addChannelTypes(config.channelType);
    } else {
      selectMenu = new RoleSelectMenuBuilder()
        .setCustomId(config.customId)
        .setPlaceholder(config.placeholder);
    }

    const menuRow = new ActionRowBuilder().addComponents(selectMenu);
    const backRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('config-back-to-main').setLabel('Retour').setStyle(ButtonStyle.Secondary)
    );

    await interaction.update({ embeds: [embed], components: [menuRow, backRow] });
  } catch (error) {
    logger.error('Error changing config option:', error);
  }
}
