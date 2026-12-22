import { GlobalFonts } from '@napi-rs/canvas';
import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Polices des cartes générées (Oswald pour le display, Inter pour le texte).
 * Enregistrement unique, quel que soit le module qui dessine en premier.
 */

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');

const FONTS = [
  ['oswald-600.woff', 'Oswald'],
  ['oswald-700.woff', 'Oswald'],
  ['inter-400.woff', 'Inter'],
  ['inter-600.woff', 'Inter'],
];

let registered = false;

export function registerCardFonts() {
  if (registered) return;
  registered = true;
  for (const [file, family] of FONTS) {
    const full = path.join(FONT_DIR, file);
    if (existsSync(full)) GlobalFonts.registerFromPath(full, family);
  }
}
