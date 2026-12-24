// Runs the voice model in its own process: inference blocks the thread it runs on,
// and the server must stay free to time buzzes. Plain CommonJS so the library finds its voice files.
const os = require("node:os");
const { createRequire } = require("node:module");
const { KokoroTTS } = require("kokoro-js");

// Leave one processor free. Cloud Run stops sending requests to a server whose processors are all busy,
// and answers them with "Rate exceeded" instead. The library offers no setting, so set it on the runtime it uses.
const threads = Number(process.env.TTS_THREADS) || Math.max(1, os.availableParallelism() - 1);
const viaKokoro = createRequire(require.resolve("kokoro-js"));
const { InferenceSession } = createRequire(viaKokoro.resolve("@huggingface/transformers"))("onnxruntime-node");
const create = InferenceSession.create.bind(InferenceSession);
InferenceSession.create = (model, options) =>
  create(model, { ...options, intraOpNumThreads: threads, interOpNumThreads: 1, extra: { session: { intra_op: { allow_spinning: "0" } } } });

const RATE = 24_000;
let model = null;
const load = () => (model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" }));

/** The model leaves long, uneven silences at both ends; trim them so pauses are deliberate. */
function trim(a) {
  let start = 0, end = a.length;
  while (start < end && Math.abs(a[start]) < 0.004) start++;
  while (end > start && Math.abs(a[end - 1]) < 0.004) end--;
  return a.subarray(Math.max(0, start - RATE * 0.03), Math.min(a.length, end + RATE * 0.08));
}

process.on("message", async ({ id, voice, segments }) => {
  try {
    const tts = await load();
    const pause = new Float32Array(Math.round(RATE * 0.22));
    const parts = [];
    for (const segment of segments) parts.push(trim((await tts.generate(segment, { voice })).audio), pause);
    const pcm = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((offset, p) => (pcm.set(p, offset), offset + p.length), 0);
    process.send({ id, pcm });
  } catch (err) {
    model = null;
    process.send({ id, error: String((err && err.message) || err) });
  }
});
process.on("disconnect", () => process.exit(0));
