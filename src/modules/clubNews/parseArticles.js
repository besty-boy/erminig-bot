import * as cheerio from 'cheerio';

const TRACKING_PARAM_RE = /^(utm_|fbclid$|gclid$|mc_|ref$)/i;
const PARIS_TIME_ZONE = 'Europe/Paris';

/**
 * Normalise une URL d'article (supprime #hash, slash final et paramètres de suivi).
 * @param {string} rawUrl
 * @param {string} origin
 * @returns {string|null}
 */
export function normalizeArticleUrl(rawUrl, origin = 'https://www.staderennais.com') {
  if (!rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl, origin);
  } catch {
    return null;
  }
  if (!/^https?:$/i.test(parsed.protocol)) return null;
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAM_RE.test(key)) parsed.searchParams.delete(key);
  }
  if (parsed.pathname.length > 1) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }
  return parsed.href;
}

/**
 * Formate une date ISO/date valide en français (heure de Paris).
 * Retourne '' si la valeur n'est pas une date parseable.
 * @param {string} value
 * @returns {string}
 */
export function formatClubDate(value) {
  const raw = String(value || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: PARIS_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Valide qu'une URL d'image utilise bien HTTP(S).
 * @param {string|undefined|null} rawImage
 * @param {string} origin
 * @returns {string|null}
 */
function normalizeImageUrl(rawImage, origin) {
  if (!rawImage) return null;
  try {
    const parsed = new URL(rawImage, origin);
    return /^https?:$/i.test(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Vérifie que le chemin ressemble à une vraie fiche d'article sous `/actualites/<slug>`.
 */
function isArticlePath(href) {
  try {
    const { pathname } = new URL(href);
    const match = /^\/actualites\/([^/]+)/i.exec(pathname);
    if (!match) return false;
    const segment = match[1].toLowerCase();
    return segment !== 'page' && segment !== 'categorie' && segment !== 'tag';
  } catch {
    return false;
  }
}

/**
 * Extrait les articles réellement présents dans le HTML du site du club.
 * Retourne [] si rien de fiable n'est trouvé. N'invente jamais de titre.
 */
export function extractClubArticles(html, pageUrl = 'https://www.staderennais.com/actualites') {
  if (!html || typeof html !== 'string') return [];
  const $ = cheerio.load(html);
  let origin = 'https://www.staderennais.com';
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    origin = 'https://www.staderennais.com';
  }

  const articles = [];
  const seen = new Set();

  const push = (title, href, image, rawDate, minTitleLen = 4) => {
    const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
    if (!cleanTitle || cleanTitle.length < minTitleLen || !href) return;

    const fullLink = normalizeArticleUrl(href, origin);
    if (!fullLink || !isArticlePath(fullLink)) return;
    if (seen.has(fullLink)) return;
    seen.add(fullLink);

    const fullImage = normalizeImageUrl(image, origin);
    const cleanDate = String(rawDate || '').replace(/\s+/g, ' ').trim();
    const formattedDate = formatClubDate(cleanDate);
    const parsedDate = cleanDate ? new Date(cleanDate) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : null;

    articles.push({
      title: cleanTitle,
      link: fullLink,
      image: fullImage,
      dateInfo: formattedDate || cleanDate,
      publishedAt,
    });
  };

  $('.card-news').each((_, el) => {
    const card = $(el);
    const title = card.find('.card-news__title').first().text();
    const href = card.closest('a').attr('href')
      || card.parent('a').attr('href')
      || card.find('a').first().attr('href');
    const imgEl = card.find('img').first();
    const img = imgEl.attr('src') || imgEl.attr('data-src');
    const dateInfo = card.find('time').attr('datetime') || card.find('.card-news__infos').text();
    push(title, href, img, dateInfo, 4);
  });

  if (articles.length === 0) {
    $('main a[href*="/actualites/"], article a[href*="/actualites/"], a[href*="/actualites/"]').each((_, el) => {
      const node = $(el);
      if (node.closest('header, nav, footer').length > 0) return;
      const href = node.attr('href');
      const title = node.find('h2, h3').first().text() || node.attr('title');
      const imgEl = node.find('img').first();
      const img = imgEl.attr('src') || imgEl.attr('data-src');
      const dateInfo = node.find('time').attr('datetime') || '';
      push(title, href, img, dateInfo, 10);
    });
  }

  return articles;
}
