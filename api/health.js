import { query } from "../lib/db.js";
import { plusEmailList } from "../lib/auth.js";

// Quick check that the deployment is wired up. Shows which settings are present (never their values).
export default async function handler(req, res) {
  const env = {
    database: Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    plusEmails: plusEmailList().length, // how many complimentary Plus emails are set (not the emails)
  };
  let db = "not connected";
  try {
    const { rows } = await query("SELECT COUNT(*)::int AS users FROM users");
    db = `ok (${rows[0].users} users)`;
  } catch (e) {
    db = "error: " + (env.database ? "could not connect" : "DATABASE_URL missing");
  }
  res.json({ ok: env.database && env.anthropic && env.stripe && db.startsWith("ok"), env, db });
}
