/** Kokoro 82M (Apache 2.0): a neural voice that runs on this server. No key, no outside service, no per-use charge. */
export const VOICES = [
  { id: "af_heart", name: "Heart", description: "American, female. The model's highest-rated voice." },
  { id: "af_bella", name: "Bella", description: "American, female. Brighter and livelier." },
  { id: "bf_emma", name: "Emma", description: "British, female." },
  { id: "am_michael", name: "Michael", description: "American, male." },
  { id: "am_fenrir", name: "Fenrir", description: "American, male. Deeper." },
  { id: "am_puck", name: "Puck", description: "American, male. Quicker." },
  { id: "bm_george", name: "George", description: "British, male." },
] as const;
export const DEFAULT_VOICE = "af_heart";
export const voiceId = (v: unknown) => (VOICES.some((x) => x.id === v) ? (v as string) : DEFAULT_VOICE);
export const PHRASES: Record<string, string> = { "five-seconds": "Five seconds.", time: "Time." };

