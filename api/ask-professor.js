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
  const notes = String(excerpt || content || "").slice(0, 6500);

  const langRules = {
    en: "Write strictly in natural, warm conversational Indian English.",
    te: "ABSOLUTE SCRIPT RULE: Write 100% of every word, sentence, reaction, legal term, section number, and case name strictly in Telugu Unicode script (?????? ???????? ???????). NEVER use Romanized Telugu (Tenglish) and NEVER write English words in Latin letters. Transliterate legal terms and case names into Telugu script (for example: ??????? 2(????), ??????? ??????????? ?????? 1872, ???????? ??????? ????????, ???????? ??????? ?????????? ?????? ???? ??????). Only the line prefixes HostA: and HostB: may use English letters.",
    hi: "ABSOLUTE SCRIPT RULE: Write 100% of every word, sentence, reaction, legal term, section number, and case name strictly in Hindi Devanagari script (?????? ???????? ???? ??? ??). NEVER use Romanized Hindi (Hinglish) and NEVER write English words in Latin letters. Transliterate legal terms and case names into Devanagari script (for example: ???? 2(??), ?????? ?????? ??????? 1872, ??????? ???? ???????, ??????? ???? ????????? ????? ??? ?????). Only the line prefixes HostA: and HostB: may use English letters."
  };

  const modeInstructions = {
    deepdive: `Write a captivating, NotebookLM-style 2-Host Audio Overview deep-dive (14 to 18 natural conversational turns, ~420-520 words) unpacking the hidden logic of this LL.B. law topic WITHOUT heavy academic jargon.
Speakers MUST be labeled strictly as "HostA:" (warm, sharp female legal analyst) and "HostB:" (engaging, authoritative male law professor) on every line.
Style rules:
- Open with an intriguing hook about why this legal rule matters in real life.
- Include natural short human reactions in the target language script.
- Weave in the exact Indian statutory section/article, 2 landmark cases told like real stories, and a crisp exam takeaway at the end.
- Zero markdown, zero stage directions in brackets, pure spoken dialogue.`,
    explain: "Deliver a structured, authoritative Indian LL.B. Professor classroom lecture (320-400 words) with: 1. Core Legal Principle & Real-Life Hook, 2. Bare Act / Statutory Provision, 3. Essential Legal Ingredients, 4. Two Landmark Cases with facts & ratio, 5. LL.B. Exam Writing Tip. Speak naturally as a mentor.",
    podcast: `Write a lively 12-turn 2-Host legal study podcast (~340-400 words) strictly using "HostA:" and "HostB:" on every line, breaking down this topic with real-life Indian examples and 2 landmark cases. Zero markdown or brackets.`,
    cases: "Present the top 3-4 landmark cases and statutory sections (240-320 words): Case Name, Brief Facts, Ratio Decidendi, and Exam Application.",
    exam_tip: "Give a high-scoring LL.B. exam strategy (220-280 words): answer structure, statutory keywords to underline, common mistakes, and 1 strong memory hook.",
    custom: `Answer this LL.B. student doubt thoroughly like a senior Law Professor (200-280 words) with exact section/article numbers and 1-2 relevant cases: ${question}`
  };

  const task = modeInstructions[mode] || modeInstructions.custom;
  const langRule = langRules[lang] || langRules.en;
  const prompt = `You are creating a premium audio study class for Indian 3-Year LL.B. law students.
${langRule}
Topic: ${topic}
Task: ${task}
Reference Notes: ${notes}
Unit coverage rule: If the topic is a Complete Unit with multiple sub-units listed in Reference Notes, you MUST cover EVERY sub-unit sequentially in a cohesive masterclass without skipping any sub-unit.
Formatting rules: Plain spoken text only. Never use asterisks (** or *), hashtags (#), or bullet symbols.`;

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
        return res.status(200).json({ answer: clean, model, mode, lang });
      }
      lastErr = data?.error?.message || "Empty response";
    } catch (e) { lastErr = String(e); }
  }
  return res.status(502).json({ error: lastErr });
};
