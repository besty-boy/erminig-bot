import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  competitionLabel,
  statusLabel,
  scoreLabel,
  kickoffLabel,
  resolveClubLogoId,
  isRennesTeam,
} from '../src/utils/matchCard.js';

test('competitionLabel reprend le format du site', () => {
  assert.equal(competitionLabel('L1 • J10'), 'L1 · J10');
  assert.equal(competitionLabel('Ligue Europa'), 'LIGUE EUROPA');
  assert.equal(competitionLabel(''), 'LIGUE 1');
  assert.equal(competitionLabel(null), 'LIGUE 1');
});

test('statusLabel traduit les statuts de l’API', () => {
  assert.equal(statusLabel('upcoming'), 'À VENIR');
  assert.equal(statusLabel('finished'), 'TERMINÉ');
  assert.equal(statusLabel('live'), 'EN DIRECT');
  assert.equal(statusLabel('halftime'), 'EN DIRECT');
  assert.equal(statusLabel(undefined), 'À VENIR');
});

test('scoreLabel n’affiche un score que s’il est complet', () => {
  assert.equal(scoreLabel(2, 1), '2 – 1');
  assert.equal(scoreLabel(0, 0), '0 – 0');
  assert.equal(scoreLabel(null, 1), null);
  assert.equal(scoreLabel(2, null), null);
  assert.equal(scoreLabel(undefined, undefined), null);
});

test('kickoffLabel affiche l’heure de Paris, jamais celle du serveur', () => {
  assert.equal(
    kickoffLabel('2026-11-08T14:00:00Z'),
    'Dim. 8 nov. · 15h00 (heure de Paris)'
  );
  // Été : UTC+2.
  assert.equal(
    kickoffLabel('2026-08-15T18:00:00Z'),
    'Sam. 15 août · 20h00 (heure de Paris)'
  );
  assert.equal(kickoffLabel(null), '');
  assert.equal(kickoffLabel('pas une date'), '');
});

test('resolveClubLogoId reconnaît les noms de l’API', () => {
  assert.equal(resolveClubLogoId('Stade Rennais'), 169);
  assert.equal(resolveClubLogoId('Lille OSC'), 166);
  assert.equal(resolveClubLogoId('Paris Saint-Germain FC'), 160);
  assert.equal(resolveClubLogoId('Olympique de Marseille'), 176);
  assert.equal(resolveClubLogoId('Juventus Turin'), 111);
  // Paris FC n'est pas le PSG : pas de logo inventé.
  assert.equal(resolveClubLogoId('Paris FC'), null);
  assert.equal(resolveClubLogoId('OFI Crète'), null);
  assert.equal(resolveClubLogoId(''), null);
});

test('isRennesTeam couvre le code et les noms', () => {
  assert.equal(isRennesTeam('Stade Rennais', 'SRFC'), true);
  assert.equal(isRennesTeam('Rennes', ''), true);
  assert.equal(isRennesTeam('Lille OSC', 'LOSC'), false);
  assert.equal(isRennesTeam('', ''), false);
});
