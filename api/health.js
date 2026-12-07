// GET /api/health -> checks that the app can reach the Neon database.
// Runs on Vercel's servers; the connection string never reaches the browser.
const { pool } = require("../lib/db");

module.exports = async function handler(req, res) {
  try {
    const { rows } = await pool.query("select now() as time");
    res.status(200).json({ ok: true, database: "connected", time: rows[0].time });
  } catch (err) {
    console.error("Database health check failed:", err.message);
    res.status(500).json({ ok: false, database: "unreachable" });
  }
};
