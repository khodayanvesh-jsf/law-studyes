(() => {
  const btn = document.createElement("button");
  btn.textContent = "AI Professor";
  Object.assign(btn.style, {
    position: "fixed", right: "14px", bottom: "74px", zIndex: "9999",
    background: "#1e3a8a", color: "#fff", border: "none", borderRadius: "999px",
    padding: "10px 16px", fontWeight: "700", boxShadow: "0 4px 14px rgba(0,0,0,.25)", cursor: "pointer"
  });

  const panel = document.createElement("div");
  Object.assign(panel.style, {
    position: "fixed", right: "14px", bottom: "124px", width: "310px", maxWidth: "92vw",
    background: "#0f172a", color: "#f8fafc", borderRadius: "14px", padding: "12px",
    boxShadow: "0 10px 30px rgba(0,0,0,.45)", zIndex: "9999", display: "none", fontFamily: "system-ui,sans-serif"
  });

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong>AI Professor Studio</strong>
      <button id="lsProfClose" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">&times;</button>
    </div>
    <select id="lsProfVoice" style="width:100%;padding:6px;border-radius:8px;margin-bottom:8px;background:#1e293b;color:#fff;border:1px solid #334155;"></select>
    <div style="display:flex;gap:6px;margin-bottom:8px;">
      <button id="lsProfPlay" style="flex:1;padding:7px;border-radius:8px;border:none;background:#16a34a;color:#fff;font-weight:600;cursor:pointer;">Play Lecture</button>
      <button id="lsProfStop" style="padding:7px 10px;border-radius:8px;border:none;background:#dc2626;color:#fff;cursor:pointer;">Stop</button>
    </div>
    <input id="lsProfQ" placeholder="Ask doubt (e.g. Explain with case law)" style="width:100%;box-sizing:border-box;padding:7px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff;margin-bottom:6px;" />
    <button id="lsProfAsk" style="width:100%;padding:7px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;">Ask AI Professor</button>
    <div id="lsProfAns" style="margin-top:8px;font-size:13px;line-height:1.45;max-height:180px;overflow:auto;white-space:pre-wrap;color:#e2e8f0;"></div>
  `;

  document.body.append(btn, panel);
  const sel = panel.querySelector("#lsProfVoice");
  (window.IndicLecturePlayer?.VOICES || []).forEach((v, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = v.label; sel.appendChild(o);
  });

  btn.onclick = () => { panel.style.display = panel.style.display === "none" ? "block" : "none"; };
  panel.querySelector("#lsProfClose").onclick = () => { panel.style.display = "none"; };
  panel.querySelector("#lsProfStop").onclick = () => window.IndicLecturePlayer?.stop();

  const getContext = () => {
    const h = document.querySelector("h1,h2,.topic-title")?.textContent?.trim() || document.title;
    const body = (document.querySelector("main,.note-content,#noteContent") || document.body).innerText.slice(0, 1800);
    const tid = h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    return { topic: h, tid, excerpt: body };
  };

  panel.querySelector("#lsProfPlay").onclick = async () => {
    const v = window.IndicLecturePlayer.VOICES[Number(sel.value) || 0];
    const ctx = getContext();
    const ansBox = panel.querySelector("#lsProfAns"); ansBox.textContent = "Loading " + v.label + "..."; const res = await window.IndicLecturePlayer.play({ topicId: ctx.tid, lang: v.lang, voice: v.id, fallbackText: ctx.excerpt }); ansBox.textContent = res.engine === "indic-neural-mp3" ? "Playing AI Neural Lecture: " + v.label : "Playing fallback voice (" + v.label + ")";
  };

  panel.querySelector("#lsProfAsk").onclick = async () => {
    const v = window.IndicLecturePlayer.VOICES[Number(sel.value) || 0];
    const ctx = getContext();
    const q = panel.querySelector("#lsProfQ").value.trim() || "Explain this topic simply for LL.B. exams";
    const ansBox = panel.querySelector("#lsProfAns");
    ansBox.textContent = "Thinking...";
    try {
      const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: ctx.topic, question: q, lang: v.lang, excerpt: ctx.excerpt })
      });
      const d = await r.json();
      ansBox.textContent = d.answer || d.error || "Could not load explanation.";
    } catch (e) { ansBox.textContent = "Offline or network error."; }
  };
})();