// Turns raw sightings into dashboard statistics.
export function moonPhase(date) {
  // Days since a known new moon, modulo the synodic month.
  const synodic = 29.530588853;
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  const age = ((days % synodic) + synodic) % synodic;
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  return names[Math.floor(((age / synodic) * 8 + 0.5)) % 8];
}

export function hourIn(date, tz) {
  try {
    const h = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(date);
    return parseInt(h, 10) % 24;
  } catch {
    return date.getUTCHours();
  }
}

export function buildStats(rows, tz = "America/Chicago") {
  const animals = rows.filter((r) => r.species && r.species !== "None");
  const bySpecies = {};
  const byCamera = {};
  const byHour = Array(24).fill(0);
  const speciesHours = {};
  const byMoon = {};
  const byDay = {};
  for (const r of animals) {
    const d = new Date(r.taken_at);
    const h = hourIn(d, tz);
    const n = r.animal_count || 1;
    bySpecies[r.species] = (bySpecies[r.species] || 0) + n;
    byCamera[r.camera] = byCamera[r.camera] || { photos: 0, species: {} };
    byCamera[r.camera].photos++;
    byCamera[r.camera].species[r.species] = (byCamera[r.camera].species[r.species] || 0) + n;
    byHour[h]++;
    speciesHours[r.species] = speciesHours[r.species] || Array(24).fill(0);
    speciesHours[r.species][h]++;
    const m = moonPhase(d);
    byMoon[m] = (byMoon[m] || 0) + 1;
    const day = d.toISOString().slice(0, 10);
    byDay[day] = (byDay[day] || 0) + 1;
  }
  const bestTimes = Object.entries(speciesHours)
    .map(([species, hours]) => {
      // best 2-hour window
      let best = 0, bestH = 0;
      for (let h = 0; h < 24; h++) {
        const v = hours[h] + hours[(h + 1) % 24];
        if (v > best) { best = v; bestH = h; }
      }
      return { species, startHour: bestH, sightings: best, total: hours.reduce((a, b) => a + b, 0) };
    })
    .sort((a, b) => b.total - a.total);
  return {
    totalPhotos: rows.length,
    animalPhotos: animals.length,
    emptyPhotos: rows.length - animals.length,
    speciesCount: Object.keys(bySpecies).length,
    cameraCount: Object.keys(byCamera).length,
    bySpecies, byCamera, byHour, speciesHours, byMoon, byDay, bestTimes,
    currentMoon: moonPhase(new Date()),
    timezone: tz,
  };
}
