/**
 * String Select Menu router — dispatches to specialized handlers.
 */
import { handlePanelDeploy } from './panelDeploy.js';
import { handleStatsSelect } from './statsSelect.js';
import { handleLeaderboardSelect } from './leaderboardSelect.js';
import { handleConfigMenuMain } from './configMenuMain.js';

const handlers = [
  { match: (id) => id === 'select-panel-deploy', handler: handlePanelDeploy },
  { match: (id) => id === 'stats-select', handler: handleStatsSelect },
  { match: (id) => id === 'leaderboard-select', handler: handleLeaderboardSelect },
  { match: (id) => id === 'config-menu-main', handler: handleConfigMenuMain },
];

export async function handleStringSelectMenu(interaction) {
  const customId = interaction.customId;

  for (const { match, handler } of handlers) {
    if (match(customId)) {
      return await handler(interaction);
    }
  }
}
