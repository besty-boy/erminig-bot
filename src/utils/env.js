import { createHash } from 'node:crypto';

/**
 * Helpers d'environnement — parsing centralisé, testable sans Discord.
 */

/**
 * Découpe une liste d'IDs séparés par des virgules.
 * @param {string|undefined|null} raw
 * @returns {string[]}
 */
export function parseIdList(raw) {
  return String(raw ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Serveurs autorisés. `ALLOWED_GUILD_IDS` est prioritaire sur `GUILD_ID`
 * (ce dernier reste le raccourci historique mono-serveur).
 * Liste vide = aucune restriction (comportement de transition).
 * @returns {string[]}
 */
export function allowedGuildIds() {
  return Array.from(new Set(parseIdList(
    process.env.ALLOWED_GUILD_IDS || process.env.GUILD_ID || ''
  )));
}

/**
 * @param {string} guildId
 * @returns {boolean}
 */
export function isGuildAllowed(guildId) {
  const allowed = allowedGuildIds();
  return allowed.length === 0 || allowed.includes(String(guildId));
}

/**
 * Entier positif depuis l'environnement, avec repli.
 * @param {string} name
 * @param {number} fallback
 * @returns {number}
 */
export function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * Empreinte non réversible d'un secret : longueur + 12 premiers caractères
 * du SHA-256. Permet de comparer la valeur envoyée par le bot avec celle du
 * serveur sans jamais écrire le secret dans un log ou dans le chat.
 *
 * @param {string|undefined|null} secret
 * @returns {string}
 */
export function secretFingerprint(secret) {
  if (!secret) return 'aucun secret configuré';
  const digest = createHash('sha256').update(String(secret)).digest('hex').slice(0, 12);
  return `${String(secret).length} caractères, empreinte ${digest}`;
}

/**
 * Pièges de copier-coller d'un secret lu depuis `.env` : espaces parasites,
 * guillemets conservés, retour à la ligne. Ces valeurs produisent un 401
 * alors que « le secret est le bon » à l'œil nu.
 *
 * @param {string|undefined|null} secret
 * @returns {string[]}
 */
export function secretPitfalls(secret) {
  if (!secret) return [];
  const value = String(secret);
  const issues = [];
  if (value !== value.trim()) issues.push('espace ou retour à la ligne en début/fin de valeur');
  if (/^['"`]|['"`]$/.test(value)) issues.push('guillemets inclus dans la valeur');
  if (/\s/.test(value.trim())) issues.push('espace à l’intérieur de la valeur');
  return issues;
}

/**
 * Préfixe des commandes texte. Configurable via `BOT_PREFIX` (défaut : `!`).
 * @returns {string}
 */
export function botPrefix() {
  return (process.env.BOT_PREFIX || '!').trim() || '!';
}

/**
 * Problèmes de configuration du client API optionnel Roazhon Tribune.
 * Retourne [] lorsque `ROAZHON_TRIBUNE_URL` n'est pas défini (mode autonome).
 *
 * @param {{ url?: string, secret?: string }} config
 * @returns {string[]}
 */
export function roazhonTribuneIssues({ url, secret } = {}) {
  if (!url) {
    return [];
  }
  if (!secret) {
    return [
      'ROAZHON_TRIBUNE_SECRET est vide : le site répondra 401. ' +
      'Renseigne la même valeur que DISCORD_BOT_SECRET (ou CRON_SECRET) côté site, puis redémarre.',
    ];
  }
  return [];
}
