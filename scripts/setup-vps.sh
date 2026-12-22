#!/usr/bin/env bash
#
# Installation VPS — Erminig (bot Discord open-source Stade Rennais F.C.)
#
# Usage :
#   1. Copier le script sur le VPS (ou cloner le dépôt directement)
#   2. Sur le VPS : REPO_URL="https://github.com/<owner>/<repo>.git" bash scripts/setup-vps.sh
#
# Variables optionnelles :
#   REPO_URL : URL git du dépôt (si absent, le dossier courant est utilisé)
#   BOT_DIR  : dossier d'installation (défaut : $HOME/erminig)
#
set -euo pipefail

REPO_URL="${REPO_URL:-}"
BOT_DIR="${BOT_DIR:-$HOME/erminig}"

echo "=== 1/5. Dépendances système ==="
if ! command -v node >/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
if ! command -v pm2 >/dev/null; then
  sudo npm install -g pm2
fi
if ! command -v git >/dev/null; then
  sudo apt-get install -y git
fi
node --version

echo "=== 2/5. Code du bot ==="
if [ -n "$REPO_URL" ]; then
  if [ ! -d "$BOT_DIR/.git" ]; then
    git clone "$REPO_URL" "$BOT_DIR"
  fi
  cd "$BOT_DIR"
  git pull --ff-only
else
  if [ ! -f package.json ]; then
    echo "❌ Pas de package.json ici et REPO_URL non défini. Lance ce script depuis le repo, ou définis REPO_URL."
    exit 1
  fi
  BOT_DIR="$(pwd)"
fi
cd "$BOT_DIR"

echo "=== 3/5. Dépendances npm + migrations Prisma ==="
npm ci --omit=dev
npx prisma generate
npx prisma migrate deploy

echo "=== 4/5. Fichier .env ==="
if [ ! -f .env ]; then
  cp .env.example .env
  echo "⚠️  Complète .env (DISCORD_TOKEN, DISCORD_CLIENT_ID, etc.) puis relance ce script."
  exit 1
fi
mkdir -p logs backups

echo "=== 5/5. Démarrage pm2 ==="
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" || true

echo ""
echo "✅ Terminé. Vérifie :  pm2 logs erminig"
echo "   Sauvegarde manuelle : npm run backup (les backups quotidiens tournent à 04h00)."
