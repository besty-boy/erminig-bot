-- DropIndex
DROP INDEX IF EXISTS "AgentAction_guildId_status_createdAt_idx";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE IF EXISTS "AgentAction";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Guild" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "welcomeChannelId" TEXT,
    "leaveChannelId" TEXT,
    "levelUpChannelId" TEXT,
    "ticketCategoryId" TEXT,
    "staffRoleId" TEXT,
    "logChannelId" TEXT,
    "newsChannelId" TEXT,
    "compoChannelId" TEXT,
    "twitterChannelId" TEXT,
    "youtubeChannelId" TEXT,
    "tiktokChannelId" TEXT,
    "matchDayChannelId" TEXT,
    "panelTicketsTitle" TEXT,
    "panelTicketsDesc" TEXT,
    "panelLevelsTitle" TEXT,
    "panelLevelsDesc" TEXT,
    "panelInfoTitle" TEXT,
    "panelInfoDesc" TEXT,
    "panelRulesTitle" TEXT,
    "panelRulesDesc" TEXT,
    "verifiedRoleId" TEXT,
    "pronoRoleId" TEXT,
    "watchPartyChannelId" TEXT,
    "tribuneChannelId" TEXT,
    "suggestionChannelId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" DATETIME
);
INSERT INTO "new_Guild" ("compoChannelId", "createdAt", "id", "leaveChannelId", "levelUpChannelId", "logChannelId", "matchDayChannelId", "newsChannelId", "panelInfoDesc", "panelInfoTitle", "panelLevelsDesc", "panelLevelsTitle", "panelRulesDesc", "panelRulesTitle", "panelTicketsDesc", "panelTicketsTitle", "pronoRoleId", "staffRoleId", "suggestionChannelId", "ticketCategoryId", "tiktokChannelId", "tribuneChannelId", "twitterChannelId", "verifiedRoleId", "watchPartyChannelId", "welcomeChannelId", "youtubeChannelId") SELECT "compoChannelId", "createdAt", "id", "leaveChannelId", "levelUpChannelId", "logChannelId", "matchDayChannelId", "newsChannelId", "panelInfoDesc", "panelInfoTitle", "panelLevelsDesc", "panelLevelsTitle", "panelRulesDesc", "panelRulesTitle", "panelTicketsDesc", "panelTicketsTitle", "pronoRoleId", "staffRoleId", "suggestionChannelId", "ticketCategoryId", "tiktokChannelId", "tribuneChannelId", "twitterChannelId", "verifiedRoleId", "watchPartyChannelId", "welcomeChannelId", "youtubeChannelId" FROM "Guild";
DROP TABLE "Guild";
ALTER TABLE "new_Guild" RENAME TO "Guild";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

