// Downloads the neural voice model at build time so the running app does not have to.
import { KokoroTTS } from "kokoro-js";
await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
