import 'dotenv/config';
import { secretFingerprint, secretPitfalls } from '../src/utils/env.js';

/**
 * Vérification optionnelle de l'API externe de pronostics — `npm run api:check`
 *
 * Ce bot fonctionne en autonomie sans API externe. Si vous activez la synchro
 * optionnelle des pronostics (`ROAZHON_TRIBUNE_URL` + `ROAZHON_TRIBUNE_SECRET`),
 * ce script appelle `/api/bot/matches?upcoming=true` et affiche le code HTTP.
 *
 * Il n'affiche jamais le secret en clair : seulement sa longueur et une
 * empreinte SHA-256 tronquée.
 *
 * Tester une autre valeur sans modifier `.env` :
 *   ROAZHON_TRIBUNE_SECRET='la-valeur' npm run api:check
 */

const base = (process.env.ROAZHON_TRIBUNE_URL || '').replace(/\/+$/, '');

if (!base) {
  console.log('ℹ️  ROAZHON_TRIBUNE_URL n’est pas défini dans .env (intégration optionnelle désactivée).');
  console.log('   Le bot fonctionne normalement avec sa base locale SQLite et les APIs football configurées.');
} else {
  const url = `${base}/api/bot/matches?upcoming=true`;

  const candidates = [
    process.env.ROAZHON_TRIBUNE_SECRET || process.env.DISCORD_BOT_SECRET || '',
    ...process.argv.slice(2),
  ].filter((value, index, all) => all.indexOf(value) === index);

  console.log(`URL      : ${url}`);

  for (const secret of candidates) {
    console.log('');
    console.log(`Secret   : ${secretFingerprint(secret)}`);
    const pitfalls = secretPitfalls(secret);
    if (pitfalls.length > 0) {
      console.log(`⚠️  Valeur suspecte : ${pitfalls.join(', ')}`);
    }

    try {
      const res = await fetch(url, {
        headers: secret
          ? { 'x-bot-key': secret, Authorization: `Bearer ${secret}` }
          : {},
      });
      const body = await res.text();

      console.log(`HTTP     : ${res.status}`);
      console.log(`Réponse  : ${body.slice(0, 300)}`);

      if (res.status === 401) {
        console.log('');
        console.log('L’API distante refuse ce secret.');
        console.log('Vérifiez que ROAZHON_TRIBUNE_SECRET correspond au secret attendu côté serveur.');
        process.exitCode = 1;
      } else if (!res.ok) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error(`❌ Requête impossible : ${error.message}`);
      process.exitCode = 1;
    }
  }
}
