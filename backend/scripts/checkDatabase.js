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
    console.error('Database check failed:', error.name, error.code || '');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

checkDatabase();
