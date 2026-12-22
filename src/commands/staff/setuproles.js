import { checkStaffMessage } from '../../utils/permissions.js';
import { successEmbed, errorEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import prisma from '../../database/client.js';
import { RANKS } from '../../modules/levels/xpManager.js';

export const name = 'setuproles';
export const aliases = ['roles', 'createlevelroles'];
export const description = 'Créer les rôles de palier supporters (Visiteur → Erminig)';
export const usage = '!setuproles';

const RANK_COLORS = {
  'Visiteur': 0x3A3A3A,
  'Supporter': 0x8E1B1B,
  'Tribune': 0xE30613,
  'Kop': 0xB00012,
  'Roazhon Park': 0x111113,
  'Rouge et Noir': 0xE30613,
  'Fidèle': 0x6E0A0E,
  'Pilier': 0x0E0E0E,
  'Erminig': 0xE30613,
};

export async function execute(message) {
  if (!(await checkStaffMessage(message))) return;

  const guild = message.guild;

  try {
    const statusMsg = await message.reply('⏳ Création des rôles de niveau en cours...');

    let created = 0;
    let updated = 0;
    const errors = [];

    for (const rank of RANKS) {
      try {
        const roleName = `${rank.emoji} ${rank.name}`;

        let role = guild.roles.cache.find((r) => r.name === roleName);
        if (!role) {
          role = await guild.roles.create({
            name: roleName,
            color: RANK_COLORS[rank.name] || 0x95A5A6,
            reason: 'Rôle de palier créé automatiquement par !setuproles',
            mentionable: false,
          });
          created++;
        }

        const existing = await prisma.levelRole.findFirst({
          where: { guildId: guild.id, level: rank.level },
        });

        if (existing) {
          if (existing.roleId !== role.id) {
            await prisma.levelRole.update({
              where: { id: existing.id },
              data: { roleId: role.id },
            });
            updated++;
          }
        } else {
          await prisma.levelRole.create({
            data: { guildId: guild.id, level: rank.level, roleId: role.id },
          });
          updated++;
        }
      } catch (err) {
        logger.error(`Erreur lors de la création du rôle ${rank.name}:`, err);
        errors.push(`${rank.name} : ${err.message}`);
      }
    }

    const statusText = [
      created > 0 ? `✅ **${created}** rôle(s) créé(s) sur Discord.` : '',
      updated > 0 ? `📝 **${updated}** association(s) rôle↔niveau enregistrée(s) en base.` : '',
      errors.length > 0 ? `\n⚠️ ${errors.length} erreur(s) :\n${errors.map((e) => `• ${e}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');

    await statusMsg.edit({
      embeds: [errors.length > 0 ? errorEmbed('Rôles de niveau — Terminé avec erreurs', statusText) : successEmbed('Rôles de niveau — Création terminée', statusText)],
    });
  } catch (error) {
    logger.error('Erreur dans !setuproles:', error);
    await message.reply({
      embeds: [errorEmbed('Erreur', `Impossible de créer les rôles : ${error.message}`)],
    });
  }
}
