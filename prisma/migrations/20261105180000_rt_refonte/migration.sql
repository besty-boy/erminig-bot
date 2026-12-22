-- AlterTable
ALTER TABLE "Guild" ADD COLUMN "suggestionChannelId" TEXT;
ALTER TABLE "Guild" ADD COLUMN "tribuneChannelId" TEXT;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE IF EXISTS "MvpVote";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "ModerationCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "moderatorId" TEXT NOT NULL,
    "reason" TEXT,
    "durationSec" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ModerationCase_guildId_targetId_idx" ON "ModerationCase"("guildId", "targetId");

