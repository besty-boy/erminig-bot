/**
 * PM2 configuration — Erminig bot.
 * Usage sur le VPS : pm2 start ecosystem.config.cjs
 * Extension .cjs obligatoire : package.json déclare "type": "module".
 * La RAM est surveillée : restart auto au-delà de 350 Mo (fuite éventuelle).
 */
module.exports = {
  apps: [
    {
      name: 'erminig',
      script: 'src/index.js',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      max_memory_restart: '350M',
      kill_timeout: 15_000,
      time: true,
      out_file: 'logs/pm2-out.log',
      error_file: 'logs/pm2-error.log',
      merge_logs: true,
      env: {
        NODE_ENV: 'production',
        LOG_FILE: 'true',
      },
    },
  ],
};
