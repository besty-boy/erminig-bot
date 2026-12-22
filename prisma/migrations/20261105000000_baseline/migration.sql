-- CreateTable
CREATE TABLE "Guild" (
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
    "lastQuizAt" DATETIME,
    "watchPartyChannelId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "discordId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 0,
    "lastMessageTimestamp" DATETIME,
    "totalVoiceMinutes" INTEGER NOT NULL DEFAULT 0,
    "lastReactionTimestamp" DATETIME,
    "hasReceivedBoostXp" BOOLEAN NOT NULL DEFAULT false,
    "messageCount" INTEGER NOT NULL DEFAULT 0,
    "reactionCount" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "User_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LevelRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "roleId" TEXT NOT NULL,
    CONSTRAINT "LevelRole_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    CONSTRAINT "Ticket_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Ticket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL DEFAULT '',
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "appearances" INTEGER NOT NULL DEFAULT 0,
    "yellowCards" INTEGER NOT NULL DEFAULT 0,
    "redCards" INTEGER NOT NULL DEFAULT 0,
    "mvpCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "externalApiId" TEXT,
    "roazhonPlayerId" TEXT,
    "squadNumber" INTEGER,
    "nationality" TEXT,
    "dateOfBirth" DATETIME,
    CONSTRAINT "Player_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "externalId" TEXT,
    "opponent" TEXT NOT NULL,
    "opponentLogoUrl" TEXT,
    "stadium" TEXT,
    "competition" TEXT,
    "date" DATETIME NOT NULL,
    "dateLocked" BOOLEAN NOT NULL DEFAULT false,
    "score" TEXT,
    "compo" TEXT,
    "matchReportUrl" TEXT,
    "roazhonMatchId" TEXT,
    "discordEventId" TEXT,
    "isHome" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "mvpClosed" BOOLEAN NOT NULL DEFAULT false,
    "mvpStartedAt" DATETIME,
    "mvpEndsAt" DATETIME,
    "mvpMessageId" TEXT,
    "mvpChannelId" TEXT,
    "mvpResultSent" BOOLEAN NOT NULL DEFAULT false,
    "finishedAt" DATETIME,
    "notifMorningSent" BOOLEAN NOT NULL DEFAULT false,
    "notif2hSent" BOOLEAN NOT NULL DEFAULT false,
    "notif30mSent" BOOLEAN NOT NULL DEFAULT false,
    "notifKickoffSent" BOOLEAN NOT NULL DEFAULT false,
    "halftimeSent" BOOLEAN NOT NULL DEFAULT false,
    "fullTimeSent" BOOLEAN NOT NULL DEFAULT false,
    "predictionResultsSent" BOOLEAN NOT NULL DEFAULT false,
    "compoPosted" BOOLEAN NOT NULL DEFAULT false,
    "lineupSnapshot" TEXT,
    CONSTRAINT "Match_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MatchIncident" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "minute" INTEGER,
    "playerName" TEXT,
    "isHome" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatchIncident_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClubNewsPosted" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "postedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClubNewsPosted_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SocialFeed" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "feedUrl" TEXT NOT NULL,
    "lastTitle" TEXT,
    CONSTRAINT "SocialFeed_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Prediction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "predictedRennes" INTEGER NOT NULL,
    "predictedOpponent" INTEGER NOT NULL,
    "pointsEarned" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Prediction_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Prediction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MvpVote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "userId" TEXT,
    "voterKey" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'discord',
    "playerId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MvpVote_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MvpVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MvpVote_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AgentAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "targetId" TEXT,
    "payload" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'done',
    "requestedBy" TEXT,
    "undoneAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "User_discordId_guildId_key" ON "User"("discordId", "guildId");

-- CreateIndex
CREATE UNIQUE INDEX "LevelRole_guildId_level_key" ON "LevelRole"("guildId", "level");

-- CreateIndex
CREATE INDEX "Player_guildId_isActive_idx" ON "Player"("guildId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Player_name_guildId_key" ON "Player"("name", "guildId");

-- CreateIndex
CREATE INDEX "Match_guildId_externalId_idx" ON "Match"("guildId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchIncident_matchId_externalId_key" ON "MatchIncident"("matchId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "ClubNewsPosted_sourceUrl_key" ON "ClubNewsPosted"("sourceUrl");

-- CreateIndex
CREATE UNIQUE INDEX "Prediction_matchId_userId_key" ON "Prediction"("matchId", "userId");

-- CreateIndex
CREATE INDEX "MvpVote_matchId_playerId_idx" ON "MvpVote"("matchId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "MvpVote_matchId_voterKey_key" ON "MvpVote"("matchId", "voterKey");

-- CreateIndex
CREATE INDEX "AgentAction_guildId_status_createdAt_idx" ON "AgentAction"("guildId", "status", "createdAt");

