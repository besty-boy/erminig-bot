import { sendServerInfo } from '../../modules/serverInfo/infoPanels.js';
import { withCanva } from '../../utils/canvaAssets.js';
import { createMessageContext } from '../../handlers/prefixHandler.js';

export const name = 'serverinfo';
export const description = 'Informations du serveur';

export async function execute(message) {
  const ctx = createMessageContext(message);
  await sendServerInfo(ctx);
  if (ctx.deferred || ctx.replied) {
    const reply = await ctx.fetchReply().catch(() => null);
    const embed = reply?.embeds?.[0];
    if (embed) {
      await ctx.editReply(withCanva(embed, 'habillage')).catch(() => {});
    }
  }
}
