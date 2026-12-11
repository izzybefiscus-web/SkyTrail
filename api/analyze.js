import { query } from "../lib/db.js";
import { requireUser, PLANS } from "../lib/auth.js";
import { allow, body, handle } from "../lib/http.js";
import { analyzePhoto } from "../lib/ai.js";
import { moonPhase } from "../lib/stats.js";

// POST one trail camera photo: the AI identifies the species and the result is saved.
export default handle(async (req, res) => {
  if (!allow(req, res, ["POST"])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const { image, thumbnail, camera, takenAt, tzOffset } = body(req);
  const match = /^data:(image\/(jpeg|png|webp|gif));base64,(.+)$/.exec(String(image || ""));
  if (!match) return res.status(400).json({ error: "Please upload a JPG, PNG or WebP photo." });
  if (match[3].length > 4_000_000) return res.status(413).json({ error: "Photo is too large." });
  const cam = String(camera || "Camera 1").trim().slice(0, 60) || "Camera 1";

  const plan = PLANS[user.plan] || PLANS.free;
  const { rows: usage } = await query(
    `SELECT COUNT(*)::int AS photos,
            COUNT(DISTINCT camera) FILTER (WHERE camera <> $2)::int AS other_cams
     FROM sightings WHERE user_id = $1 AND NOT is_sample`,
    [user.id, cam]
  );
  if (usage[0].photos >= plan.photoLimit) {
    return res.status(402).json({ error: `Your free trial includes ${plan.photoLimit} photos. Upgrade to keep analyzing.`, upgrade: true });
  }
  if (usage[0].other_cams + 1 > plan.cameras) {
    return res.status(402).json({ error: `The ${plan.name} plan covers ${plan.cameras} camera${plan.cameras > 1 ? "s" : ""}. Upgrade to add more.`, upgrade: true });
  }

  const result = await analyzePhoto(match[3], match[1]);

  // Time priority: photo's own metadata (sent by the browser) > time printed on the photo > now.
  let when = takenAt ? new Date(takenAt) : null;
  if ((!when || isNaN(when)) && result.overlay_timestamp) {
    // The printed time is the user's local wall-clock time; convert it using the browser's offset.
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(result.overlay_timestamp);
    if (m) {
      const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + (Number(tzOffset) || 0) * 60000);
      if (!isNaN(t) && t.getTime() < Date.now() + 86400000) when = t;
    }
  }
  if (!when || isNaN(when)) when = new Date();

  const present = result.animal_present || result.subject === "people";
  const species = present ? result.species || "Unknown" : "None";
  const details = {
    subject: result.animal_present || result.subject === "people" ? result.subject : "none",
    sex_age: result.sex_age, behavior: result.behavior, other_species: result.other_species,
    temperature: result.overlay_temperature, notes: result.notes, hunter_tip: result.hunter_tip,
    moon: moonPhase(when),
  };
  const thumb = /^data:image\/(jpeg|webp|png);base64,/.test(String(thumbnail || "")) && thumbnail.length < 150_000 ? thumbnail : null;
  const { rows } = await query(
    `INSERT INTO sightings (user_id, camera, taken_at, species, animal_count, confidence, details, thumbnail)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id, camera, taken_at, species, animal_count, confidence, details, thumbnail, is_sample`,
    [user.id, cam, when.toISOString(), species, present ? Math.max(1, result.count) : 0, result.confidence, JSON.stringify(details), thumb]
  );
  res.status(201).json({ sighting: rows[0] });
});
