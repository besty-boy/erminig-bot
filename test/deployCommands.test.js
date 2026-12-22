import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSlashCommandFiles,
  collectCommands,
  deployCommands,
  resetDeploymentCache,
} from '../src/utils/deployCommands.js';
import path from 'path';

test('getSlashCommandFiles excludes staff prefix commands and includes prono.js', () => {
  const commandsDir = path.join(process.cwd(), 'src', 'commands');
  const files = getSlashCommandFiles(commandsDir);

  assert.ok(files.length >= 1, `Expected at least 1 command file, got ${files.length}`);
  assert.ok(files.some((file) => file.endsWith('/club/prono.js')), 'Should include club/prono.js');
  for (const file of files) {
    assert.ok(!file.includes('/staff/'), `File ${file} should not be in staff/`);
    assert.ok(file.endsWith('.js'), `File ${file} should end with .js`);
  }
});

test('collectCommands collects only the /prono slash command', async () => {
  const commands = await collectCommands();
  assert.equal(commands.length, 1, `Expected exactly 1 slash command (/prono), got ${commands.length}`);

  const [cmd] = commands;
  assert.equal(cmd.name, 'prono');
  assert.ok(typeof cmd.description === 'string' && cmd.description.length > 0, 'Command prono must have a description');
});

test('deployCommands safely handles missing credentials without throwing or exiting', async () => {
  const result = await deployCommands({
    token: '',
    clientId: '',
  });

  assert.equal(result.success, false);
  assert.equal(result.reason, 'missing_credentials');
});

test('deployCommands handles client object with missing token or empty commands', async () => {
  const noCreds = await deployCommands({
    client: { commands: new Map() },
    token: '',
    clientId: '',
  });
  assert.equal(noCreds.success, false);
  assert.equal(noCreds.reason, 'missing_credentials');
});
