import * as cheerio from 'cheerio';
import prisma from '../../database/client.js';
import { logger } from '../../utils/logger.js';
import { EmbedBuilder } from 'discord.js';

// Platform configurations
const PLATFORMS = {
  youtube: {
    name: 'YouTube',
    color: 0xFF0000,
    emoji: '🎥',
  },
  twitter: {
    name: 'Twitter / X',
    color: 0x000000,
    emoji: '🐦',
  },
  tiktok: {
    name: 'TikTok',
    color: 0x010101,
    emoji: '🎵',
  },
};

// ── Backoff des flux en échec ──
// Un flux qui échoue (URL morte, 404, non parsable) ne doit pas être re-fetché
// à chaque cycle : c'est du réseau + de la RAM gaspillés (les flux TikTok/X ne
// sont pas des RSS et échoueront toujours). On mémorise un prochain retry.
const FEED_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12h
const feedCooldowns = new Map(); // feedUrl -> timestamp du prochain retry

function isFeedInCooldown(feedUrl) {
  return (feedCooldowns.get(feedUrl) || 0) > Date.now();
}

function setFeedCooldown(feedUrl) {
  feedCooldowns.set(feedUrl, Date.now() + FEED_COOLDOWN_MS);
}

/**
 * Fetch and parse RSS/Atom feeds configured for each guild.
 */
export async function checkSocialFeeds(client) {
  try {
    const feeds = await prisma.socialFeed.findMany({
      where: { guild: { is: { leftAt: null } } },
      include: {
        guild: {
          select: {
            newsChannelId: true,
            twitterChannelId: true,
            youtubeChannelId: true,
            tiktokChannelId: true,
          },
        },
      },
    });

    if (feeds.length === 0) return;
    logger.info(`Starting social feeds check (${feeds.length} flux)...`);

    // Cache par exécution : plusieurs guilds abonnés au même flux ne déclenchent
    // qu'un seul appel HTTP (le contenu parsé est identique).
    const latestByUrl = new Map(); // feedUrl -> { title, link } | null

    for (const feed of feeds) {
      if (!feed.guild) continue;

      let channelId = null;
      if (feed.platform === 'youtube') {
        channelId = feed.guild.youtubeChannelId;
      } else if (feed.platform === 'twitter') {
        channelId = feed.guild.twitterChannelId;
      } else if (feed.platform === 'tiktok') {
        channelId = feed.guild.tiktokChannelId;
      }

      if (!channelId) continue;

      // Backoff : ne pas re-fetcher un flux récemment en échec
      if (isFeedInCooldown(feed.feedUrl)) {
        logger.debug(`[feeds] ${feed.platform} en cooldown (échec récent) — skip`);
        continue;
      }

      try {
        if (!latestByUrl.has(feed.feedUrl)) {
          latestByUrl.set(feed.feedUrl, await fetchLatestFeedItem(feed.feedUrl));
        }
        const latest = latestByUrl.get(feed.feedUrl);
        if (!latest) {
          setFeedCooldown(feed.feedUrl); // flux inaccessible/non parsable → backoff
          continue;
        }

        const { title: latestTitle, link: latestLink } = latest;

        // Check if it's new
        if (feed.lastTitle === latestTitle) continue;

        logger.success(`New social media post detected on ${feed.platform}: "${latestTitle}"`);

        // Send to guild news channel
        const guild = await client.guilds.fetch(feed.guildId).catch((e) => { logger.warn('Failed to fetch guild for social feed', e.message); return null; });
        if (guild) {
          const channel = await guild.channels.fetch(channelId).catch((e) => { logger.warn('Failed to fetch channel for social feed', e.message); return null; });
          if (channel) {
            const config = PLATFORMS[feed.platform] || { name: 'Réseaux Sociaux', color: 0x718096, emoji: '📱' };

            const embed = new EmbedBuilder()
              .setColor(config.color)
              .setTitle(`${config.emoji} Nouveau post sur ${config.name}`)
              .setURL(latestLink)
              .setDescription(`─────────────────\n**${latestTitle}**\n─────────────────\n\nRetrouve la publication en direct en cliquant sur le lien ci-dessus !`)
              .setTimestamp()
              .setFooter({ text: `⚽ Communauté • ${config.name}` });

            await channel.send({ embeds: [embed] });
          }
        }

        // Update lastTitle in DB
        await prisma.socialFeed.update({
          where: { id: feed.id },
          data: { lastTitle: latestTitle },
        });

      } catch (feedError) {
        setFeedCooldown(feed.feedUrl); // erreur réseau/parse → backoff
        logger.warn(`Error parsing social feed ${feed.id} (${feed.platform}): ${feedError.message}`);
      }
    }
  } catch (error) {
    logger.error('Failed to run social feeds check:', error);
  }
}

/** Récupère le dernier item d'un flux RSS/Atom. Retourne null si inaccessible ou non parsable. */
async function fetchLatestFeedItem(feedUrl) {
  const response = await fetch(feedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });

  if (!response.ok) {
    logger.warn(`Failed to fetch RSS feed (${feedUrl}). Status: ${response.status}`);
    return null;
  }

  const xml = await response.text();
  const $ = cheerio.load(xml, { xmlMode: true });

  // Try both RSS <item> and Atom <entry>
  const item = $('item').first();
  const entry = $('entry').first();

  let title = '';
  let link = '';

  if (item.length > 0) {
    // RSS format
    title = item.find('title').text().trim();
    link = item.find('link').text().trim();
  } else if (entry.length > 0) {
    // Atom format (e.g. YouTube)
    title = entry.find('title').text().trim();
    link = entry.find('link').attr('href') || '';
  }

  if (!title || !link) {
    logger.warn(`Could not parse elements from feed: ${feedUrl}`);
    return null;
  }

  return { title, link };
}
