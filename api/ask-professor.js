module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return res.status(500).json({ error: "GEMINI_API_KEY not set in Vercel Env Vars" });

  const { topic = "LL.B. Law Topic", question = "", mode = "explain", lang = "en", excerpt = "" } = req.body || {};
  const langName = { en: "Indian English", te: "Telugu", hi: "Hindi" }[lang] || "Indian English";

  const modeInstructions = {
    explain: "Give: 1) Simple concept explanation, 2) 1 landmark case or section, 3) 1-line exam memory tip. Under 160 words.",
    podcast: "Write a lively 6-line NotebookLM-style study dialogue between Professor and Student explaining this topic simply with 1 landmark case. Format each line as 'Professor: ...' or 'Student: ...'. Under 190 words.",
    cases: "List the top 2-3 landmark cases and key statutory sections for this topic with 1-line exam takeaways each. Under 160 words.",
    exam_tip: "Give a rapid 60-second exam revision checklist, key keywords to underline, and 1 easy memory hook. Under 140 words.",
    custom: `Answer this student doubt directly and clearly with section/case citation: ${question}. Under 160 words.`
  };

  const task = modeInstructions[mode] || modeInstructions.custom;
  const prompt = `You are a friendly Indian LL.B. Law Professor teaching in ${langName}.
Topic: ${topic}
Task: ${task}
Notes excerpt: ${String(excerpt).slice(0, 1800)}
Important: Output clean plain text only. Never use markdown asterisks (** or *) or hashtags (#).`;

  const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.0-flash-lite"];
  let lastErr = "No response from Gemini";
  for (const model of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      const data = await r.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (raw) {
        const clean = raw.replace(/\*\*/g, "").replace(/^\s*#+\s*/gm, "").trim();
        return res.status(200).json({ answer: clean, model, mode });
      }
      lastErr = data?.error?.message || "Empty response";
    } catch (e) { lastErr = String(e); }
  }
  return res.status(502).json({ error: lastErr });
};