import mongoose from 'mongoose';
import '../models/index.js';

export async function connectDb(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Unique indexes are part of the data-integrity rules, so wait for them before serving requests.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  return mongoose.connection;
}

/** Runs fn inside a transaction (requires a replica set; Atlas always is one). */
export function withTransaction(fn) {
  return mongoose.connection.transaction(fn);
}
