// Server-only Postgres pool for Neon. Never import this from browser code.
// DATABASE_URL (pooled) comes from .env.local locally and from Vercel
// Project Settings > Environment Variables in production.
const { Pool } = require("pg");
const { attachDatabasePool } = require("@vercel/functions");

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
attachDatabasePool(pool);

module.exports = { pool };
