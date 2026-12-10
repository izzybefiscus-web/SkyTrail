// Database access (Neon Postgres). Server-side only.
// The connection string comes from an environment variable that Vercel's
// Neon integration sets automatically. It is never written in the code.
import pg from "pg";
import bcrypt from "bcryptjs";
import { demoSightings } from "./demo-data.js";

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_PRISMA_URL;

let pool;
export function getPool() {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Add a Neon database to the Vercel project.");
  }
  if (!pool) {
    const local = /localhost|127\.0\.0\.1/.test(connectionString);
    pool = new pg.Pool({
      connectionString,
      ssl: local ? false : { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pool;
}

export async function query(text, params) {
  await ensureSchema();
  return getPool().query(text, params);
}

export const DEMO_EMAIL = "demo@demo.com";
const DEMO_PASSWORD = "password123!";

let ready;
export function ensureSchema() {
  if (!ready) {
    ready = setup().catch((err) => {
      ready = undefined; // try again on the next request
      throw err;
    });
  }
  return ready;
}

async function setup() {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      password_hash TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'free',
      email_verified BOOLEAN NOT NULL DEFAULT FALSE,
      stripe_customer_id TEXT,
      dashboard JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS sightings (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      camera TEXT NOT NULL DEFAULT 'Camera 1',
      taken_at TIMESTAMPTZ NOT NULL,
      species TEXT NOT NULL,
      animal_count INTEGER NOT NULL DEFAULT 0,
      confidence TEXT,
      details JSONB,
      thumbnail TEXT,
      is_sample BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_expires_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS sightings_user_idx ON sightings(user_id, taken_at DESC);
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stripe_session_id TEXT UNIQUE NOT NULL,
      plan TEXT NOT NULL,
      amount_cents INTEGER,
      status TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // The demo account must always exist, skip email verification and have full paid access.
  const existing = await db.query("SELECT id FROM users WHERE email = $1", [DEMO_EMAIL]);
  if (existing.rowCount === 0) {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows } = await db.query(
      `INSERT INTO users (email, name, password_hash, plan, email_verified)
       VALUES ($1, 'Demo Hunter', $2, 'plus', TRUE)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [DEMO_EMAIL, hash]
    );
    if (rows[0]) await seedDemo(db, rows[0].id);
  } else {
    await db.query(
      "UPDATE users SET plan = 'plus', email_verified = TRUE WHERE email = $1 AND (plan <> 'plus' OR NOT email_verified)",
      [DEMO_EMAIL]
    );
  }
}

async function seedDemo(db, userId) {
  for (const s of demoSightings()) {
    await db.query(
      `INSERT INTO sightings (user_id, camera, taken_at, species, animal_count, confidence, details, is_sample)
       VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)`,
      [userId, s.camera, s.taken_at, s.species, s.count, "high", JSON.stringify(s.details)]
    );
  }
}
