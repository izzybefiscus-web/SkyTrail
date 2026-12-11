import { query } from "../lib/db.js";
import { requireUser, PLANS } from "../lib/auth.js";
import { allow, body, handle } from "../lib/http.js";
import { buildStats, subjectType } from "../lib/stats.js";
import { scoutingReport } from "../lib/ai.js";

// POST: the Plus plan's AI scouting report, written from the user's sightings.
export default handle(async (req, res) => {
  if (!allow(req, res, ["POST"])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (!(PLANS[user.plan] || PLANS.free).report) {
    return res.status(402).json({ error: "The AI scouting report is part of the Plus plan.", upgrade: true });
  }
  const { tz } = body(req);
  const { rows } = await query(
    "SELECT camera, taken_at, species, animal_count, details FROM sightings WHERE user_id = $1 ORDER BY taken_at DESC LIMIT 1000",
    [user.id]
  );
  if (!rows.some((r) => subjectType(r.species, r.details) === "wildlife")) {
    return res.status(400).json({ error: "Upload a few photos with animals first, then generate a report." });
  }
  const s = buildStats(rows, typeof tz === "string" ? tz : "America/Chicago");
  const recent = rows.filter((r) => subjectType(r.species, r.details) === "wildlife").slice(0, 40).map((r) => ({
    camera: r.camera, time: r.taken_at, species: r.species, count: r.animal_count,
    sex_age: r.details?.sex_age, behavior: r.details?.behavior,
  }));
  const report = await scoutingReport({
    timezone: s.timezone, total_photos: s.totalPhotos, animal_photos: s.animalPhotos,
    species_totals: s.bySpecies, cameras: s.byCamera, sightings_by_hour_of_day: s.byHour,
    sightings_by_moon_phase: s.byMoon, best_two_hour_windows: s.bestTimes, current_moon: s.currentMoon,
    recent_sightings: recent,
    people_activity: { photos: s.people.photos, by_camera: s.people.byCamera, by_hour_of_day: s.people.byHour, kinds: s.people.kinds },
  });
  res.json({ report, generatedAt: new Date().toISOString() });
});
