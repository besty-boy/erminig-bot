/**
 * Charte visuelle du bot (couleurs Stade Rennais F.C.).
 * Le nom et le pied de page sont configurables via BOT_BRAND_NAME / BOT_FOOTER.
 *
 * Les visuels Canva optionnels sont décrits dans src/assets/canva/README.md.
 * Le bot ne génère pas d'image de remplacement s'ils manquent.
 */
export const BRAND = {
  name: process.env.BOT_BRAND_NAME?.trim() || 'Stade Rennais F.C.',
  red: 0xE30613,
  redHex: '#E30613',
  black: 0x111113,
  blackHex: '#111113',
  blackSoft: 0x0E0E0E,
  blackSoftHex: '#0E0E0E',
  creamHex: '#F7F4EF',
  footer: process.env.BOT_FOOTER?.trim() || 'Stade Rennais F.C. · Bot de supporters',
};

export const CANVA_SLOTS = {
  aide: 'src/assets/canva/visuel-1.png',
  habillage: 'src/assets/canva/visuel-2.png',
  bienvenue: 'src/assets/canva/visuel-3.png',
  matchday: 'src/assets/canva/visuel-4.png',
};
