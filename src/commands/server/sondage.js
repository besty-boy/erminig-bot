import { PollLayoutType, ChannelType } from 'discord.js';
import { errorEmbed } from '../../utils/embeds.js';
import { getPrefix, parseChannelArg } from '../../handlers/prefixHandler.js';

export const name = 'sondage';
export const description = 'Créer un sondage Discord';
export const usage = '[#salon] <question> | <choix 1> | <choix 2> [| choix 3..5]';

export async function execute(message, args) {
  const prefix = getPrefix();
  let channel = message.channel;
  let body = args.join(' ').trim();

  if (args[0] && /^<#\d{17,20}>$/.test(args[0])) {
    const target = await parseChannelArg(message, args[0]);
    if (target && target.type === ChannelType.GuildText) {
      channel = target;
      body = args.slice(1).join(' ').trim();
    }
  }

  const parts = body.split('|').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) {
    await message.reply({
      embeds: [errorEmbed(
        'Usage',
        `\`${prefix}${name} ${usage}\`\nExemple : \`${prefix}${name} Pronostic dimanche ? | Victoire | Nul | Défaite\``
      )],
    });
    return;
  }

  const question = parts[0].slice(0, 300);
  const answers = parts.slice(1, 6).map((text) => ({ text: text.slice(0, 55) }));

  try {
    await channel.send({
      poll: {
        question: { text: question },
        answers,
        duration: 24,
        allowMultiselect: false,
        layoutType: PollLayoutType.Default,
      },
    });
    if (channel.id !== message.channel.id) {
      await message.reply({ content: `Sondage publié dans ${channel}.` });
    }
  } catch (error) {
    await message.reply({ embeds: [errorEmbed('Sondage impossible', error.message)] });
  }
}
