const app = require('./app');
const config = require('./config/env');
const { closePool } = require('./db/pool');

const server = app.listen(config.port, () => {
  console.log(`CalorieAI API running on http://localhost:${config.port} (AI: ${config.ai.provider})`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} kullanımda. Çalışan API terminalini kapatın veya .env içindeki PORT değerini değiştirin.`);
  } else {
    console.error('API başlatılamadı:', err.message);
  }
  process.exitCode = 1;
});

function shutdown() {
  server.close(async () => {
    await closePool().catch(() => {});
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
