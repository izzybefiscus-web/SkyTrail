import { query } from "../lib/db.js";
import { requireUser } from "../lib/auth.js";
import { allow, handle } from "../lib/http.js";
import { buildStats } from "../lib/stats.js";

// GET: all of the user's sightings + dashboard statistics. DELETE ?id=: remove one.
export default handle(async (req, res) => {
  if (!allow(req, res, ["GET", "DELETE"])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (req.method === "DELETE") {
    await query("DELETE FROM sightings WHERE id = $1 AND user_id = $2", [Number(req.query.id), user.id]);
    return res.json({ ok: true });
  }
  const { rows } = await query(
    `SELECT id, camera, taken_at, species, animal_count, confidence, details, thumbnail, is_sample, created_at
     FROM sightings WHERE user_id = $1 ORDER BY taken_at DESC LIMIT 1000`,
    [user.id]
  );
  const tz = typeof req.query.tz === "string" ? req.query.tz : "America/Chicago";
  res.json({ sightings: rows, stats: buildStats(rows, tz) });
});
