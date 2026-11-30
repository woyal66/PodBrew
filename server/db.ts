import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Neon's serverless driver talks to Neon over WebSockets and cannot reach a
// plain Postgres server. For local development (a database on localhost) use
// the standard node-postgres driver instead; everything else uses Neon.
const databaseHost = (() => {
  try {
    return new URL(process.env.DATABASE_URL).hostname;
  } catch {
    return "";
  }
})();
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(databaseHost);

export const pool = isLocalDatabase
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : new NeonPool({ connectionString: process.env.DATABASE_URL });

// Both drivers expose the same Drizzle query API; type `db` as the Neon one
// so call sites keep a single type.
export const db = (isLocalDatabase
  ? drizzlePg(pool as pg.Pool, { schema })
  : drizzleNeon({ client: pool as NeonPool, schema })) as ReturnType<typeof drizzleNeon<typeof schema>>;
