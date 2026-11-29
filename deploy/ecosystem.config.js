// pm2 alternativa systemd:  pm2 start deploy/ecosystem.config.js && pm2 save
// (nastavitve prebere iz /etc/roksal.env; ustvari jo po .env.example)
module.exports = {
  apps: [
    {
      name: 'roksal',
      script: 'server.js',
      cwd: '/opt/roksal/app',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '400M',
      env: { NODE_ENV: 'production' },
      env_file: '/etc/roksal.env',
      out_file: '/var/log/roksal/out.log',
      error_file: '/var/log/roksal/err.log',
      time: true,
    },
  ],
};
