import { sendRankCard } from '../../modules/levels/levelPanels.js';
import { createMessageContext, parseUserArg } from '../../handlers/prefixHandler.js';

export const name = 'rank';
export const description = 'Voir ton niveau, ton XP et ton classement';
export const usage = '[@membre]';

export async function execute(message, args) {
  const targetUser = (args[0] && await parseUserArg(message, args[0])) || message.author;
  const ctx = createMessageContext(message);
  await sendRankCard(ctx, targetUser, false);
}
