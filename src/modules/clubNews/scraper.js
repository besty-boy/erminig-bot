import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { cardEmbed } from '../../utils/embeds.js';
import { extractClubArticles } from './parseArticles.js';

const DEFAULT_URL = 'https://www.staderennais.com/actualites';
const MAX_POSTS_PER_RUN = 3;
const USER_AGENT = 'Mozilla/5.0 (compatible; SRFCBot/1.0; +https://github.com)';

// Cache mémoire léger pour les requêtes conditionnelles HTTP (ETag / Last-Modified)
const httpCache = new Map();

/**
 * Trie les articles du plus récent au plus ancien.
 * Utilise `publishedAt` si présent, sinon préserve l'ordre du DOM.
 */
function sortNewestFirst(articles) {
  return articles
    .map((article, index) => ({
      article,
      index,
      ts: article.publishedAt ? Date.parse(article.publishedAt) : Number.NaN,
    }))
    .sort((a, b) => {
      const aHasDate = Number.isFinite(a.ts);
      const bHasDate = Number.isFinite(b.ts);
      if (aHasDate && bHasDate && a.ts !== b.ts) return b.ts - a.ts;
      if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
      return a.index - b.index;
    })
    .map((entry) => entry.article);
}

/**
 * Récupère les actualités du site officiel du club et les publie par serveur.
 * Si la page est vide, en erreur (429/5xx) ou inchangée (304) : on ne publie rien.
 */
export async function scrapeClubNews(client) {
  const url = process.env.CLUB_WEBSITE_URL || DEFAULT_URL;
  logger.info(`Scraping des actualités club : ${url}`);

  const cached = httpCache.get(url);
  const headers = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html',
  };
  if (cached?.etag) headers['If-None-Match'] = cached.etag;
  if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified;

  let html;
  try {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });

    if (response.status === 304) {
      logger.info('Actualités club inchangées (HTTP 304).');
      return;
    }

    if (response.status === 429 || response.status >= 500) {
      logger.warn(`Actualités club temporairement indisponibles (HTTP ${response.status}). Cycle ignoré.`);
      return;
    }

    if (!response.ok) {
      logger.error(`Actualités club injoignables (HTTP ${response.status}). Aucun article publié.`);
      return;
    }

    const etag = response.headers.get('etag');
    const lastModified = response.headers.get('last-modified');
    if (etag || lastModified) {
      httpCache.set(url, { etag, lastModified });
    }

    html = await response.text();
  } catch (error) {
    logger.error(`Actualités club injoignables : ${error.message}. Aucun article publié.`);
    return;
  }

  const extracted = extractClubArticles(html, url);
  if (extracted.length === 0) {
    logger.warn('Aucun article reconnu sur la page du club. Rien n\'est publié.');
    return;
  }

  const articles = sortNewestFirst(extracted);
  logger.info(`Scraper club : ${articles.length} article(s) reconnu(s).`);

  const guildsConfig = await prisma.guild.findMany({
    where: { newsChannelId: { not: null }, leftAt: null },
    select: { id: true, newsChannelId: true },
  });
  if (guildsConfig.length === 0) {
    logger.info('Salon actu club non configuré — les articles ne sont pas marqués comme publiés.');
    return;
  }

  const articleUrls = articles.map((article) => article.link);

  for (const config of guildsConfig) {
    const guild = await client.guilds.fetch(config.id).catch(() => null);
    if (!guild) continue;
    const channel = await guild.channels.fetch(config.newsChannelId).catch(() => null);
    if (!channel?.isTextBased()) continue;

    // Garde premier lancement : si aucun article n'a encore été enregistré pour cette guild,
    // on marque les articles existants comme vus sans spammer le salon.
    const existingCount = await prisma.clubNewsPosted.count({ where: { guildId: config.id } });
    if (existingCount === 0) {
      for (const article of articles) {
        await prisma.clubNewsPosted.create({
          data: { guildId: config.id, sourceUrl: article.link },
        }).catch(() => {});
      }
      logger.info(`Actu club : premier lancement sur ${config.id}, ${articles.length} article(s) initialisé(s) sans envoi.`);
      continue;
    }

    const postedRows = await prisma.clubNewsPosted.findMany({
      where: {
        guildId: config.id,
        sourceUrl: { in: articleUrls },
      },
      select: { sourceUrl: true },
    });
    const postedUrls = new Set(postedRows.map((row) => row.sourceUrl));
    const fresh = articles.filter((article) => !postedUrls.has(article.link));
    if (fresh.length === 0) continue;

    // `articles` est trié du plus récent au plus ancien : on garde les MAX_POSTS_PER_RUN plus récents
    // pour l'envoi, puis on les publie du plus ancien au plus récent pour la lecture sur Discord.
    const toSend = fresh.slice(0, MAX_POSTS_PER_RUN).reverse();
    const toMarkOnly = fresh.slice(MAX_POSTS_PER_RUN);

    for (const article of toSend) {
      const embed = cardEmbed(article.title, article.dateInfo || 'Actualité du site officiel du club.')
        .setURL(article.link);
      if (article.image) embed.setImage(article.image);

      try {
        await channel.send({ embeds: [embed] });
      } catch (error) {
        logger.error(`Envoi actu club impossible dans ${channel.id} :`, error);
        continue;
      }

      await prisma.clubNewsPosted.create({
        data: { guildId: config.id, sourceUrl: article.link },
      }).catch((error) => {
        if (error?.code !== 'P2002') {
          logger.error('Enregistrement actu club impossible :', error);
        }
      });
    }

    for (const article of toMarkOnly) {
      await prisma.clubNewsPosted.create({
        data: { guildId: config.id, sourceUrl: article.link },
      }).catch(() => {});
    }
  }
}
