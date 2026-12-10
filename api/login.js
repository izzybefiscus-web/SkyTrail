import bcrypt from "bcryptjs";
import { query } from "../lib/db.js";
import { setSession, publicUser } from "../lib/auth.js";
import { allow, body, handle } from "../lib/http.js";

export default handle(async (req, res) => {
  if (!allow(req, res, ["POST"])) return;
  const { email, password } = body(req);
  const { rows } = await query(
    "SELECT id, email, name, plan, email_verified, dashboard, password_hash FROM users WHERE email = $1",
    [String(email || "").trim().toLowerCase()]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password || ""), user.password_hash))) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }
  await query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [user.id]);
  await setSession(res, user.id);
  res.json({ user: publicUser(user) });
});
