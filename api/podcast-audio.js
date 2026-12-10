function pcmToWav(pcmBuf, sampleRate = 24000, channels = 1, bitDepth = 16) {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return res.status(500).json({ fallback: true, error: "GEMINI_API_KEY missing" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const script = String(body.script || "").trim().slice(0, 3800);
    const style = body.style || "podcast"; // "podcast" | "lecture"
    const gender = body.gender || "male";
    if (!script) return res.status(400).json({ fallback: true, error: "Empty script" });

    const isMulti = style === "podcast" && /HostA\s*:/i.test(script) && /HostB\s*:/i.test(script);
    const speechConfig = isMulti
      ? {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              { speaker: "HostA", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } },
              { speaker: "HostB", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } }
            ]
          }
        }
      : {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: gender === "female" ? "Aoede" : "Charon" }
          }
        };

    const promptText = isMulti
      ? `Read this engaging, warm NotebookLM-style legal podcast conversation naturally with expressive human pacing and warmth:\n\n${script}`
      : `Speak this Indian LL.B. Law Professor lecture warmly, clearly, and authoritatively with natural classroom pacing:\n\n${script}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 52000);
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig
          }
        })
      }
    );
    clearTimeout(timer);

    const data = await r.json();
    const part = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData && p.inlineData.data);
    if (!part) {
      return res.status(502).json({ fallback: true, error: data?.error?.message || "No audio returned" });
    }

    const mime = String(part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000");
    const rawBuf = Buffer.from(part.inlineData.data, "base64");
    const outBuf = /wav/i.test(mime) ? rawBuf : pcmToWav(rawBuf, 24000, 1, 16);

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("X-Audio-Engine", isMulti ? "gemini-multi-speaker" : "gemini-expressive-tts");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.status(200).send(outBuf);
  } catch (err) {
    return res.status(504).json({ fallback: true, error: String(err.message || err) });
  }
};
