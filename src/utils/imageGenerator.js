import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Path to assets
const TEMPLATE_PATH = path.join(__dirname, '..', 'assets', 'prediction_template.jpg');
const RENNES_LOGO_PATH = path.join(__dirname, '..', 'assets', 'rennes_logo.png');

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
 * Generates the prediction confirmation card.
 * @param {Object} options
 * @param {string} options.opponent Name of the opponent
 * @param {string} options.opponentLogoUrl Logo of the opponent
 * @param {string} options.stadium Stadium name
 * @param {Date} options.date Match date
 * @param {number} options.scoreRennes Predicted score for Rennes
 * @param {number} options.scoreOpponent Predicted score for opponent
 * @param {boolean} options.isHome Whether Stade Rennais is playing at home
 * @returns {Promise<Buffer>} The generated PNG buffer
 */
export async function generatePredictionCard({
  opponent,
  opponentLogoUrl,
  stadium,
  date,
  scoreRennes,
  scoreOpponent,
  isHome,
}) {
  // Load background and Rennes logo
  const templateImg = await loadImage(TEMPLATE_PATH);
  const rennesLogo = await loadImage(RENNES_LOGO_PATH);
  
  // Load opponent logo
  const opponentLogo = await loadLogo(opponentLogoUrl, opponent);

  // Create canvas (731x1024)
  const canvas = createCanvas(731, 1024);
  const ctx = canvas.getContext('2d');

  // 1. Draw template background
  ctx.drawImage(templateImg, 0, 0, 731, 1024);

  // 2. Draw logos to the left and right of the central "VS"
  // Left logo: centered around X = 211.5, Y = 463.5
  // Right logo: centered around X = 530.5, Y = 463.5
  const leftLogo = isHome ? rennesLogo : opponentLogo;
  const rightLogo = isHome ? opponentLogo : rennesLogo;

  function drawFittedLogo(logo, centerX, centerY, maxSize = 125) {
    if (!logo) return;
    const width = logo.width || maxSize;
    const height = logo.height || maxSize;
    const scale = Math.min(maxSize / width, maxSize / height);
    const drawW = width * scale;
    const drawH = height * scale;
    ctx.drawImage(logo, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
  }

  drawFittedLogo(leftLogo, 211.5, 463.5, 125);
  drawFittedLogo(rightLogo, 530.5, 463.5, 125);

  // 3. Draw team names above the red guide lines on the white brush
  const leftName = (isHome ? 'Stade Rennais' : opponent).toUpperCase();
  const rightName = (isHome ? opponent : 'Stade Rennais').toUpperCase();

  ctx.fillStyle = '#0a0a0a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  function drawTeamName(text, cx, cy, maxW = 145) {
    let size = 15;
    ctx.font = `bold ${size}px "Arial", "Helvetica Neue", sans-serif`;
    while (ctx.measureText(text).width > maxW && size > 9) {
      size--;
      ctx.font = `bold ${size}px "Arial", "Helvetica Neue", sans-serif`;
    }
    ctx.fillText(text, cx, cy);
  }

  drawTeamName(leftName, 211.5, 570);
  drawTeamName(rightName, 530.5, 570);

  // 4. Draw scores on the white brush background below red guide lines
  const homeScore = isHome ? scoreRennes : scoreOpponent;
  const awayScore = isHome ? scoreOpponent : scoreRennes;

  ctx.fillStyle = '#0a0a0a';
  ctx.font = 'bold 78px "Arial", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillText(homeScore.toString(), 211.5, 642);
  ctx.fillText(awayScore.toString(), 530.5, 642);

  // Center dash between scores
  ctx.fillStyle = '#E30613';
  ctx.font = 'bold 48px "Arial", "Helvetica Neue", sans-serif';
  ctx.fillText('-', 366.5, 638);

  // 5. Match Info inside pre-designed bottom pill (Date on left, Stadium on right)
  // Date: between calendar icon and central divider
  const dateText = formatDateFr(new Date(date));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px "Arial", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateText, 280, 727);

  // Stadium: between central divider and pin icon / right edge
  const stadiumText = stadium || (isHome ? 'Roazhon Park' : `Stade de ${opponent}`);
  let stadiumSize = 15;
  ctx.font = `bold ${stadiumSize}px "Arial", "Helvetica Neue", sans-serif`;
  const maxStadiumWidth = 155;
  while (ctx.measureText(stadiumText).width > maxStadiumWidth && stadiumSize > 10) {
    stadiumSize--;
    ctx.font = `bold ${stadiumSize}px "Arial", "Helvetica Neue", sans-serif`;
  }
  ctx.fillText(stadiumText, 512, 727);

  // Return PNG buffer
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
