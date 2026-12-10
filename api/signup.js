import bcrypt from "bcryptjs";
import { query } from "../lib/db.js";
import { setSession, publicUser } from "../lib/auth.js";
import { allow, body, handle } from "../lib/http.js";

export default handle(async (req, res) => {
  if (!allow(req, res, ["POST"])) return;
  const { email, password, name } = body(req);
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: "Enter a valid email address." });
  if (String(password || "").length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
  const hash = await bcrypt.hash(String(password), 10);
  const { rows } = await query(
    `INSERT INTO users (email, name, password_hash, last_login_at) VALUES ($1, $2, $3, NOW())
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, name, plan, email_verified, dashboard`,
    [cleanEmail, String(name || "").trim().slice(0, 80) || null, hash]
  );
  if (!rows[0]) return res.status(409).json({ error: "An account with that email already exists. Try logging in." });
  await setSession(res, rows[0].id);
  res.status(201).json({ user: publicUser(rows[0]) });
});
