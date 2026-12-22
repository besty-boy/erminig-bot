import { PrismaClient } from '@prisma/client';

// Client Prisma singleton — la fermeture est gérée par src/app.js
// (un seul gestionnaire SIGINT/SIGTERM pour tout le processus).
const prisma = new PrismaClient();

export default prisma;
