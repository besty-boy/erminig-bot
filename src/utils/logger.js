/**
 * Simple logger utility with timestamps and levels.
 * Can be replaced by Winston/Pino later for file logging, rotation, etc.
 *
 * Persiste aussi dans logs/bot.log (append) quand LOG_FILE n'est pas
 * désactivé — utile pour le diagnostic après incident.
 */

import fs from 'fs';
import path from 'path';

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

const LOG_FILE_ENABLED = process.env.LOG_FILE !== 'false';
const MAX_LOG_BYTES = 1_000_000; // rotation simple à 1 Mo

let logStream = null;
let rotationCheckInterval = null;

if (LOG_FILE_ENABLED) {
  try {
    const logDir = path.join(process.cwd(), 'logs');
    const logFile = path.join(logDir, 'bot.log');

    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    // Rotation initiale si le fichier est déjà trop gros au démarrage
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_LOG_BYTES) {
      fs.renameSync(logFile, `${logFile}.old`);
    }

    logStream = fs.createWriteStream(logFile, { flags: 'a' });
    logStream.on('error', () => {}); // Ignorer les erreurs de flux silencieusement

    // Vérifier la taille périodiquement au lieu de bloquer à chaque écriture
    rotationCheckInterval = setInterval(() => {
      try {
        if (!fs.existsSync(logFile)) return;
        const stats = fs.statSync(logFile);
        if (stats.size > MAX_LOG_BYTES) {
          if (logStream) logStream.end();
          fs.renameSync(logFile, `${logFile}.old`);
          logStream = fs.createWriteStream(logFile, { flags: 'a' });
          logStream.on('error', () => {});
        }
      } catch {
        // Ignorer les erreurs lors de la rotation pour ne pas casser le bot
      }
    }, 60000).unref(); // unref() évite de bloquer la fermeture du processus Node.js
  } catch {
    // Le logging fichier ne doit jamais casser le bot
    logStream = null;
  }
}

function timestamp() {
  return new Date().toISOString();
}

function formatMessage(level, color, message, ...args) {
  const ts = `${COLORS.gray}${timestamp()}${COLORS.reset}`;
  const lvl = `${color}[${level}]${COLORS.reset}`;
  console.log(`${ts} ${lvl} ${message}`, ...args);
  appendToFile(level, message, ...args);
}

function appendToFile(level, message, ...args) {
  if (!logStream) return;
  try {
    const line = `[${timestamp()}] [${level}] ${message} ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`;
    logStream.write(line);
  } catch {
    // Le logging fichier ne doit jamais casser le bot
  }
}

export const logger = {
  info(message, ...args) {
    formatMessage('INFO', COLORS.cyan, message, ...args);
  },

  success(message, ...args) {
    formatMessage('OK', COLORS.green, message, ...args);
  },

  warn(message, ...args) {
    formatMessage('WARN', COLORS.yellow, message, ...args);
  },

  error(message, ...args) {
    formatMessage('ERROR', COLORS.red, message, ...args);
  },

  debug(message, ...args) {
    if (process.env.NODE_ENV === 'development') {
      formatMessage('DEBUG', COLORS.gray, message, ...args);
    }
  },

  close() {
    if (rotationCheckInterval) {
      clearInterval(rotationCheckInterval);
      rotationCheckInterval = null;
    }
    if (logStream) {
      logStream.end();
      logStream = null;
    }
  }
};
