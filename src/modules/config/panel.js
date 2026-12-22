/**
 * Panneau de configuration du serveur (`!config`).
 *
 * Construit l'embed et le menu de sélection réutilisés par la commande
 * slash et par les interactions (boutons, menus, modales) qui rafraîchissent
 * l'écran après une modification.
 */

import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import prisma from '../../database/client.js';
import { infoEmbed } from '../../utils/embeds.js';

/**
 * Construit le panneau de configuration principal du serveur.
 * @param {string} guildId
 * @returns {Promise<{ embeds: import('discord.js').EmbedBuilder[], components: import('discord.js').ActionRowBuilder[] }>}
 */
export async function buildMainConfigMessage(guildId) {
  const guild = await prisma.guild.findUnique({
    where: { id: guildId },
  });

  const feeds = await prisma.socialFeed.findMany({
    where: { guildId },
  });

  const fmt = (id, type = 'channel') => {
    if (!id) return '`Non configuré`';
    return type === 'role' ? `<@&${id}>` : `<#${id}>`;
  };

  const feedList = feeds.length > 0
    ? feeds.map((f) => `• **${f.platform.toUpperCase()}** : \`${f.feedUrl}\``).join('\n')
    : '`Aucun flux RSS`';

  const embed = infoEmbed(
    '⚙️ Configuration du Serveur (SRFC)',
    'Sélectionne une catégorie ci-dessous pour configurer les salons et rôles du serveur.'
  ).addFields(
    { name: '👋 Salon de bienvenue', value: fmt(guild?.welcomeChannelId), inline: true },
    { name: '👋 Salon de départ', value: fmt(guild?.leaveChannelId), inline: true },
    { name: '📈 Salon level-up', value: fmt(guild?.levelUpChannelId), inline: true },
    { name: '🎫 Catégorie tickets', value: fmt(guild?.ticketCategoryId), inline: true },
    { name: '👮 Rôle staff', value: fmt(guild?.staffRoleId, 'role'), inline: true },
    { name: '✅ Rôle règlement', value: fmt(guild?.verifiedRoleId, 'role'), inline: true },
    { name: '📋 Salon de logs', value: fmt(guild?.logChannelId), inline: true },
    { name: '📰 Salon actu club', value: fmt(guild?.newsChannelId), inline: true },
    { name: '📋 Salon compositions', value: fmt(guild?.compoChannelId), inline: true },
    { name: '🐦 Salon Twitter', value: fmt(guild?.twitterChannelId), inline: true },
    { name: '🎥 Salon YouTube', value: fmt(guild?.youtubeChannelId), inline: true },
    { name: '🎵 Salon TikTok', value: fmt(guild?.tiktokChannelId), inline: true },
    { name: '⚽ Salon Jour de Match', value: fmt(guild?.matchDayChannelId), inline: true },
    { name: '💡 Salon suggestions', value: fmt(guild?.suggestionChannelId), inline: true },
    { name: '👑 Rôle Leader Pronos', value: fmt(guild?.pronoRoleId, 'role'), inline: true },
    { name: '📱 Flux Réseaux Sociaux', value: feedList, inline: false }
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId('config-menu-main')
    .setPlaceholder('Sélectionner le paramètre à configurer...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon de bienvenue')
        .setDescription('Configurer le salon pour les messages de bienvenue')
        .setValue('setup-welcome')
        .setEmoji('👋'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon de départ')
        .setDescription('Configurer le salon pour les messages de départ')
        .setValue('setup-leave')
        .setEmoji('👋'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon level-up')
        .setDescription('Configurer le salon des annonces de niveau')
        .setValue('setup-levelup')
        .setEmoji('📈'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Catégorie tickets')
        .setDescription('Définir la catégorie pour la création des tickets')
        .setValue('setup-tickets-cat')
        .setEmoji('🎫'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Rôle staff')
        .setDescription('Définir le rôle ayant accès aux commandes staff/tickets')
        .setValue('setup-staff-role')
        .setEmoji('👮'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Rôle règlement')
        .setDescription('Définir le rôle attribué à la validation des règles')
        .setValue('setup-verified-role')
        .setEmoji('✅'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon de logs')
        .setDescription('Configurer le salon de logs des actions du bot')
        .setValue('setup-log')
        .setEmoji('📋'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon actu club')
        .setDescription('Configurer le salon pour les actus du site club')
        .setValue('setup-news')
        .setEmoji('📰'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon compositions')
        .setDescription('Configurer le salon pour la publication des compos')
        .setValue('setup-compo')
        .setEmoji('📋'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon Twitter')
        .setDescription('Configurer le salon pour les actus Twitter')
        .setValue('setup-twitter')
        .setEmoji('🐦'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon YouTube')
        .setDescription('Configurer le salon pour les actus YouTube')
        .setValue('setup-youtube')
        .setEmoji('🎥'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon TikTok')
        .setDescription('Configurer le salon pour les actus TikTok')
        .setValue('setup-tiktok')
        .setEmoji('🎵'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon Jour de Match')
        .setDescription('Alertes, live, pronostics et résultats')
        .setValue('setup-matchday')
        .setEmoji('⚽'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Rôle Leader Pronos')
        .setDescription('Configurer le rôle automatique pour le n°1 des pronostics')
        .setValue('setup-prono-role')
        .setEmoji('👑'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Salon suggestions')
        .setDescription('Où !suggestion publie les idées')
        .setValue('setup-suggestion')
        .setEmoji('💡'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Flux Réseaux Sociaux')
        .setDescription('Gérer les flux RSS (YouTube, Twitter, TikTok)')
        .setValue('setup-social-rss')
        .setEmoji('📱')
    );

  const row = new ActionRowBuilder().addComponents(select);

  return { embeds: [embed], components: [row] };
}
