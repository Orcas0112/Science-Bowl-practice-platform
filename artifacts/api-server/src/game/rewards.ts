/**
 * Things a milestone lets a player use: a buzzer sound, or a color for their name.
 * Players keep these, so never change or remove an entry. The web app holds how each one sounds or looks.
 */
export interface Reward { kind: "buzzer" | "name"; id: string; name: string }
const reward = (kind: Reward["kind"], id: string, name: string): Reward => ({ kind, id, name });

export const REWARDS: ReadonlyMap<string, Reward> = new Map([
  ["a151", reward("buzzer", "bell", "Bell buzzer")],
  ["a152", reward("name", "teal", "Teal name")],
  ["a153", reward("buzzer", "boing", "Boing buzzer")],
  ["a155", reward("name", "aurora", "Aurora name")],
  ["a156", reward("buzzer", "drum", "Drum buzzer")],
  ["a157", reward("name", "crimson", "Crimson name")],
  ["a158", reward("buzzer", "fanfare", "Fanfare buzzer")],
  ["a161", reward("name", "forest", "Forest name")],
  ["a163", reward("name", "violet", "Violet name")],
  ["a164", reward("buzzer", "laser", "Laser buzzer")],
  ["a165", reward("name", "gold", "Gold name")],
  ["a178", reward("name", "ocean", "Ocean name")],
  ["a180", reward("buzzer", "rocket", "Rocket buzzer")],
  ["a181", reward("name", "sunset", "Sunset name")],
  ["a182", reward("buzzer", "thunder", "Thunder buzzer")],
  ["a185", reward("buzzer", "duck", "Duck buzzer")],
]);
export const rewardOf = (id: string) => REWARDS.get(id) ?? null;
export const ownsReward = (kind: Reward["kind"], id: string, unlocked: string[]) =>
  unlocked.some((a) => { const r = REWARDS.get(a); return r?.kind === kind && r.id === id; });
