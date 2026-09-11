module.exports = {
  apps: [
    {
      name: 'orbit-app',
      script: 'server.js',
      cwd: '/www/wwwroot/orbitchatbot.com',
      node_args: '--env-file=.env',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      error_file: '/www/wwwlogs/nodejs/orbit_app_error.log',
      out_file: '/www/wwwlogs/nodejs/orbit_app_out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
