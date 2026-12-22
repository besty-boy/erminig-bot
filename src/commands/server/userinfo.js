import { EmbedBuilder } from 'discord.js';
import prisma from '../../database/client.js';
import { BRAND } from '../../utils/brand.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { getRankForLevel } from '../../modules/levels/constants.js';
import { parseUserArg } from '../../handlers/prefixHandler.js';

export const name = 'userinfo';
export const description = 'Voir le profil Discord et l’XP d’un membre';
export const usage = '[@membre]';

export async function execute(message, args) {
  const user = (args[0] && await parseUserArg(message, args[0])) || message.author;
  const member = await message.guild.members.fetch(user.id).catch(() => null);
  const row = await prisma.user.findUnique({
    where: { discordId_guildId: { discordId: user.id, guildId: message.guildId } },
  }).catch(() => null);
  const rank = getRankForLevel(row?.level || 0);
  const roles = member
    ? member.roles.cache.filter((role) => role.id !== message.guildId).map((role) => role.toString()).slice(0, 20).join(' ') || 'Aucun'
    : 'Hors serveur';

  const embed = new EmbedBuilder()
    .setColor(BRAND.red)
    .setTitle(user.tag)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Identifiant', value: user.id, inline: true },
      { name: 'Arrivée', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : '—', inline: true },
      { name: 'XP', value: row ? `Niveau **${row.level}** · ${row.xp} XP · ${rank.name}` : 'Pas encore d’XP', inline: false },
      { name: 'Rôles', value: roles.slice(0, 1024), inline: false },
    )
    .setFooter({ text: BRAND.footer });

  await message.reply(withCanva(embed, 'habillage'));
}
