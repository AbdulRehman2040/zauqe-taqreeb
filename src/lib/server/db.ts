import mongoose from 'mongoose';
import { env } from './env';

mongoose.set('strictQuery', true);
// NoSQL-injection protection: every request body and query string is parsed with Zod into
// plain strings/numbers before it reaches a query, so operator objects ($gt, $where…) can't get in.

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { __zetMongo?: Cache };
const cache: Cache = g.__zetMongo ?? (g.__zetMongo = { conn: null, promise: null });

export class DatabaseNotConfiguredError extends Error {
  constructor() { super('MONGODB_URI is not set'); }
}

export const dbConfigured = () => !!env.mongoUri;

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  if (!env.mongoUri) throw new DatabaseNotConfiguredError();
  if (!cache.promise) {
    cache.promise = mongoose
      .connect(env.mongoUri, {
        dbName: env.mongoDb,
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
        bufferCommands: false,
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}
