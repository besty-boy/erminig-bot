import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import { infoEmbed } from '../../utils/embeds.js';
import { checkStaffMessage } from '../../utils/permissions.js';

export const name = 'panel';
export const aliases = ['deploy'];
export const description = 'Déployer un panel interactif sur le serveur';
export const usage = '!panel';

export async function execute(message) {
  // Check staff permissions
  if (!(await checkStaffMessage(message))) {
    return;
  }

  // Delete the command message immediately
  await message.delete().catch(() => {});

  const select = new StringSelectMenuBuilder()
    .setCustomId('select-panel-deploy')
    .setPlaceholder('Sélectionner un panel à déployer...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Support & Tickets')
        .setDescription('Permet aux membres d\'ouvrir un ticket de support privé')
        .setValue('panel-tickets')
        .setEmoji('🎫'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Niveaux & XP')
        .setDescription('Permet aux membres de voir leur rang et le classement')
        .setValue('panel-levels')
        .setEmoji('📊'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Infos Serveur')
        .setDescription('Affiche les statistiques et informations du club')
        .setValue('panel-info')
        .setEmoji('ℹ️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Règlement du Club')
        .setDescription('Affiche la charte et les règles de communauté')
        .setValue('panel-rules')
        .setEmoji('📜')
    );

  const row = new ActionRowBuilder().addComponents(select);

  // Send as ephemeral-like DM or just temporary message
  const reply = await message.channel.send({
    embeds: [
      infoEmbed(
        '🖥️ Hub de déploiement de panels',
        'Choisis le panel que tu souhaites envoyer dans ce salon à l\'aide du menu déroulant ci-dessous.'
      ),
    ],
    components: [row],
  });

  // Auto-delete after 60s if no interaction
  setTimeout(async () => {
    await reply.delete().catch(() => {});
  }, 60_000);
}
