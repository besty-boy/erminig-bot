import { sendLeaderboard } from '../../modules/levels/levelPanels.js';
import { createMessageContext } from '../../handlers/prefixHandler.js';

export const name = 'leaderboard';
export const description = 'Classement XP du serveur et classement des pronostics';
export const aliases = ['lb', 'top'];

export async function execute(message) {
  const ctx = createMessageContext(message);
  await sendLeaderboard(ctx, 0);
}
