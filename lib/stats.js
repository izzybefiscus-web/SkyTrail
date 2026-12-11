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

// What a photo shows: "wildlife" (counts toward hunting stats), "people" (people or vehicles,
// reported separately as hunting pressure / trespassing), "domestic" (pets, livestock) or "none".
const PEOPLE = /\b(humans?|persons?|people|man|men|woman|women|child|children|kids?|hunters?|hikers?|trespassers?|vehicles?|trucks?|cars?|atvs?|utvs?|side-by-side|tractors?|bikes?|bicycles?|motorcycles?|dirt bikes?)\b/i;
const DOMESTIC = /\b(dogs?|cats?|cattle|cows?|calf|calves|horses?|goats?|sheep|chickens?|livestock|pets?)\b/i;
const WILD_WORDS = /\b(prairie|elk|moose|bison|wild|feral)\b/i;
export function subjectType(species, details) {
  const sub = details && details.subject;
  if (["wildlife", "people", "domestic", "none"].includes(sub)) return sub;
  const sp = String(species || "");
  if (!sp || sp === "None") return "none";
  if (PEOPLE.test(sp)) return "people";
  if (DOMESTIC.test(sp) && !WILD_WORDS.test(sp)) return "domestic";
  return "wildlife";
}

export function buildStats(rows, tz = "America/Chicago") {
  const animals = rows.filter((r) => subjectType(r.species, r.details) === "wildlife");
  const peopleRows = rows.filter((r) => subjectType(r.species, r.details) === "people");
  const people = { photos: peopleRows.length, byCamera: {}, byHour: Array(24).fill(0), kinds: {}, peakHour: null };
  for (const r of peopleRows) {
    people.byCamera[r.camera] = (people.byCamera[r.camera] || 0) + 1;
    people.byHour[hourIn(new Date(r.taken_at), tz)]++;
    people.kinds[r.species] = (people.kinds[r.species] || 0) + 1;
  }
  if (peopleRows.length) people.peakHour = people.byHour.indexOf(Math.max(...people.byHour));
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
    emptyPhotos: rows.filter((r) => subjectType(r.species, r.details) === "none").length,
    otherPhotos: rows.filter((r) => subjectType(r.species, r.details) === "domestic").length,
    people,
    speciesCount: Object.keys(bySpecies).length,
    cameraCount: Object.keys(byCamera).length,
    bySpecies, byCamera, byHour, speciesHours, byMoon, byDay, bestTimes,
    currentMoon: moonPhase(new Date()),
    timezone: tz,
  };
}
