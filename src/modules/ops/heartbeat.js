/**
 * Battement de cœur opérationnel.
 *
 * Écrit `logs/heartbeat.json` (lisible depuis le panel SFTP) et, si
 * `HEALTHCHECK_PING_URL` est défini, ping l'URL de supervision
 * (healthchecks.io, Better Stack, etc.).
 */

import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { logger } from '../../utils/logger.js';

export const HEARTBEAT_FILE = join('logs', 'heartbeat.json');

/**
 * @param {import('discord.js').Client} client
 * @param {Date} [now]
 * @returns {{ at: string, uptimeSec: number, guilds: number, memoryMb: number }}
 */
export function heartbeatPayload(client, now = new Date()) {
  return {
    at: now.toISOString(),
    uptimeSec: Math.round(process.uptime()),
    guilds: client?.guilds?.cache?.size ?? 0,
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  };
}

export function writeHeartbeat(client, now = new Date()) {
  const payload = heartbeatPayload(client, now);
  try {
    mkdirSync('logs', { recursive: true });
    writeFileSync(HEARTBEAT_FILE, `${JSON.stringify(payload)}\n`);
  } catch (error) {
    logger.warn(`[heartbeat] écriture impossible : ${error.message}`);
  }

  if (process.env.HEALTHCHECK_PING_URL) {
    fetch(process.env.HEALTHCHECK_PING_URL, {
      method: 'GET',
      signal: AbortSignal.timeout(10_000),
    }).catch((error) => logger.warn(`[heartbeat] ping impossible : ${error.message}`));
  }

  return payload;
}
