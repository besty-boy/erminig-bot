import prisma from '../../database/client.js';
import { cardEmbed, errorEmbed } from '../../utils/embeds.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { getPrefix } from '../../handlers/prefixHandler.js';

export const name = 'suggestion';
export const description = 'Proposer une idée au staff';
export const usage = '<texte>';

export async function execute(message, args) {
  const prefix = getPrefix();
  const text = args.join(' ').trim();
  if (!text) {
    await message.reply({
      embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)],
    });
    return;
  }

  const guild = await prisma.guild.findUnique({
    where: { id: message.guildId },
    select: { suggestionChannelId: true },
  });
  if (!guild?.suggestionChannelId) {
    await message.reply({
      embeds: [errorEmbed('Salon manquant', `Un administrateur doit définir le salon des suggestions avec \`${prefix}config\`.`)],
    });
    return;
  }
  const channel = await message.guild.channels.fetch(guild.suggestionChannelId).catch(() => null);
  if (!channel?.isTextBased()) {
    await message.reply({ embeds: [errorEmbed('Salon introuvable', 'Le salon de suggestions configuré n’existe plus.')] });
    return;
  }

  const embed = cardEmbed('Suggestion', text.slice(0, 1000)).setAuthor({
    name: message.author.tag,
    iconURL: message.author.displayAvatarURL(),
  });
  const sent = await channel.send(withCanva(embed, 'habillage'));
  await sent.react('👍').catch(() => {});
  await sent.react('👎').catch(() => {});
  await message.reply({ content: `Suggestion publiée : ${sent.url}` });
}
