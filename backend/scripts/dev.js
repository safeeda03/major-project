const net = require('node:net');
require('dotenv').config();

// Check before creating a watcher so duplicate terminals cannot race on every edit.
const port = Number(process.env.PORT || 5000);
const probe = net.createServer();
probe.once('error', async error => {
  if (error.code !== 'EADDRINUSE') throw error;
  const url = 'http://127.0.0.1:' + port;
  try {
    const response = await fetch(url + '/api/health-check', {
      signal: AbortSignal.timeout(2000), redirect: 'error',
    });
    const health = await response.json();
    if (health.message === 'PoshanAI API is running') {
      console.log('PoshanAI is already running at ' + url + '. No second watcher started.');
      if (health.databaseConnected === false) console.warn('Database unavailable. The API is retrying the connection.');
      console.log('To restart, type rs in the original nodemon terminal.');
      return;
    }
  } catch {
    // The listening process may not be an HTTP server.
  }
  console.error('Port ' + port + ' is occupied. Check the listening process before starting PoshanAI.');
  process.exitCode = 1;
});
probe.listen(port, process.env.POSHAN_DEMO === '1' ? '127.0.0.1' : undefined, () => {
  probe.close(() => {
    const nodemon = require('nodemon');
    nodemon({ script: 'server.js', stdin: true, stdout: true });
    nodemon.on('quit', () => process.exit(0));
  });
});
