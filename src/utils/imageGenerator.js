import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { BRAND } from './brand.js';
import { registerCardFonts } from './cardFonts.js';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
registerCardFonts();

// Path to assets
const RENNES_LOGO_PATH = path.join(__dirname, '..', 'assets', 'rennes_logo.png');

const CLUB_LOGOS = JSON.parse(
  readFileSync(new URL('../data/clubLogos.json', import.meta.url), 'utf8')
);

function normalizeClubKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const CLUB_LOGO_BY_NAME = new Map(
  Object.entries(CLUB_LOGOS).map(([name, espnId]) => [normalizeClubKey(name), espnId])
);
const CLUB_LOGO_KEYS = [...CLUB_LOGO_BY_NAME.keys()].sort((a, b) => b.length - a.length);

function resolveFallbackLogoUrl(teamName) {
  const key = normalizeClubKey(teamName);
  if (!key) return null;
  let id = CLUB_LOGO_BY_NAME.get(key) ?? null;
  if (!id && key.length >= 4) {
    for (const candidate of CLUB_LOGO_KEYS) {
      if (candidate.length >= 4 && key.includes(candidate)) {
        id = CLUB_LOGO_BY_NAME.get(candidate);
        break;
      }
    }
  }
  return id ? `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png` : null;
}

/**
 * Converts Wikimedia SVG URLs to high-res PNG thumbnails for reliable canvas rendering.
 */
export function normalizeLogoUrl(url) {
  if (!url) return null;
  const cleanUrl = url.split('?')[0];
  if (cleanUrl.includes('upload.wikimedia.org') && cleanUrl.endsWith('.svg')) {
    return cleanUrl.replace(/\/wikipedia\/([^/]+)\/(.*)\/([^/]+)$/, '/wikipedia/$1/thumb/$2/$3/500px-$3.png');
  }
  return cleanUrl;
}

/**
 * Creates a beautiful fallback logo with team initials if the logo image fails to load.
 */
export function createFallbackLogo(name) {
  const canvas = createCanvas(120, 120);
  const ctx = canvas.getContext('2d');
  
  // Circle background (dark neutral matching the theme)
  ctx.fillStyle = '#111113';
  ctx.beginPath();
  ctx.arc(60, 60, 58, 0, Math.PI * 2);
  ctx.fill();
  
  // Border (red accent)
  ctx.strokeStyle = '#E30613';
  ctx.lineWidth = 4;
  ctx.stroke();
  
  // Text (initials)
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  const initials = (name || '')
    .split(/[\s-]+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 3);
    
  ctx.fillText(initials || (name || 'FC').slice(0, 3).toUpperCase(), 60, 60);
  
  return canvas;
}

/**
 * Loads a logo image from a URL, falling back to a custom fallback canvas if it fails.
 */
export async function loadLogo(url, teamName) {
  const normalizedUrl = normalizeLogoUrl(url);
  if (!normalizedUrl) {
    return createFallbackLogo(teamName);
  }
  
  try {
    const res = await fetch(normalizedUrl, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'ErminigBot/1.0 (https://github.com/erminig-bot; contact@erminig.bzh)',
      },
    });
    
    if (!res.ok) throw new Error(`Status ${res.status}`);
    
    const buf = await res.arrayBuffer();
    return await loadImage(Buffer.from(buf));
  } catch (err) {
    logger.warn(`Failed to load logo for ${teamName} from ${normalizedUrl || url}:`, err.message);
    return createFallbackLogo(teamName);
  }
}

/**
 * Helper to draw a rounded rectangle on a canvas context.
 */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * Formats a date object to French format like "17 Juil. - 17:30"
 * ⚠️ Heures affichées en heure de Paris (Europe/Paris) : le VPS tourne en
 * UTC, et `date.getHours()` renverrait 14h pour un match à 16h Paris.
 */
function formatDateFr(date) {
  const months = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  const day = get('day');
  const month = months[Number(get('month')) - 1];
  const hours = get('hour');
  const minutes = get('minute');
  return `${day} ${month} - ${hours}:${minutes}`;
}

/**
 * Draws a crisp vector calendar icon centered at (cx, cy).
 */
function drawCalendarIcon(ctx, cx, cy, size = 18, color = '#E30613') {
  const half = size / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  roundRect(ctx, cx - half, cy - half + 2, size, size - 2, 3);
  ctx.stroke();

  // Header line
  ctx.beginPath();
  ctx.moveTo(cx - half, cy - half + 7);
  ctx.lineTo(cx + half, cy - half + 7);
  ctx.stroke();

  // Top rings
  ctx.beginPath();
  ctx.moveTo(cx - half + 4.5, cy - half - 1);
  ctx.lineTo(cx - half + 4.5, cy - half + 3);
  ctx.moveTo(cx + half - 4.5, cy - half - 1);
  ctx.lineTo(cx + half - 4.5, cy - half + 3);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a crisp vector map-pin icon centered at (cx, cy).
 */
function drawPinIcon(ctx, cx, cy, size = 18, color = '#E30613') {
  const r = size * 0.34;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.14, r, Math.PI, 0, false);
  ctx.quadraticCurveTo(cx + r, cy + size * 0.22, cx, cy + size * 0.5);
  ctx.quadraticCurveTo(cx - r, cy + size * 0.22, cx - r, cy - size * 0.14);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.14, r * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Generates a sharp 1200×630 editorial prediction card modeled after Roazhon Tribune's
 * `/prono` card (`lib/prono-image.tsx`), with club crests (including ESPN fallback lookup)
 * and the predictor's Discord avatar/name.
 */
export async function generatePredictionCard({
  opponent,
  opponentLogoUrl,
  stadium,
  date,
  scoreRennes,
  scoreOpponent,
  isHome,
  competition,
  username,
  avatarUrl,
}) {
  const WIDTH = 1200;
  const HEIGHT = 630;
  const BG = '#0e0e10';
  const PANEL = '#17171a';
  const BORDER = '#2d2b2e';
  const RED = BRAND.redHex || '#e30613';
  const RED_SOFT = '#ff5962';
  const MUTED = '#a1a1aa';
  const LIGHT = '#fffdf9';
  const META = '#d0cbc5';

  const resolvedOpponentUrl = opponentLogoUrl || resolveFallbackLogoUrl(opponent);
  const [rennesLogo, opponentLogo, predictorAvatar] = await Promise.all([
    loadImage(RENNES_LOGO_PATH),
    loadLogo(resolvedOpponentUrl, opponent),
    avatarUrl ? loadAvatar(avatarUrl) : Promise.resolve(null),
  ]);

  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  // 1. Background + signature 12px top red bar
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, WIDTH, 12);

  const padX = 56;

  // 2. Top Header (Brand mark left, sharp red badge right)
  const headerY = 66;
  ctx.drawImage(rennesLogo, padX, headerY - 25, 50, 50);

  const brandWords = String(BRAND.name || 'STADE RENNAIS').toUpperCase().split(/\s+/);
  const firstWord = brandWords[0] || 'STADE';
  const restWords = brandWords.slice(1).join(' ');
  ctx.font = '700 28px "Oswald", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = RED_SOFT;
  ctx.fillText(firstWord, padX + 68, headerY);
  if (restWords) {
    const fw = ctx.measureText(`${firstWord} `).width;
    ctx.fillStyle = LIGHT;
    ctx.fillText(restWords, padX + 68 + fw, headerY);
  }

  // Right sharp red tag
  const tagText = 'MON PRONO RENNAIS';
  ctx.font = '700 16px "Oswald", sans-serif';
  const tagW = ctx.measureText(tagText).width + 36;
  const tagH = 34;
  ctx.fillStyle = RED;
  ctx.fillRect(WIDTH - padX - tagW, headerY - tagH / 2, tagW, tagH);
  ctx.fillStyle = LIGHT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, WIDTH - padX - tagW / 2, headerY + 1);

  // 3. Eyebrow: LE PRONO DE <PSEUDO>
  const eyebrow = username
    ? `LE PRONO DE ${String(username).toUpperCase().slice(0, 26)}`
    : 'PRONOSTIC ENREGISTRÉ';
  ctx.font = '600 22px "Oswald", sans-serif';
  ctx.fillStyle = RED_SOFT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(eyebrow, padX, 178);

  // 4. Sharp editorial matchup box (#17171a + 2px #2d2b2e border)
  const boxX = padX;
  const boxY = 208;
  const boxW = WIDTH - padX * 2;
  const boxH = 258;

  ctx.fillStyle = PANEL;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

  const leftLogo = isHome ? rennesLogo : opponentLogo;
  const rightLogo = isHome ? opponentLogo : rennesLogo;
  const leftName = (isHome ? 'Stade Rennais' : opponent).toUpperCase();
  const rightName = (isHome ? opponent : 'Stade Rennais').toUpperCase();
  const homeScore = isHome ? scoreRennes : scoreOpponent;
  const awayScore = isHome ? scoreOpponent : scoreRennes;

  const boxMidY = boxY + boxH / 2;
  const leftCX = boxX + 204;
  const rightCX = boxX + boxW - 204;

  function drawFittedCrest(logo, cx, cy, maxSize = 112) {
    if (!logo) return;
    const w = logo.width || maxSize;
    const h = logo.height || maxSize;
    const scale = Math.min(maxSize / w, maxSize / h);
    const drawW = w * scale;
    const drawH = h * scale;
    ctx.drawImage(logo, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  }

  function drawClubLabel(text, cx, cy, maxW = 310) {
    let size = 34;
    ctx.font = `700 ${size}px "Oswald", sans-serif`;
    while (ctx.measureText(text).width > maxW && size > 18) {
      size -= 2;
      ctx.font = `700 ${size}px "Oswald", sans-serif`;
    }
    ctx.fillStyle = LIGHT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy);
  }

  // Logos above team names inside the matchup box
  drawFittedCrest(leftLogo, leftCX, boxMidY - 26, 114);
  drawFittedCrest(rightLogo, rightCX, boxMidY - 26, 114);
  drawClubLabel(leftName, leftCX, boxMidY + 72);
  drawClubLabel(rightName, rightCX, boxMidY + 72);

  // Center sharp red score block
  const scoreW = 248;
  const scoreH = 128;
  const scoreX = WIDTH / 2 - scoreW / 2;
  const scoreY = boxMidY - scoreH / 2;
  ctx.fillStyle = RED;
  ctx.fillRect(scoreX, scoreY, scoreW, scoreH);

  ctx.fillStyle = LIGHT;
  ctx.font = '700 84px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(homeScore), WIDTH / 2 - 66, boxMidY + 4);
  ctx.fillText(String(awayScore), WIDTH / 2 + 66, boxMidY + 4);

  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.font = '700 60px "Oswald", sans-serif';
  ctx.fillText('–', WIDTH / 2, boxMidY);
  ctx.restore();

  // 5. Footer separated by crisp 2px #3f3b3e hairline
  const footerLineY = HEIGHT - 98;
  ctx.fillStyle = '#3f3b3e';
  ctx.fillRect(padX, footerLineY, WIDTH - padX * 2, 2);

  const compText = String(competition || (isHome ? 'DOMICILE' : 'EXTÉRIEUR')).replace(/[•·]/g, ' · ');
  const dateText = formatDateFr(new Date(date));
  const stadiumText = stadium || (isHome ? 'Roazhon Park' : `Stade de ${opponent}`);

  ctx.fillStyle = META;
  ctx.font = '400 17px "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${compText} · ${dateText} · ${stadiumText}`, padX, footerLineY + 26);

  // Bottom row: Predictor avatar + caption left, host/brand right
  const bottomY = footerLineY + 60;
  let textStartX = padX;
  if (predictorAvatar) {
    const avR = 16;
    const avCX = padX + avR;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCX, bottomY, avR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(predictorAvatar, avCX - avR, bottomY - avR, avR * 2, avR * 2);
    ctx.restore();
    ctx.strokeStyle = RED;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(avCX, bottomY, avR, 0, Math.PI * 2);
    ctx.stroke();
    textStartX = padX + avR * 2 + 12;
  }

  ctx.fillStyle = MUTED;
  ctx.font = '400 16px "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    username ? `${username} · Pronostic modifiable jusqu'au coup d'envoi` : 'Pronostic modifiable jusqu\'au coup d\'envoi',
    textStartX,
    bottomY
  );

  ctx.fillStyle = LIGHT;
  ctx.font = '600 16px "Inter", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(BRAND.footer || 'Stade Rennais F.C.', WIDTH - padX, bottomY);

  return await canvas.encode('png');
}

/**
 * Loads a user's avatar image, falling back to a custom placeholder if it fails.
 */
async function loadAvatar(url) {
  if (!url) {
    const canvas = createCanvas(140, 140);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#E30613';
    ctx.beginPath();
    ctx.arc(70, 70, 70, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const buf = await res.arrayBuffer();
    return await loadImage(Buffer.from(buf));
  } catch (err) {
    const canvas = createCanvas(140, 140);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#E30613';
    ctx.beginPath();
    ctx.arc(70, 70, 70, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }
}

/**
 * Dynamically generates a beautiful graphics card showing a user's rank/profile stats.
 */
export async function generateRankCardImage({
  username,
  avatarUrl,
  level,
  standing,
  totalXp,
  xpInLevel,
  xpForNext,
  divisionName,
  divisionEmoji,
  messageCount,
  voiceMinutes,
  reactionCount,
}) {
  const canvas = createCanvas(800, 360);
  const ctx = canvas.getContext('2d');

  // 1. Draw Background Gradient
  const grad = ctx.createLinearGradient(0, 0, 800, 360);
  grad.addColorStop(0, '#0E0E0E');
  grad.addColorStop(1, '#111113');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 800, 360);

  // Draw a glowing green border
  ctx.strokeStyle = '#E30613';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 794, 354);

  // Add some glowing overlay circles in the corners for depth
  ctx.fillStyle = 'rgba(34, 197, 94, 0.04)';
  ctx.beginPath();
  ctx.arc(0, 0, 300, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(800, 360, 200, 0, Math.PI * 2);
  ctx.fill();

  // 2. Load and Draw circular Avatar
  const avatarImg = await loadAvatar(avatarUrl);
  ctx.save();
  ctx.beginPath();
  ctx.arc(100, 150, 60, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(avatarImg, 40, 90, 120, 120);
  ctx.restore();

  // Draw avatar ring
  ctx.strokeStyle = '#E30613';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(100, 150, 62, 0, Math.PI * 2);
  ctx.stroke();

  // 3. Draw Username and Division
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(username, 190, 125);

  ctx.fillStyle = '#E30613';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(divisionName, 190, 165);

  // 4. Draw Badges (Niveau and Classement)
  // Level Badge
  ctx.fillStyle = '#111113';
  ctx.fillRect(570, 75, 100, 65);
  ctx.strokeStyle = '#E30613';
  ctx.lineWidth = 2;
  ctx.strokeRect(570, 75, 100, 65);

  ctx.fillStyle = '#F7F4EF';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NIVEAU', 620, 95);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(level.toString(), 620, 130);

  // Standing Badge
  ctx.fillStyle = '#111113';
  ctx.fillRect(680, 75, 100, 65);
  ctx.strokeRect(680, 75, 100, 65);

  ctx.fillStyle = '#F7F4EF';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('RANG', 730, 95);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`#${standing}`, 730, 130);

  // 5. Progress Bar
  const barX = 190;
  const barY = 195;
  const barW = 590;
  const barH = 26;

  // Background of progress bar
  ctx.fillStyle = '#0E0E0E';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.strokeStyle = '#E30613';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(barX, barY, barW, barH);

  // Filled part
  const pct = Math.min(100, Math.floor((xpInLevel / xpForNext) * 100)) / 100;
  ctx.fillStyle = '#E30613';
  ctx.fillRect(barX + 2, barY + 2, Math.max(0, (barW - 4) * pct), barH - 4);

  // Text inside progress bar
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`${xpInLevel.toLocaleString('fr-FR')} / ${xpForNext.toLocaleString('fr-FR')} XP (${Math.round(pct * 100)}%)`, barX + barW / 2, barY + barH / 2);

  // 6. Draw Stats Row at the bottom
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px sans-serif';
  ctx.textBaseline = 'middle';

  // Total XP
  ctx.textAlign = 'left';
  ctx.fillText(`XP Total : ${totalXp.toLocaleString('fr-FR')}`, 50, 290);

  // Messages
  ctx.textAlign = 'left';
  ctx.fillText(`Messages : ${messageCount.toLocaleString('fr-FR')}`, 260, 290);

  // Voice
  function formatVoice(min) {
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)}h ${min % 60}m`;
  }
  ctx.fillText(`Vocal : ${formatVoice(voiceMinutes)}`, 480, 290);

  // Reactions
  ctx.fillText(`Reactions : ${reactionCount.toLocaleString('fr-FR')}`, 660, 290);

  return await canvas.encode('png');
}
