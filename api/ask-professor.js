module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return res.status(500).json({ error: "GEMINI_API_KEY not set in Vercel Env Vars" });

  const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
  const { topic = "LL.B. Law Topic", question = "", mode = "explain", lang = "en", excerpt = "", content = "" } = body;
  const notes = String(excerpt || content || "").slice(0, 3000);
  const langName = { en: "Indian English", te: "natural Telugu (clear spoken style with English legal terms)", hi: "natural Hindi (clear spoken style with English legal terms)" }[lang] || "Indian English";

  const modeInstructions = {
    explain: "Deliver a structured, authoritative Indian LL.B. Professor classroom lecture (320-400 words) with these spoken sections: 1. Introduction and Core Legal Principle, 2. Relevant Statutory Provision / Bare Act, 3. Essential Legal Ingredients, 4. Two Landmark Indian or Common Law Cases with brief facts and ratio, 5. LL.B. Exam Writing Tip and Memory Hook. Speak naturally as if lecturing law students.",
    podcast: "Write an engaging 10-turn NotebookLM-style legal study podcast (320-380 words) between Professor and Student breaking down this topic deeply with real-life Indian examples and 2 landmark cases. Format EVERY line strictly as 'Professor: ...' or 'Student: ...' on its own line.",
    cases: "Present the top 3-4 landmark cases and key statutory sections for this topic (240-320 words). For each case give: Case Name, Brief Facts, Legal Principle Held, and Exam Application.",
    exam_tip: "Give a high-scoring LL.B. exam strategy (220-280 words): exact answer structure (Intro, Essentials, Cases, Conclusion), key statutory phrases to underline, common mistakes students make, and 1 strong memory acronym.",
    custom: `Answer this LL.B. student doubt thoroughly like a senior Law Professor (200-280 words) with exact section/article numbers, 1-2 relevant cases, and a clear takeaway: ${question}`
  };

  const task = modeInstructions[mode] || modeInstructions.custom;
  const prompt = `You are a senior, articulate Indian LL.B. Law Professor teaching in ${langName}.
Topic: ${topic}
Task: ${task}
Reference Notes: ${notes}
Formatting rules: Output clean spoken plain text only. Never use markdown asterisks (** or *), hashtags (#), or bullet symbols.`;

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
        const clean = raw.replace(/\*\*/g, "").replace(/\*/g, "").replace(/^\s*#+\s*/gm, "").trim();
        return res.status(200).json({ answer: clean, model, mode });
      }
      lastErr = data?.error?.message || "Empty response";
    } catch (e) { lastErr = String(e); }
  }
  return res.status(502).json({ error: lastErr });
};
