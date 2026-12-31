require('dotenv').config();
const mongoose = require('mongoose');

async function checkDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri || /[<>]/.test(uri)) {
    console.error('Set MONGODB_URI in backend/.env and replace all placeholders.');
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
    const { db, host } = mongoose.connection;
    const target = /\.mongodb\.net$/i.test(host) ? 'Atlas' : 'MongoDB (non-Atlas host)';
    await db.command({ ping: 1 });
    console.log(`${target} ping succeeded. Database: ${db.databaseName}`);
    if (db.databaseName === 'test') {
      console.warn('Check the URI path. PoshanAI normally uses /poshanai.');
    }
  } catch (error) {
    // Driver messages can include connection details.
    console.error('Database check failed:', error.name, error.code ?? '');
    const servers = Array.from(error.reason?.servers?.values?.() ?? []);
    const codes = servers.map(({ error }) => error?.cause?.code ?? error?.code);
    for (const code of new Set(codes)) {
      if (typeof code !== 'string' || !/^[A-Z][A-Z0-9_]+$/.test(code)) continue;
      console.error(`${codes.filter(value => value === code).length} of ${servers.length} hosts reported ${code}`);
    }
    if (codes.includes('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR')) {
      console.error('TLS handshake failed before authentication.');
      if (uri.includes('.mongodb.net')) {
        console.error('Check the Atlas project IP access list, cluster status and network TLS filtering.');
      }
    }
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

checkDatabase();
