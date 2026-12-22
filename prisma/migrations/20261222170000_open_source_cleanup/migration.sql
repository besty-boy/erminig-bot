-- Open-source cleanup: remove Roazhon Tribune specific columns.
-- Match.roazhonMatchId is intentionally kept (nullable) for optional /prono sync.
ALTER TABLE "Guild" DROP COLUMN "tribuneChannelId";
ALTER TABLE "Player" DROP COLUMN "roazhonPlayerId";
