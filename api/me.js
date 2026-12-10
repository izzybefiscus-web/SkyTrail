import { query } from "../lib/db.js";
import { getUser, publicUser } from "../lib/auth.js";
import { allow, body, handle } from "../lib/http.js";

// GET: who is logged in. PUT: save dashboard layout (which widgets, in what order).
export default handle(async (req, res) => {
  if (!allow(req, res, ["GET", "PUT"])) return;
  const user = await getUser(req);
  if (!user) return res.status(401).json({ user: null });
  if (req.method === "PUT") {
    const { dashboard } = body(req);
    const json = JSON.stringify(dashboard || {});
    if (json.length > 5000) return res.status(400).json({ error: "Layout too large." });
    await query("UPDATE users SET dashboard = $1 WHERE id = $2", [json, user.id]);
    user.dashboard = dashboard;
  }
  const { rows } = await query(
    "SELECT COUNT(*)::int AS photos, COUNT(DISTINCT camera)::int AS cameras FROM sightings WHERE user_id = $1 AND NOT is_sample",
    [user.id]
  );
  res.json({ user: { ...publicUser(user), usage: rows[0] } });
});
