/**
 * Alertes opérationnelles via webhook Discord.
 *
 * Objectif : être prévenu d'un crash ou d'une tâche cron muette sans ajouter
 * de dépendance. Si `ALERT_WEBHOOK_URL` est absent, tout est silencieux.
 * Les envois sont limités par clé pour éviter de spammer le salon.
 */

import { logger } from './logger.js';

const THROTTLE_MS = 10 * 60 * 1000;
const lastSentAt = new Map();

export function isAlertConfigured() {
  return Boolean(process.env.ALERT_WEBHOOK_URL);
}

/** Réinitialise le throttle (tests). */
export function resetAlertThrottle() {
  lastSentAt.clear();
}

/**
 * Envoie une alerte si le webhook est configuré et si la clé n'a pas déjà
 * alerté dans les 10 dernières minutes.
 *
 * @param {string} key identifiant de déduplication (ex: "task:syncMatches")
 * @param {string} title
 * @param {string} [description]
 * @param {Date} [now]
 * @returns {Promise<boolean>} true si envoyée
 */
export async function sendAlert(key, title, description = '', now = new Date()) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return false;

  const last = lastSentAt.get(key) ?? 0;
  if (now.getTime() - last < THROTTLE_MS) return false;
  lastSentAt.set(key, now.getTime());

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Erminig · alerte',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: String(title).slice(0, 250),
          description: String(description || 'Aucun détail disponible.').slice(0, 1800),
          color: 0xE30613,
          timestamp: now.toISOString(),
          footer: { text: 'Erminig · supervision' },
        }],
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      logger.warn(`[alert] webhook HTTP ${response.status} (${key})`);
      return false;
    }
    return true;
  } catch (error) {
    logger.warn(`[alert] envoi impossible (${key}) : ${error.message}`);
    return false;
  }
}

/**
 * Exécute une tâche en isolant les erreurs : log + alerte, jamais de throw.
 *
 * @template T
 * @param {string} name
 * @param {() => Promise<T>} task
 * @returns {Promise<T|null>}
 */
export async function safeTask(name, task) {
  try {
    return await task();
  } catch (error) {
    logger.error(`[task:${name}] échec :`, error);
    await sendAlert(`task:${name}`, `Tâche en échec : ${name}`, error?.message || String(error));
    return null;
  }
}
