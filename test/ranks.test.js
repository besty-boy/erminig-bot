import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, getRankForLevel, getXpForLevel } from '../src/modules/levels/constants.js';

test('les paliers ne reprennent pas la pyramide amateur', () => {
  const names = RANKS.map((rank) => rank.name).join(' ');
  assert.equal(names.includes('District'), false);
  assert.equal(names.includes('Champions League'), false);
  assert.equal(getRankForLevel(0).name, 'Visiteur');
  assert.equal(getRankForLevel(15).name, 'Kop');
  assert.equal(getRankForLevel(50).name, 'Erminig');
});

test('la formule d’XP est inchangée', () => {
  assert.equal(getXpForLevel(0), 100);
  assert.equal(getXpForLevel(2), 5 * 4 + 50 * 2 + 100);
});

test('les seuils de niveau historiques sont conservés', () => {
  assert.deepEqual(RANKS.map((rank) => rank.level), [0, 5, 10, 15, 20, 25, 30, 40, 50]);
});
