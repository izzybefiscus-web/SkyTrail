// The AI that runs inside SkyTrail: Claude (Anthropic API).
// The key is read from the ANTHROPIC_API_KEY environment variable. Never hardcode it.
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

let client;
function ai() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

const PHOTO_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "animal_present", "subject", "species", "count", "confidence", "sex_age", "behavior",
    "other_species", "overlay_timestamp", "overlay_temperature", "notes", "hunter_tip",
  ],
  properties: {
    animal_present: { type: "boolean", description: "True if any animal is visible." },
    subject: { type: "string", enum: ["wildlife", "people", "domestic", "none"], description: "What the main subject is: 'wildlife' (wild animals), 'people' (any person or vehicle), 'domestic' (pets or livestock), 'none' (empty frame)." },
    species: { type: "string", description: "Common name of the main animal, e.g. 'White-tailed deer'. 'None' if empty frame, 'Human' or 'Vehicle' if applicable." },
    count: { type: "integer", description: "How many of the main species are visible." },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    sex_age: { type: "string", description: "e.g. 'Antlered buck, ~8 points', 'Doe with fawn', 'Gobbler', 'Unknown'." },
    behavior: { type: "string", description: "Short phrase: feeding, traveling, bedded, alert, etc." },
    other_species: { type: "array", items: { type: "string" }, description: "Other species also in frame." },
    overlay_timestamp: { type: "string", description: "Date/time printed on the photo's info strip as ISO 8601 'YYYY-MM-DDTHH:MM', or '' if none is readable." },
    overlay_temperature: { type: "string", description: "Temperature printed on the photo, e.g. '28°F', or ''." },
    notes: { type: "string", description: "One or two sentences describing what is in the photo." },
    hunter_tip: { type: "string", description: "One practical, specific tip for a hunter or landowner based on this photo." },
  },
};

const PHOTO_PROMPT = `You are SkyTrail's wildlife analyst. Look at this trail camera photo.
Identify the main animal species (North American game and non-game wildlife, livestock, people, vehicles),
how many there are, sex/age class if visible (antlers, beards, fawns), and behavior.
Trail camera photos are often at night in black-and-white infrared, blurry, or show only part of an animal: give your best identification and lower the confidence instead of saying unknown when there is a reasonable guess.
If the frame is empty (wind, vegetation, sun glare), set animal_present false and species "None".
If the main subject is a person or a vehicle, set subject "people" and species "Human" or "Vehicle". People are never game: the hunter_tip must be about hunting pressure, trespassing or camera security, never about hunting them. For privacy, never try to identify who a person is, describe their face or appearance, or comment on their routine.
Many cameras print a date, time and temperature strip at the bottom: read it if present.`;

export async function analyzePhoto(base64, mediaType) {
  const response = await ai().messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: { type: "json_schema", schema: PHOTO_SCHEMA } },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
          { type: "text", text: PHOTO_PROMPT },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("The AI declined to analyze this photo.");
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

export async function scoutingReport(stats) {
  const response = await ai().messages.create({
    model: MODEL,
    max_tokens: 6000,
    output_config: { effort: "medium" },
    system: `You are SkyTrail's AI scouting assistant for hunters and landowners. Write a concise weekly scouting report from trail camera statistics.
Use plain language and these sections as short markdown headings (##): Summary, Best times to hunt, Camera by camera, Patterns to watch, Next steps.
Be specific: cite hours (as 12-hour times like 6 AM), cameras, species and counts from the data. Do not invent data that is not in the statistics.
Species totals and best times cover wildlife only. People and vehicles are in people_activity: never list them as game or give a time to hunt them. If there are any, mention them once under Patterns to watch as hunting pressure or possible trespassing, naming only the camera. For privacy, never describe when people tend to appear or predict where or when a person will be. Keep it under 350 words.`,
    messages: [{ role: "user", content: `Trail camera statistics (JSON):\n${JSON.stringify(stats)}` }],
  });
  if (response.stop_reason === "refusal") throw new Error("The AI declined to write this report.");
  return response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}
