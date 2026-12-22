import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIdList, allowedGuildIds, isGuildAllowed, intEnv,
  secretFingerprint, secretPitfalls, roazhonTribuneIssues, botPrefix,
} from '../src/utils/env.js';
import {
  isRoazhonTribuneConfigured,
  getRoazhonAccountLinkUrl,
} from '../src/utils/roazhonTribuneApi.js';
import {
  retentionCutoff, backupFileName, filesToPrune, DAY_MS,
} from '../src/modules/ops/policy.js';
import { resetAlertThrottle, sendAlert } from '../src/utils/alerts.js';

test('parseIdList nettoie les espaces et les entrées vides', () => {
  assert.deepEqual(parseIdList(' 123, 456 ,, '), ['123', '456']);
  assert.deepEqual(parseIdList(''), []);
  assert.deepEqual(parseIdList(undefined), []);
});

test('la liste blanche accepte tout si elle est vide', () => {
  const saved = { allowed: process.env.ALLOWED_GUILD_IDS, guild: process.env.GUILD_ID };
  delete process.env.ALLOWED_GUILD_IDS;
  delete process.env.GUILD_ID;
  assert.deepEqual(allowedGuildIds(), []);
  assert.equal(isGuildAllowed('999'), true);

  process.env.ALLOWED_GUILD_IDS = '111, 222';
  assert.deepEqual(allowedGuildIds(), ['111', '222']);
  assert.equal(isGuildAllowed('111'), true);
  assert.equal(isGuildAllowed(222), true);
  assert.equal(isGuildAllowed('333'), false);

  process.env.ALLOWED_GUILD_IDS = saved.allowed ?? '';
  if (saved.guild === undefined) delete process.env.GUILD_ID;
  else process.env.GUILD_ID = saved.guild;
});

test('ALLOWED_GUILD_IDS est prioritaire sur GUILD_ID', () => {
  const saved = { allowed: process.env.ALLOWED_GUILD_IDS, guild: process.env.GUILD_ID };
  process.env.ALLOWED_GUILD_IDS = '111,222';
  process.env.GUILD_ID = '333';
  assert.deepEqual(allowedGuildIds(), ['111', '222']);
  if (saved.allowed === undefined) delete process.env.ALLOWED_GUILD_IDS;
  else process.env.ALLOWED_GUILD_IDS = saved.allowed;
  if (saved.guild === undefined) delete process.env.GUILD_ID;
  else process.env.GUILD_ID = saved.guild;
});

test('intEnv retombe sur la valeur par défaut si invalide', () => {
  const saved = process.env.TEST_INT_ENV;
  process.env.TEST_INT_ENV = '42';
  assert.equal(intEnv('TEST_INT_ENV', 7), 42);
  process.env.TEST_INT_ENV = '-3';
  assert.equal(intEnv('TEST_INT_ENV', 7), 7);
  process.env.TEST_INT_ENV = 'abc';
  assert.equal(intEnv('TEST_INT_ENV', 7), 7);
  if (saved === undefined) delete process.env.TEST_INT_ENV;
  else process.env.TEST_INT_ENV = saved;
});

test('retentionCutoff recule du bon nombre de jours', () => {
  const now = new Date('2026-11-05T12:00:00.000Z');
  assert.equal(retentionCutoff(30, now).getTime(), now.getTime() - 30 * DAY_MS);
});

test('backupFileName est triable chronologiquement', () => {
  const a = backupFileName(new Date('2026-11-05T04:00:00.000Z'));
  const b = backupFileName(new Date('2026-11-06T04:00:00.000Z'));
  assert.match(a, /^erminig-2026-11-05T04-00-00-000Z\.db$/);
  assert.ok(a < b);
});

test('filesToPrune garde les plus récents et supprime le reste', () => {
  const files = ['erminig-2026-11-01.db', 'erminig-2026-11-03.db', 'erminig-2026-11-02.db'];
  assert.deepEqual(filesToPrune(files, 2), ['erminig-2026-11-01.db']);
  assert.deepEqual(filesToPrune(files, 5), []);
  assert.deepEqual(filesToPrune(files, 0), ['erminig-2026-11-03.db', 'erminig-2026-11-02.db', 'erminig-2026-11-01.db']);
});

test('sendAlert est silencieux sans webhook', async () => {
  const saved = process.env.ALERT_WEBHOOK_URL;
  delete process.env.ALERT_WEBHOOK_URL;
  resetAlertThrottle();
  assert.equal(await sendAlert('test', 'titre'), false);
  if (saved !== undefined) process.env.ALERT_WEBHOOK_URL = saved;
});

test('sendAlert limite les doublons sur la même clé', async () => {
  const saved = process.env.ALERT_WEBHOOK_URL;
  const savedFetch = globalThis.fetch;
  let calls = 0;
  process.env.ALERT_WEBHOOK_URL = 'https://example.invalid/webhook';
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: true, status: 204 };
  };

  resetAlertThrottle();
  const now = new Date('2026-11-05T12:00:00.000Z');
  assert.equal(await sendAlert('throttle', 'Titre', 'détail', now), true);
  assert.equal(await sendAlert('throttle', 'Titre', 'détail', new Date(now.getTime() + 1000)), false);
  assert.equal(await sendAlert('autre', 'Titre', 'détail', new Date(now.getTime() + 1000)), true);
  assert.equal(calls, 2);

  globalThis.fetch = savedFetch;
  resetAlertThrottle();
  if (saved === undefined) delete process.env.ALERT_WEBHOOK_URL;
  else process.env.ALERT_WEBHOOK_URL = saved;
});

test('secretFingerprint ne divulgue jamais le secret', () => {
  const secret = 'un-secret-de-test-tres-long';
  const fingerprint = secretFingerprint(secret);
  assert.ok(fingerprint.includes(`${secret.length} caractères`));
  assert.match(fingerprint, /empreinte [0-9a-f]{12}$/);
  assert.ok(!fingerprint.includes(secret));
  // Empreinte stable, et différente dès qu'un caractère change.
  assert.equal(secretFingerprint(secret), fingerprint);
  assert.notEqual(secretFingerprint(`${secret}x`), fingerprint);
  assert.equal(secretFingerprint(''), 'aucun secret configuré');
});

test('secretPitfalls repère les pièges de copier-coller', () => {
  assert.deepEqual(secretPitfalls('valeur-nette'), []);
  assert.match(secretPitfalls(' valeur')[0], /début\/fin/);
  assert.match(secretPitfalls('valeur\n')[0], /début\/fin/);
  assert.match(secretPitfalls('"valeur"')[0], /guillemets/);
  assert.match(secretPitfalls('deux mots')[0], /intérieur/);
  assert.deepEqual(secretPitfalls(''), []);
});

test('roazhonTribuneIssues est vide sans URL et signale un secret manquant si URL définie', () => {
  assert.deepEqual(roazhonTribuneIssues({ url: '', secret: 'x' }), []);
  assert.deepEqual(roazhonTribuneIssues({}), []);
  assert.match(
    roazhonTribuneIssues({ url: 'https://exemple.fr', secret: '' })[0],
    /ROAZHON_TRIBUNE_SECRET est vide/
  );
  assert.deepEqual(roazhonTribuneIssues({ url: 'https://exemple.fr', secret: 'x' }), []);
});

test('botPrefix retourne ! par défaut et respecte BOT_PREFIX', () => {
  const saved = process.env.BOT_PREFIX;
  try {
    delete process.env.BOT_PREFIX;
    assert.equal(botPrefix(), '!');

    process.env.BOT_PREFIX = '   ';
    assert.equal(botPrefix(), '!');

    process.env.BOT_PREFIX = ' ? ';
    assert.equal(botPrefix(), '?');
  } finally {
    if (saved === undefined) delete process.env.BOT_PREFIX;
    else process.env.BOT_PREFIX = saved;
  }
});

test('isRoazhonTribuneConfigured est false sans URL et getRoazhonAccountLinkUrl gère les replis', () => {
  const savedLink = process.env.ROAZHON_TRIBUNE_LINK_URL;
  const savedPublic = process.env.ROAZHON_TRIBUNE_PUBLIC_URL;
  try {
    assert.equal(isRoazhonTribuneConfigured(), Boolean(process.env.ROAZHON_TRIBUNE_URL?.replace(/\/+$/, '')));

    delete process.env.ROAZHON_TRIBUNE_LINK_URL;
    delete process.env.ROAZHON_TRIBUNE_PUBLIC_URL;
    assert.equal(
      getRoazhonAccountLinkUrl(),
      process.env.ROAZHON_TRIBUNE_URL
        ? `${process.env.ROAZHON_TRIBUNE_URL.replace(/\/+$/, '')}/compte`
        : null
    );

    process.env.ROAZHON_TRIBUNE_PUBLIC_URL = 'https://exemple.fr///';
    assert.equal(getRoazhonAccountLinkUrl(), 'https://exemple.fr/compte');

    process.env.ROAZHON_TRIBUNE_LINK_URL = 'https://exemple.fr/liaison';
    assert.equal(getRoazhonAccountLinkUrl(), 'https://exemple.fr/liaison');
  } finally {
    if (savedLink === undefined) delete process.env.ROAZHON_TRIBUNE_LINK_URL;
    else process.env.ROAZHON_TRIBUNE_LINK_URL = savedLink;
    if (savedPublic === undefined) delete process.env.ROAZHON_TRIBUNE_PUBLIC_URL;
    else process.env.ROAZHON_TRIBUNE_PUBLIC_URL = savedPublic;
  }
});
