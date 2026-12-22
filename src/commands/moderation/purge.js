import { PermissionFlagsBits } from 'discord.js';
import { guardPermissionsOnly, replyGuard, recordCase } from '../../modules/moderation/service.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { createMessageContext, getPrefix, parseUserArg } from '../../handlers/prefixHandler.js';

export const name = 'purge';
export const description = 'Supprimer des messages récents (14 jours maximum)';
export const usage = '<nombre 1-100> [@membre]';
export const aliases = ['clear'];
export const staffOnly = true;
export const permissions = PermissionFlagsBits.ManageMessages;

export async function execute(message, args) {
  const prefix = getPrefix();
  const ctx = createMessageContext(message);
  if (await replyGuard(ctx, guardPermissionsOnly(ctx, 'purge'))) return;

  const amount = Number.parseInt(args[0], 10);
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    await message.reply({ embeds: [errorEmbed('Usage', `\`${prefix}${name} ${usage}\``)] });
    return;
  }

  const user = args[1] ? await parseUserArg(message, args[1]) : null;
  const channel = message.channel;

  try {
    // Supprime d'abord le message de commande si possible pour ne pas le compter dans la purge
    await message.delete().catch(() => {});

    const fetched = await channel.messages.fetch({ limit: user ? 100 : amount });
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const selected = [...fetched.values()]
      .filter((msg) => msg.createdTimestamp > cutoff)
      .filter((msg) => !user || msg.author.id === user.id)
      .slice(0, amount);
    const deleted = await channel.bulkDelete(selected, true);

    await recordCase(message.guildId, {
      type: 'purge',
      targetId: channel.id,
      moderatorId: message.author.id,
      reason: user ? `Messages de ${user.id}` : `${deleted.size} messages`,
    });

    const notice = await channel.send({
      embeds: [successEmbed('Messages supprimés', `${deleted.size} message(s) supprimé(s) dans ${channel}.`)],
    });
    setTimeout(() => notice.delete().catch(() => {}), 5_000);
  } catch (error) {
    await channel.send({ embeds: [errorEmbed('Purge impossible', error.message)] }).catch(() => {});
  }
}
