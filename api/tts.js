const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");

const VOICE_MAP = {
  "en:prof_female": "en-IN-NeerjaNeural",
  "en:prof_male":   "en-IN-PrabhatNeural",
  "te:prof_female": "te-IN-ShrutiNeural",
  "te:prof_male":   "te-IN-MohanNeural",
  "hi:prof_female": "hi-IN-SwaraNeural",
  "hi:prof_male":   "hi-IN-MadhurNeural",
};

function cleanText(raw) {
  return String(raw || "")
    .replace(/[*_`#~<>|&"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 450);
}

function synthWithTimeout(voiceName, text, ms = 5500) {
  return Promise.race([
    (async () => {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(text);
      const chunks = [];
      await new Promise((resolve, reject) => {
        audioStream.on("data", c => chunks.push(c));
        audioStream.on("end", resolve);
        audioStream.on("error", reject);
      });
      const buf = Buffer.concat(chunks);
      if (buf.length < 400) throw new Error("Empty audio buffer");
      return buf;
    })(),
    new Promise((_, rej) => setTimeout(() => rej(new Error("TTS synthesis timeout")), ms))
  ]);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const lang = (body.lang || "en").toLowerCase();
    const voice = body.voice || "prof_female";
    const text = cleanText(body.text);
    if (!text) return res.status(400).json({ error: "Missing text" });

    const voiceName = VOICE_MAP[`${lang}:${voice}`] || "en-IN-NeerjaNeural";
    let buf;
    try {
      buf = await synthWithTimeout(voiceName, text, 5500);
    } catch {
      buf = await synthWithTimeout(voiceName, text.slice(0, 260), 4500);
    }

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.status(200).send(buf);
  } catch (err) {
    return res.status(504).json({ error: String(err.message || err) });
  }
};
