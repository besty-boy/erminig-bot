import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AttachmentBuilder } from 'discord.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'canva');

/**
 * Visuels validés par Besty. Les scores, adversaires et noms restent dans
 * les embeds : ces images ne sont pas modifiées.
 * Le « 3237 » de visuel-3.png est un dessin fixe, jamais le nombre de membres.
 */
export const CANVA_VISUALS = {
  aide: {
    file: 'visuel-1.png',
    usage: 'Présentation du bot et /help',
    editUrl: 'https://www.canva.com/d/2yM7mf0ci3B2WZY',
  },
  habillage: {
    file: 'visuel-2.png',
    usage: 'Habillage générique Roazhon Tribune',
    editUrl: 'https://www.canva.com/d/I2x8lqlQ7Bv2IjU',
  },
  bienvenue: {
    file: 'visuel-3.png',
    usage: 'Message de bienvenue. Le nombre imprimé est décoratif.',
    editUrl: 'https://www.canva.com/d/dJaFA158Ua-jXLB',
  },
  matchday: {
    file: 'visuel-4.png',
    usage: 'Annonces de jour de match et homme du match',
    editUrl: 'https://www.canva.com/d/T6qxcEeD9sdcBG6',
  },
};

export function canvaPath(slot) {
  const spec = CANVA_VISUALS[slot];
  if (!spec) return null;
  const full = path.join(DIR, spec.file);
  return existsSync(full) ? full : null;
}

export function canvaAttachment(slot) {
  const full = canvaPath(slot);
  if (!full) return null;
  return new AttachmentBuilder(full, { name: CANVA_VISUALS[slot].file });
}

/** Image d'habillage. Le texte dynamique reste dans l'embed. */
export function withCanva(embed, slot) {
  const file = canvaAttachment(slot);
  if (!file) return { embeds: [embed], files: [] };
  embed.setImage(`attachment://${CANVA_VISUALS[slot].file}`);
  return { embeds: [embed], files: [file] };
}
