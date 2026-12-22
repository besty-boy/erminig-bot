import { test } from 'node:test';
import assert from 'node:assert/strict';
import { silenceFlagsForFinishedImport, ANNOUNCE_WINDOW_MS } from '../src/utils/announcePolicy.js';

const now = Date.parse('2026-11-05T18:00:00.000Z');

test('un match déjà suivi qui se termine n’est pas réduit au silence', () => {
  assert.equal(silenceFlagsForFinishedImport({
    existingStatus: 'scheduled',
    matchDate: '2026-11-05T16:00:00.000Z',
    now,
    finished: true,
  }), null);
});

test('un match historique importé pour la première fois ne déclenche pas d’annonces', () => {
  const flags = silenceFlagsForFinishedImport({
    existingStatus: null,
    matchDate: new Date(now - ANNOUNCE_WINDOW_MS - 60_000).toISOString(),
    now,
    finished: true,
  });
  assert.equal(flags.fullTimeSent, true);
  assert.equal(flags.predictionResultsSent, true);
  assert.equal(flags.mvpClosed, true);
});

test('un match terminé depuis peu et encore inconnu doit être annoncé', () => {
  assert.equal(silenceFlagsForFinishedImport({
    existingStatus: null,
    matchDate: new Date(now - 60 * 60 * 1000).toISOString(),
    now,
    finished: true,
  }), null);
});

test('un match déjà terminé et déjà en base ne voit pas ses drapeaux réécrits', () => {
  assert.equal(silenceFlagsForFinishedImport({
    existingStatus: 'finished',
    matchDate: '2026-11-05T16:00:00.000Z',
    now,
    finished: true,
  }), null);
});
