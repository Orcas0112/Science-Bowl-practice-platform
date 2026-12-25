import { getPrefs } from "./prefs";

/** Buzzer sounds players earn, made in the browser so there is nothing to download. Ids match rewards.ts on the server. */
let ctx: AudioContext | null = null;

/** Call from a click or key press; browsers keep sound locked until then. */
export function unlockBuzzers() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {
    /* no Web Audio here: buzzers stay silent */
  }
}

interface Tone { from: number; to?: number; at?: number; for: number; type?: OscillatorType; gain?: number }
const tone = (c: AudioContext, out: AudioNode, t0: number, { from, to = from, at = 0, for: length, type = "sine", gain = 0.5 }: Tone) => {
  const o = c.createOscillator(), g = c.createGain(), t = t0 + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.02);
};
const noise = (c: AudioContext, out: AudioNode, t0: number, length: number, low: number, high: number, gain: number) => {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buffer;
  f.type = "lowpass";
  f.frequency.setValueAtTime(low, t0);
  f.frequency.exponentialRampToValueAtTime(high, t0 + length);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  s.connect(f).connect(g).connect(out);
  s.start(t0);
};

const SOUNDS: Record<string, (c: AudioContext, out: AudioNode, t: number) => void> = {
  bell: (c, o, t) => [880, 1760, 2640].forEach((from, i) => tone(c, o, t, { from, for: 0.7 - i * 0.15, gain: 0.4 / (i + 1) })),
  boing: (c, o, t) => [0, 0.13, 0.24].forEach((at, i) => tone(c, o, t, { from: 180, to: 520 - i * 90, at, for: 0.14, type: "triangle", gain: 0.6 - i * 0.12 })),
  drum: (c, o, t) => [0, 0.12, 0.24].forEach((at) => { tone(c, o, t, { from: 190, to: 55, at, for: 0.2, gain: 0.9 }); noise(c, o, t + at, 0.05, 2500, 400, 0.3); }),
  fanfare: (c, o, t) => [523, 659, 784, 1047].forEach((from, i) => tone(c, o, t, { from, at: i * 0.1, for: i === 3 ? 0.4 : 0.13, type: "square", gain: 0.35 })),
  laser: (c, o, t) => [0, 0.13].forEach((at) => tone(c, o, t, { from: 1900, to: 160, at, for: 0.2, type: "sawtooth", gain: 0.4 })),
  rocket: (c, o, t) => { noise(c, o, t, 0.7, 300, 5000, 1); tone(c, o, t, { from: 90, to: 900, for: 0.7, type: "sawtooth", gain: 0.35 }); },
  thunder: (c, o, t) => { noise(c, o, t, 0.12, 7000, 1500, 0.7); noise(c, o, t + 0.06, 0.8, 700, 70, 1); },
  duck: (c, o, t) => [0, 0.17].forEach((at) => tone(c, o, t, { from: 420, to: 260, at, for: 0.14, type: "sawtooth", gain: 0.35 })),
};
export const BUZZER_IDS = Object.keys(SOUNDS);

export function playBuzzer(id: string | null | undefined) {
  const sound = id && Object.hasOwn(SOUNDS, id) ? SOUNDS[id]! : null;
  const { volume } = getPrefs();
  if (!sound || !ctx || ctx.state === "closed" || !volume) return;
  if (ctx.state !== "running") {
    // After a phone call, say, sound may come back much later; an old buzz is then dropped.
    const asked = Date.now();
    return void ctx.resume().then(() => { if (Date.now() - asked < 300) sound(ctx!, output(ctx!, volume), ctx!.currentTime); }).catch(() => {});
  }
  sound(ctx, output(ctx, volume), ctx.currentTime);
}
const output = (c: AudioContext, volume: number) => {
  const g = c.createGain();
  g.gain.value = volume * 0.5;
  g.connect(c.destination);
  return g;
};
