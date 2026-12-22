import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createFallbackLogo, loadLogo } from './imageGenerator.js';
import { registerCardFonts } from './cardFonts.js';

/**
 * Carte de match — reproduction du scoreboard du site Roazhon Tribune.
 *
 * 1360 × 548, fond sombre : badge compétition, statut, écussons, noms,
 * score (ou tirets avant le coup d'envoi), date et stade. Toutes les
 * données viennent de l'API du site : rien n'est inventé.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(__dirname, '..', 'assets');
const RENNES_LOGO_PATH = path.join(ASSETS, 'rennes_logo.png');

const WIDTH = 1360;
const HEIGHT = 548;
const BG = '#0a0a0c';
const RED = '#e30613';
const MUTED = '#8b8f98';
const BAR = '#3b3e43';

registerCardFonts();

const CLUB_LOGOS = JSON.parse(
  readFileSync(new URL('../data/clubLogos.json', import.meta.url), 'utf8')
);

/** Minuscules, sans accents ni ponctuation — même normalisation que le site. */
function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const LOGO_BY_NAME = new Map(
  Object.entries(CLUB_LOGOS).map(([name, espnId]) => [normalize(name), espnId])
);
// Les clés les plus longues d'abord : « Olympique de Marseille » avant « Marseille ».
const LOGO_KEYS = [...LOGO_BY_NAME.keys()].sort((a, b) => b.length - a.length);

/**
 * Identifiant ESPN d'un club, ou null si inconnu.
 * Le nom de l'API doit contenir une clé connue (« Lille OSC » → « lille »).
 *
 * @param {string} name
 * @returns {number|null}
 */
export function resolveClubLogoId(name) {
  const key = normalize(name);
  if (!key) return null;
  if (LOGO_BY_NAME.has(key)) return LOGO_BY_NAME.get(key);
  if (key.length < 4) return null;
  for (const candidate of LOGO_KEYS) {
    if (candidate.length >= 4 && key.includes(candidate)) return LOGO_BY_NAME.get(candidate);
  }
  return null;
}

/** Stade Rennais : écusson local, jamais dépendant du réseau. */
export function isRennesTeam(name, code = '') {
  const key = normalize(name);
  return normalize(code) === 'srfc' || key.includes('rennes') || key.includes('rennais');
}

/**
 * Libellé de compétition, comme sur le site : « L1 • J10 » → « L1 · J10 ».
 * @param {string} competition
 * @returns {string}
 */
export function competitionLabel(competition) {
  const label = String(competition || 'Ligue 1')
    .replace(/[•·]/g, '·')
    .trim()
    .toUpperCase();
  return label || 'LIGUE 1';
}

/**
 * Statut affiché à droite du badge.
 * @param {string} status
 * @returns {string}
 */
export function statusLabel(status) {
  if (status === 'finished') return 'TERMINÉ';
  if (status === 'live' || status === 'halftime') return 'EN DIRECT';
  return 'À VENIR';
}

/**
 * Score « 2 – 1 », ou null tant que le score n'est pas connu.
 * @param {number|string|null} homeScore
 * @param {number|string|null} awayScore
 * @returns {string|null}
 */
export function scoreLabel(homeScore, awayScore) {
  if (homeScore === null || homeScore === undefined || homeScore === '') return null;
  if (awayScore === null || awayScore === undefined || awayScore === '') return null;
  return `${homeScore} – ${awayScore}`;
}

/**
 * « Dim. 8 nov. · 15h00 (heure de Paris) ».
 * Le VPS tourne en UTC : l'heure est toujours convertie en Europe/Paris.
 *
 * @param {string|Date} date
 * @returns {string}
 */
export function kickoffLabel(date) {
  const value = new Date(date);
  if (!date || Number.isNaN(value.getTime())) return '';
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).formatToParts(value);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = get('weekday');
  const day = get('day');
  const month = get('month');
  const time = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(value).replace(':', 'h');
  const capitalised = weekday ? weekday[0].toUpperCase() + weekday.slice(1) : '';
  return `${capitalised} ${day} ${month} · ${time} (heure de Paris)`.replace(/\s+/g, ' ').trim();
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function trackedWidth(ctx, text, tracking) {
  let width = 0;
  for (const char of text) width += ctx.measureText(char).width + tracking;
  return Math.max(0, width - tracking);
}

function drawTracked(ctx, text, x, y, tracking) {
  let cursor = x;
  for (const char of text) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + tracking;
  }
}

function fitFont(ctx, text, maxWidth, startSize, family, weight = '700', minSize = 20) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  return minSize;
}

async function loadTeamLogo(name, code, providedUrl) {
  if (isRennesTeam(name, code)) {
    try {
      return await loadImage(RENNES_LOGO_PATH);
    } catch {
      // Écusson local illisible : on continue avec le repli réseau/initiales.
    }
  }
  if (providedUrl) return loadLogo(providedUrl, name);
  const id = resolveClubLogoId(name);
  if (id) return loadLogo(`https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`, name);
  return createFallbackLogo(name);
}

function drawLogo(ctx, logo, centerX, centerY, maxSize) {
  const width = logo.width || maxSize;
  const height = logo.height || maxSize;
  const scale = Math.min(maxSize / width, maxSize / height);
  const drawWidth = width * scale;
  const drawHeight = height * scale;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(logo, centerX - drawWidth / 2, centerY - drawHeight / 2, drawWidth, drawHeight);
  ctx.restore();
}

function drawScorePlaceholder(ctx) {
  const y = 305;
  const height = 22;
  const bars = [
    { width: 60, color: BAR },
    { width: 40, color: RED },
    { width: 72, color: BAR },
  ];
  const gaps = [47, 37];
  const total = bars.reduce((sum, bar) => sum + bar.width, 0) + gaps[0] + gaps[1];
  let x = (WIDTH - total) / 2;
  bars.forEach((bar, index) => {
    roundedRect(ctx, x, y, bar.width, height, 6);
    ctx.fillStyle = bar.color;
    ctx.fill();
    if (gaps[index]) x += bar.width + gaps[index];
  });
}

/**
 * Génère la carte du match.
 *
 * @param {Object} match
 * @param {string} match.homeTeam
 * @param {string} match.awayTeam
 * @param {string} [match.homeCode]
 * @param {string} [match.awayCode]
 * @param {string|null} [match.homeLogoUrl]
 * @param {string|null} [match.awayLogoUrl]
 * @param {string} [match.competition] « L1 • J10 »
 * @param {string} [match.status] upcoming | finished | live | halftime
 * @param {number|string|null} [match.homeScore]
 * @param {number|string|null} [match.awayScore]
 * @param {string|Date} [match.date]
 * @param {string} [match.stadium]
 * @returns {Promise<Buffer>} PNG
 */
export async function generateMatchCard({
  homeTeam = 'Stade Rennais',
  awayTeam = '',
  homeCode = '',
  awayCode = '',
  homeLogoUrl = null,
  awayLogoUrl = null,
  competition = '',
  status = 'upcoming',
  homeScore = null,
  awayScore = null,
  date = null,
  stadium = '',
} = {}) {
  const [homeLogo, awayLogo] = await Promise.all([
    loadTeamLogo(homeTeam, homeCode, homeLogoUrl),
    loadTeamLogo(awayTeam, awayCode, awayLogoUrl),
  ]);

  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 1. Badge compétition + statut, centrés ensemble.
  const compText = competitionLabel(competition);
  const statusText = statusLabel(status);
  ctx.font = '600 24px Oswald';
  const pillWidth = trackedWidth(ctx, compText, 1.6) + 48;
  ctx.font = '600 21px Inter';
  const statusWidth = trackedWidth(ctx, statusText, 2.6);
  const gap = 28;
  const pillHeight = 40;
  const pillY = 62;
  let cursor = (WIDTH - (pillWidth + gap + statusWidth)) / 2;

  roundedRect(ctx, cursor, pillY, pillWidth, pillHeight, pillHeight / 2);
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px Oswald';
  drawTracked(ctx, compText, cursor + 24, pillY + pillHeight / 2 + 1, 1.6);

  cursor += pillWidth + gap;
  ctx.fillStyle = MUTED;
  ctx.font = '600 21px Inter';
  drawTracked(ctx, statusText, cursor, pillY + pillHeight / 2 + 1, 2.6);

  // 2. Écussons.
  drawLogo(ctx, homeLogo, 190, 250, 168);
  drawLogo(ctx, awayLogo, WIDTH - 190, 250, 168);

  // 3. Noms des clubs.
  const nameY = 408;
  const maxNameWidth = 380;
  const homeName = String(homeTeam || '').toUpperCase();
  const awayName = String(awayTeam || '').toUpperCase();
  ctx.fillStyle = '#ffffff';
  fitFont(ctx, homeName, maxNameWidth, 38, 'Oswald', '700', 24);
  ctx.textAlign = 'center';
  ctx.fillText(homeName, 190, nameY);
  fitFont(ctx, awayName, maxNameWidth, 38, 'Oswald', '700', 24);
  ctx.fillText(awayName, WIDTH - 190, nameY);
  ctx.textAlign = 'left';

  // 4. Score, ou tirets avant le coup d'envoi.
  const score = scoreLabel(homeScore, awayScore);
  if (score) {
    ctx.fillStyle = '#ffffff';
    fitFont(ctx, score, 360, 92, 'Oswald', '700', 44);
    ctx.textAlign = 'center';
    ctx.fillText(score, WIDTH / 2, 316);
    ctx.textAlign = 'left';
  } else {
    drawScorePlaceholder(ctx);
  }

  // 5. Date et stade.
  const footer = [kickoffLabel(date), String(stadium || '').trim()].filter(Boolean);
  if (footer.length > 0) {
    ctx.font = '400 26px Inter';
    const footerGap = 42;
    const widths = footer.map((part) => ctx.measureText(part).width);
    const total = widths.reduce((sum, width) => sum + width, 0) + footerGap * (footer.length - 1);
    let x = (WIDTH - total) / 2;
    ctx.fillStyle = MUTED;
    footer.forEach((part, index) => {
      ctx.fillText(part, x, 500);
      x += widths[index] + footerGap;
    });
  }

  return canvas.encode('png');
}
