'use strict';

const mongoose = require('mongoose');
const config = require('./env');

// Mongoose 8 no longer needs useNewUrlParser / useUnifiedTopology.
mongoose.set('strictQuery', true);

/**
 * Connects to MongoDB. Resolves when the connection is ready,
 * rejects when the server cannot be reached.
 */
async function connectDB(uri = config.mongoUri) {
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });
  // eslint-disable-next-line no-console
  console.log(`[db] connected to ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB, mongoose };
