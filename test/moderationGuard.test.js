import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { moderationBlock } from '../src/utils/moderationGuard.js';

const both = PermissionFlagsBits.KickMembers;

test('le bot refuse si son rôle n’est pas au-dessus de la cible', () => {
  const reason = moderationBlock({
    action: 'kick',
    moderatorId: 'mod',
    targetId: 'user',
    moderatorHighest: 10,
    targetHighest: 5,
    botHighest: 5,
    moderatorPermissions: both,
    botPermissions: both,
  });
  assert.match(reason, /rôle du bot|Mon rôle/i);
});

test('un modérateur ne peut pas expulser quelqu’un au-dessus de lui', () => {
  const reason = moderationBlock({
    action: 'kick',
    moderatorId: 'mod',
    targetId: 'user',
    moderatorHighest: 4,
    targetHighest: 6,
    botHighest: 20,
    moderatorPermissions: both,
    botPermissions: both,
  });
  assert.match(reason, /au-dessus du tien/);
});

test('le propriétaire du serveur ne peut pas être sanctionné', () => {
  const reason = moderationBlock({
    action: 'ban',
    moderatorId: 'mod',
    targetId: 'owner',
    targetIsOwner: true,
    moderatorHighest: 50,
    targetHighest: 0,
    botHighest: 40,
    moderatorPermissions: PermissionFlagsBits.BanMembers,
    botPermissions: PermissionFlagsBits.BanMembers,
  });
  assert.match(reason, /propriétaire/);
});

test('une expulsion est possible quand les permissions et la hiérarchie sont bonnes', () => {
  assert.equal(moderationBlock({
    action: 'kick',
    moderatorId: 'mod',
    targetId: 'user',
    moderatorHighest: 10,
    targetHighest: 4,
    botHighest: 20,
    moderatorPermissions: both,
    botPermissions: both,
  }), null);
});
