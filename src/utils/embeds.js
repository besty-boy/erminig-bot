import { EmbedBuilder } from 'discord.js';
import { BRAND } from './brand.js';

/**
 * Couleurs de marque. Le vert et l'ambre restent réservés au succès et à
 * l'avertissement pour qu'une confirmation ne se confonde pas avec une erreur.
 */
const COLORS = {
  primary: BRAND.red,
  success: 0x2F855A,
  error: BRAND.red,
  warning: 0xD69E2E,
  info: BRAND.red,
  neutral: BRAND.black,
  gold: BRAND.red,
};

function baseEmbed() {
  return new EmbedBuilder()
    .setTimestamp()
    .setFooter({ text: BRAND.footer });
}

export function successEmbed(title, description) {
  return baseEmbed()
    .setColor(COLORS.success)
    .setTitle(title)
    .setDescription(description || null);
}

export function errorEmbed(title, description) {
  return baseEmbed()
    .setColor(COLORS.error)
    .setTitle(title)
    .setDescription(description || null);
}

export function infoEmbed(title, description) {
  return baseEmbed()
    .setColor(COLORS.primary)
    .setTitle(title)
    .setDescription(description || null);
}

export function warningEmbed(title, description) {
  return baseEmbed()
    .setColor(COLORS.warning)
    .setTitle(title)
    .setDescription(description || null);
}

export function primaryEmbed(title, description) {
  return baseEmbed()
    .setColor(COLORS.primary)
    .setTitle(title)
    .setDescription(description || null);
}

export function panelEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.primary)
    .setTitle(title)
    .setDescription(description || null)
    .setFooter({ text: BRAND.footer });
}

export function cardEmbed(title, description, fields = null, color = null) {
  const embed = new EmbedBuilder()
    .setColor(color || COLORS.primary)
    .setTitle(title)
    .setDescription(description || null)
    .setTimestamp()
    .setFooter({ text: BRAND.footer });

  if (Array.isArray(fields) && fields.length > 0) {
    embed.addFields(fields);
  }

  return embed;
}

export { COLORS, BRAND };
