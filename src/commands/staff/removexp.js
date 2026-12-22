import { addManualXp } from '../../modules/levels/xpManager.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { checkStaffMessage } from '../../utils/permissions.js';

export const name = 'removexp';
export const aliases = ['rxp'];
export const description = 'Retirer de l\'XP à un membre';
export const usage = '!removexp @membre <montant>';

export async function execute(message, args) {
  // Check staff permissions
  if (!(await checkStaffMessage(message))) {
    return;
  }

  const targetUser = message.mentions.users.first();
  if (!targetUser) {
    await message.reply({ embeds: [errorEmbed('Erreur', `Usage : \`${usage}\``)] });
    return;
  }

  const amountArg = args.find((a) => !a.startsWith('<@') && !isNaN(a));
  const amount = parseInt(amountArg, 10);

  if (!amount || amount < 1 || amount > 10000) {
    await message.reply({ embeds: [errorEmbed('Erreur', 'Le montant doit être entre **1** et **10 000** XP.')] });
    return;
  }

  if (targetUser.bot) {
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de retirer de l\'XP à un bot.')] });
    return;
  }

  try {
    const result = await addManualXp(message.guildId, targetUser.id, -amount, message.guild);

    const embed = successEmbed(
      'XP Retiré',
      `**-${amount} XP** retirés à <@${targetUser.id}>.\n\n` +
      `Niveau actuel : **${result.user.level}**`
    );

    const reply = await message.reply({ embeds: [embed] });

    // Auto-delete after 8 seconds
    setTimeout(async () => {
      await message.delete().catch(() => {});
      await reply.delete().catch(() => {});
    }, 8_000);
  } catch (error) {
    logger.error('Error in !removexp:', error);
    await message.reply({ embeds: [errorEmbed('Erreur', 'Impossible de retirer l\'XP.')] });
  }
}
