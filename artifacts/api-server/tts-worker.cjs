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
const load = () => (model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" }).then(correct));

// The library turns text into sounds and then into tokens. Between the two steps, the sounds of words it gets
// wrong ("meiosis", "chitin") are exchanged for the right ones.
const WORDS = require("./data/pronunciations.json");
const heard = new Map(); // voice accent and word -> the sounds the library gives that word
let step = (sounds) => sounds;
function correct(tts) {
  const tokenize = tts.tokenizer;
  tts.tokenizer = (sounds, options) => tokenize(step(sounds), options);
  return tts;
}
async function soundsOf(tts, word, voice) {
  const key = voice[0] + word;
  if (!heard.has(key)) {
    const stop = new Error("sounds only");
    step = (sounds) => { heard.set(key, sounds.trim()); throw stop; };
    await tts.generate(word, { voice }).catch((err) => { if (err !== stop) throw err; });
  }
  return heard.get(key);
}
// The library stresses the first half of 13 to 19, which makes "fifteen" sound like "fifty". Stress the end, as a
// moderator does. The first half of a year ("nineteen thirty-three") cannot be misheard that way and stays as it is.
// pronounce.ts finds the same numbers in the text.
const STEM = "θˈɜː|fˈoːɹ|fˈɔː|fˈɪf|sˈɪks|sˈɛvən|(?<![\\p{L}ˈˌ])ˈeɪ|nˈaɪn";
const SECOND = `(?:ˈoʊ|ˈəʊ|tˈɛnz?)(?!\\p{L})|hˈʌndɹɪd|[ᵻɪ]lˈɛvən|twˈɛlv|(?:twˈɛn|${STEM})[tɾd]i|(?:${STEM})[tɾ]ˌ?iːn`;
const TEEN = new RegExp(`(${STEM})[tɾ]ˌ?iː(?=[nŋ])(?! ?[nŋ] (?:${SECOND}))`, "gu");
const teens = (sounds) => sounds.replace(TEEN, (_, stem) => `${stem.replace("ˈ", "ˌ")}tˈiː`);

async function say(tts, text, voice) {
  const fixes = [];
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) if (Object.hasOwn(WORDS, word)) fixes.push([word, await soundsOf(tts, word, voice)]);
  step = (sounds) => teens(fixes.reduce((all, [word, wrong]) => {
    // the whole word if it is there, then the start of one ("faraday's"), then part of a joined one ("beta-galactosidase")
    let at = ` ${all}`.indexOf(` ${wrong}`);
    for (let i = at; i >= 0; i = ` ${all}`.indexOf(` ${wrong}`, i + 1)) if (!/\p{L}/u.test(all[i + wrong.length] ?? "")) { at = i; break; }
    if (at < 0) at = all.indexOf(wrong);
    if (at < 0) { if (!all.includes(WORDS[word])) console.warn(`Not corrected: ${word} in ${JSON.stringify(text)}`); return all; }
    return all.slice(0, at) + WORDS[word] + all.slice(at + wrong.length);
  }, sounds));
  return tts.generate(text, { voice });
}

/** The model leaves long, uneven silences at both ends; trim them so pauses are deliberate. */
function trim(a) {
  let start = 0, end = a.length;
  while (start < end && Math.abs(a[start]) < 0.004) start++;
  while (end > start && Math.abs(a[end - 1]) < 0.004) end--;
  return a.subarray(Math.max(0, start - RATE * 0.03), Math.min(a.length, end + RATE * 0.08));
}

// One request at a time: `step` belongs to the line being said.
let last = Promise.resolve();
process.on("message", (m) => { last = last.then(() => answer(m)); });
async function answer({ id, voice, segments }) {
  try {
    const tts = await load();
    const pause = new Float32Array(Math.round(RATE * 0.22));
    const parts = [];
    for (const segment of segments) parts.push(trim((await say(tts, segment, voice)).audio), pause);
    const pcm = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((offset, p) => (pcm.set(p, offset), offset + p.length), 0);
    process.send({ id, pcm });
  } catch (err) {
    model = null;
    process.send({ id, error: String((err && err.message) || err) });
  }
}
process.on("disconnect", () => process.exit(0));
