const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");

const VOICE_MAP = {
  "en:prof_female": "en-IN-NeerjaNeural",
  "en:prof_male":   "en-IN-PrabhatNeural",
  "te:prof_female": "te-IN-ShrutiNeural",
  "te:prof_male":   "te-IN-MohanNeural",
  "hi:prof_female": "hi-IN-SwaraNeural",
  "hi:prof_male":   "hi-IN-MadhurNeural"
};

function sanitizeForSsml(raw) {
  return String(raw || "")
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/=/g, " equals ")
    .replace(/[<>"'`\\/{}\[\]|~^]/g, " ")
    .replace(/[^\p{L}\p{N}.,!?;:()\-\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 700);
}

async function synthesizeOnce(voiceName, text) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const out = tts.toStream(text);
  const stream = out.audioStream || out;
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const body = req.method === "POST" ? (req.body || {}) : (req.query || {});
  const lang = body.lang || "en";
  const voiceKey = body.voice || "prof_female";
  const voiceName = VOICE_MAP[`${lang}:${voiceKey}`] || "en-IN-NeerjaNeural";
  const text = sanitizeForSsml(body.text);
  if (!text) return res.status(400).json({ error: "Missing text" });

  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const buf = await synthesizeOnce(voiceName, text);
      if (buf.length > 500) {
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.status(200).send(buf);
      }
    } catch (e) { lastErr = String(e); }
  }
  return res.status(502).json({ error: lastErr || "TTS failed" });
};