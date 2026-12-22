import { addManualXp } from '../../modules/levels/xpManager.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { checkStaffMessage } from '../../utils/permissions.js';

export const name = 'givexp';
export const aliases = ['gxp', 'addxp'];
export const description = 'Donner de l\'XP manuellement à un membre';
export const usage = '!givexp @membre <montant> [raison]';

export async function execute(message, args) {
  // Check staff permissions
  if (!(await checkStaffMessage(message))) {
    return;
  }

  // Parse arguments
  const targetUser = message.mentions.users.first();
  if (!targetUser) {
    await message.reply({ embeds: [errorEmbed('Erreur', `Usage : \`${usage}\``)] });
    return;
  }

  // Remove the mention from args to get the amount
  const amountArg = args.find((a) => !a.startsWith('<@') && !isNaN(a));
  const amount = parseInt(amountArg, 10);

  if (!amount || amount < 1 || amount > 10000) {
    await message.reply({ embeds: [errorEmbed('Erreur', 'Le montant doit être entre **1** et **10 000** XP.')] });
    return;
  }

  if (targetUser.bot) {
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de donner de l\'XP à un bot.')] });
    return;
  }

  // Get reason (everything after the mention and amount)
  const reasonParts = args.filter((a) => !a.startsWith('<@') && isNaN(a));
  const reason = reasonParts.length > 0 ? reasonParts.join(' ') : 'Bonus admin';

  try {
    const result = await addManualXp(message.guildId, targetUser.id, amount, message.guild);

    const embed = successEmbed(
      'XP Accordé',
      `**+${amount} XP** attribués à <@${targetUser.id}>.\n` +
      `📝 Raison : *${reason}*\n\n` +
      `Niveau actuel : **${result.user.level}**`
    );

    const reply = await message.reply({ embeds: [embed] });

    // Auto-delete command + reply after 8 seconds for discretion
    setTimeout(async () => {
      await message.delete().catch(() => {});
      await reply.delete().catch(() => {});
    }, 8_000);
  } catch (error) {
    logger.error('Error in !givexp:', error);
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible d\'attribuer l\'XP.')] });
  }
}
