// Sample sightings so the demo account's dashboard is not empty.
// They are marked is_sample = TRUE and labeled "Sample" in the app.
function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const SPECIES = [
  // name, weight, preferred hours, max count, behaviors
  ["White-tailed deer", 10, [5, 6, 7, 17, 18, 19], 4, ["feeding", "walking through", "alert, looking at camera"]],
  ["Wild turkey", 4, [7, 8, 9, 10, 15, 16], 6, ["foraging", "strutting", "walking through"]],
  ["Raccoon", 3, [21, 22, 23, 0, 1, 2], 2, ["foraging", "investigating camera"]],
  ["Coyote", 2, [20, 22, 0, 2, 4, 5], 2, ["traveling", "hunting"]],
  ["Black bear", 1, [19, 20, 21, 5, 6], 1, ["walking through", "feeding"]],
  ["Feral hog", 2, [22, 23, 0, 1, 2, 3], 7, ["rooting", "traveling as a group"]],
];

export function demoSightings() {
  const r = rand(42);
  const cams = ["North Ridge", "Creek Crossing", "Food Plot"];
  const total = SPECIES.reduce((a, s) => a + s[1], 0);
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 60; i++) {
    let pick = r() * total;
    let sp = SPECIES[0];
    for (const s of SPECIES) {
      if ((pick -= s[1]) <= 0) { sp = s; break; }
    }
    const hour = r() < 0.8 ? sp[2][Math.floor(r() * sp[2].length)] : Math.floor(r() * 24);
    const daysAgo = Math.floor(r() * 28);
    const d = new Date(now - daysAgo * 86400000);
    d.setUTCHours(hour + 6, Math.floor(r() * 60), 0, 0); // stored in UTC (≈ US Central + 6h)
    const count = 1 + Math.floor(r() * sp[3]);
    const behavior = sp[4][Math.floor(r() * sp[4].length)];
    out.push({
      camera: cams[Math.floor(r() * cams.length)],
      taken_at: d.toISOString(),
      species: sp[0],
      count,
      details: {
        behavior,
        sex_age: sp[0] === "White-tailed deer" ? (r() < 0.35 ? "Antlered buck" : "Doe") : "Unknown",
        notes: `Sample ${sp[0].toLowerCase()} sighting (${behavior}).`,
        sample: true,
      },
    });
  }
  return out;
}
