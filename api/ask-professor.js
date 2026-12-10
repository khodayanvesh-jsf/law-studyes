let cachedModel = null;

async function pickModel(key) {
  if (cachedModel) return cachedModel;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
  const d = await r.json();
  const list = (d.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
    .map(m => m.name.replace(/^models\//, ""));
  cachedModel =
    list.find(n => /^gemini-(3|2\.5)-flash/i.test(n) && !/image|tts|thinking/i.test(n)) ||
    list.find(n => /flash/i.test(n) && !/image|tts/i.test(n)) ||
    list[0] || null;
  return cachedModel;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return res.status(500).json({ error: "GEMINI_API_KEY not set in Vercel Env Vars" });

  const { topic = "LL.B. Law Topic", question = "Explain simply for exam", lang = "en", excerpt = "" } = req.body || {};
  const langName = { en: "Indian English", te: "Telugu", hi: "Hindi" }[lang] || "Indian English";
  const prompt = `You are a friendly Indian LL.B. Law Professor. Answer in ${langName}.
Topic: ${topic}
Student request: ${question}
Notes excerpt: ${String(excerpt).slice(0, 1800)}
Give: (1) Simple concept explanation, (2) 1 landmark case or section, (3) 1-line exam memory tip. Keep under 160 words.`;

  try {
    const model = await pickModel(key);
    if (!model) return res.status(502).json({ error: "No generateContent Gemini model available for this API key." });
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const data = await r.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) return res.status(200).json({ answer: text.trim(), model });
    return res.status(502).json({ error: data?.error?.message || "Empty Gemini response", model });
  } catch (e) {
    return res.status(502).json({ error: String(e) });
  }
};