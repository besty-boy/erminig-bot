import { cardEmbed } from '../../utils/embeds.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { checkStaffMessage } from '../../utils/permissions.js';
import { getPrefix } from '../../handlers/prefixHandler.js';

export const name = 'help';
export const description = 'Afficher les commandes du bot';
export const aliases = ['aide', 'h'];
export const usage = '[staff]';

function uniqueCommands(collection) {
  const seen = new Set();
  const list = [];
  for (const cmd of collection?.values?.() || []) {
    if (seen.has(cmd.name)) continue;
    seen.add(cmd.name);
    list.push(cmd);
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

function formatSlash(commands) {
  return commands.map((cmd) => `• \`/${cmd.data.name}\` : ${cmd.data.description}`).join('\n') || 'Aucune';
}

function formatPrefix(commands, prefix) {
  return commands.map((cmd) => {
    const label = cmd.usage ? `${prefix}${cmd.name} ${cmd.usage}` : `${prefix}${cmd.name}`;
    return `• \`${label}\` : ${cmd.description || '—'}`;
  }).join('\n') || 'Aucune';
}

export async function execute(message, args) {
  const prefix = getPrefix();
  const wantsStaff = ['staff', 'admin', 'mod'].includes((args[0] || '').toLowerCase());

  const slashCommands = Array.from(message.client.commands?.values() || [])
    .sort((a, b) => a.data.name.localeCompare(b.data.name));
  const prefixCommands = uniqueCommands(message.client.prefixCommands);

  const publicPrefix = prefixCommands.filter((cmd) => !cmd.staffOnly);
  const staffPrefix = prefixCommands.filter((cmd) => cmd.staffOnly);

  const embed = cardEmbed(
    'Erminig — Stade Rennais F.C.',
    `Bot communautaire des supporters du Stade Rennais. Préfixe actuel : \`${prefix}\`.`
  );

  if (slashCommands.length > 0) {
    embed.addFields({ name: 'Commande slash', value: formatSlash(slashCommands).slice(0, 1024), inline: false });
  }

  embed.addFields({ name: 'Commandes', value: formatPrefix(publicPrefix, prefix).slice(0, 1024), inline: false });

  if (wantsStaff && await checkStaffMessage(message)) {
    const staffText = formatPrefix(staffPrefix, prefix);
    embed.addFields({
      name: 'Staff',
      value: staffText.length > 1024 ? `${staffText.slice(0, 1020)}…` : staffText,
      inline: false,
    });
  }

  await message.reply(withCanva(embed, 'aide'));
}
