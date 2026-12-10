module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "GEMINI_API_KEY not set in Vercel Env Vars" });

  const { topic = "LL.B. Law Topic", question = "Explain simply for exam", lang = "en", excerpt = "" } = req.body || {};
  const langName = { en: "Indian English", te: "Telugu", hi: "Hindi" }[lang] || "Indian English";
  const prompt = `You are a friendly Indian LL.B. Law Professor. Answer in ${langName}.
Topic: ${topic}
Student request: ${question}
Notes excerpt: ${String(excerpt).slice(0, 1800)}
Give: (1) Simple concept explanation, (2) 1 landmark case or section, (3) 1-line exam memory tip. Keep under 160 words.`;

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const data = await r.json();
    const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response from AI Professor.";
    return res.status(200).json({ answer });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
};