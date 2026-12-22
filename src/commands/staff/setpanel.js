import prisma from '../../database/client.js';
import { successEmbed, errorEmbed, infoEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { DEFAULT_PREFIX } from '../../handlers/prefixHandler.js';
import { checkStaffMessage } from '../../utils/permissions.js';

export const name = 'setpanel';
export const aliases = ['configpanel', 'sp'];
export const description = 'Personnaliser le titre ou la description des panels interactifs';
export const usage = '!setpanel <tickets|levels|info|rules> <title|desc> <texte>';

export async function execute(message) {
  // Check staff permissions
  if (!(await checkStaffMessage(message))) {
    return;
  }

  // Parse arguments using regex to extract category, field type and preserve formatting of the value
  const regex = /^\S+\s+(\S+)\s+(\S+)\s+([\s\S]+)$/;
  const match = message.content.match(regex);

  if (!match) {
    await message.reply({
      embeds: [
        errorEmbed(
          'Argument manquant',
          `Usage :\n\`${usage}\`\n\n` +
          `**Catégories :** \`tickets\`, \`levels\`, \`info\`, \`rules\`\n` +
          `**Champs :** \`title\`, \`desc\`\n\n` +
          `*Exemple :*\n\`!setpanel rules title 📜 Nouveau Règlement\``
        ),
      ],
    });
    return;
  }

  const category = match[1].toLowerCase();
  const fieldType = match[2].toLowerCase();
  const value = match[3].trim();

  // Validate category
  if (!['tickets', 'levels', 'info', 'rules'].includes(category)) {
    await message.reply({
      embeds: [errorEmbed('Catégorie invalide', 'La catégorie doit être `tickets`, `levels`, `info` ou `rules`.')],
    });
    return;
  }

  // Validate field type
  if (!['title', 'desc'].includes(fieldType)) {
    await message.reply({
      embeds: [errorEmbed('Champ invalide', 'Le champ doit être `title` ou `desc`.')],
    });
    return;
  }

  // Map to DB fields
  const fieldMap = {
    'tickets-title': 'panelTicketsTitle',
    'tickets-desc': 'panelTicketsDesc',
    'levels-title': 'panelLevelsTitle',
    'levels-desc': 'panelLevelsDesc',
    'info-title': 'panelInfoTitle',
    'info-desc': 'panelInfoDesc',
    'rules-title': 'panelRulesTitle',
    'rules-desc': 'panelRulesDesc',
  };

  const dbField = fieldMap[`${category}-${fieldType}`];

  try {
    // Ensure guild exists in DB
    await prisma.guild.upsert({
      where: { id: message.guildId },
      create: { id: message.guildId },
      update: {},
    });

    // Update the field
    await prisma.guild.update({
      where: { id: message.guildId },
      data: {
        [dbField]: value,
      },
    });

    const categoryNames = {
      tickets: '🎫 Tickets & Support',
      levels: '📈 Niveaux & XP',
      info: '📋 Informations',
      rules: '📜 Règlement du Club',
    };

    const fieldNames = {
      title: 'Titre',
      desc: 'Description',
    };

    const embed = successEmbed(
      'Configuration mise à jour',
      `Le **${fieldNames[fieldType]}** du panel **${categoryNames[category]}** a été mis à jour avec succès.\n\n` +
      `**Nouvelle valeur :**\n─────────────────\n${value}\n─────────────────`
    );

    const reply = await message.reply({ embeds: [embed] });

    // Auto-delete message and reply after 10s for discretion
    setTimeout(async () => {
      await message.delete().catch(() => {});
      await reply.delete().catch(() => {});
    }, 10_000);
  } catch (error) {
    logger.error('Error in setpanel command:', error);
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de mettre à jour le panel.')] });
  }
}
