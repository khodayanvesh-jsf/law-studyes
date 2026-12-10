(() => {
  let activeVoiceIdx = 0;
  function mountInsidePlayer() {
    if (document.getElementById("lsAiProfEmbedded")) return true;
    const anchor = Array.from(document.querySelectorAll("button,div,label,span"))
      .find(el => el.children.length === 0 && /Import NotebookLM Audio|Voice Engine/i.test(el.textContent || ""));
    if (!anchor) return false;
    const host = anchor.closest(".overflow-y-auto, .space-y-4, .space-y-3, [role='dialog'] > div") || anchor.parentElement?.parentElement;
    if (!host) return false;

    const voices = window.IndicLecturePlayer?.VOICES || [];
    const shortLabels = ["EN Female (Neerja)", "EN Male (Prabhat)", "TE Female (Shruti)", "TE Male (Mohan)", "HI Female (Swara)", "HI Male (Madhur)"];

    const box = document.createElement("div");
    box.id = "lsAiProfEmbedded";
    box.style.cssText = "margin-top:12px;padding:12px;border-radius:12px;background:#FBF7F2;border:1px solid #E5D5C5;color:#1F1B18;font-family:system-ui,sans-serif;";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#7B1E2B;font-size:13px;">AI Professor Studio (Indian Neural Voices)</strong>
        <span style="font-size:11px;color:#5F554E;">EN • TE • HI</span>
      </div>
      <div id="lsVoiceGrid" style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px;"></div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <button type="button" id="lsProfPlay" style="flex:1;padding:7px;border-radius:8px;border:none;background:#7B1E2B;color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Play AI Lecture</button>
        <button type="button" id="lsProfStop" style="padding:7px 12px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;color:#1F1B18;font-size:12px;cursor:pointer;">Stop</button>
      </div>
      <div style="display:flex;gap:4px;margin-bottom:6px;flex-wrap:wrap;">
        <button type="button" class="lsQuickQ" data-q="Explain this topic simply for LL.B. exams" style="padding:4px 8px;border-radius:999px;border:1px solid #D6C3B3;background:#fff;font-size:11px;cursor:pointer;">Explain Simply</button>
        <button type="button" class="lsQuickQ" data-q="List key landmark cases and sections for this topic" style="padding:4px 8px;border-radius:999px;border:1px solid #D6C3B3;background:#fff;font-size:11px;cursor:pointer;">Landmark Cases</button>
        <button type="button" class="lsQuickQ" data-q="Give a short exam memory summary" style="padding:4px 8px;border-radius:999px;border:1px solid #D6C3B3;background:#fff;font-size:11px;cursor:pointer;">Exam Tip</button>
      </div>
      <div style="display:flex;gap:6px;">
        <input id="lsProfQ" placeholder="Ask AI Professor a doubt..." style="flex:1;padding:7px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;color:#1F1B18;font-size:12px;" />
        <button type="button" id="lsProfAsk" style="padding:7px 12px;border-radius:8px;border:none;background:#1F1B18;color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Ask</button>
      </div>
      <div id="lsProfAns" style="margin-top:8px;font-size:12px;line-height:1.45;max-height:180px;overflow:auto;white-space:pre-wrap;color:#3B332E;"></div>
    `;
    host.appendChild(box);

    const grid = box.querySelector("#lsVoiceGrid");
    const renderVoices = () => {
      grid.innerHTML = "";
      voices.forEach((v, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = shortLabels[i] || v.label;
        const active = i === activeVoiceIdx;
        b.style.cssText = `padding:6px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid ${active ? "#7B1E2B" : "#D6C3B3"};background:${active ? "#7B1E2B" : "#fff"};color:${active ? "#fff" : "#1F1B18"};`;
        b.onclick = () => { activeVoiceIdx = i; renderVoices(); };
        grid.appendChild(b);
      });
    };
    renderVoices();

    const getCtx = () => {
      const h = document.querySelector("h1")?.textContent?.trim() || document.title;
      const body = (document.querySelector("main") || document.body).innerText.slice(0, 1800);
      const tid = h.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      return { topic: h, tid, excerpt: body };
    };

    const ansBox = box.querySelector("#lsProfAns");
    box.querySelector("#lsProfStop").onclick = () => { window.IndicLecturePlayer?.stop(); ansBox.textContent = "Stopped."; };
    box.querySelector("#lsProfPlay").onclick = async () => {
      const v = voices[activeVoiceIdx] || voices[0];
      const ctx = getCtx();
      ansBox.textContent = "Loading " + v.label + "...";
      const res = await window.IndicLecturePlayer.play({ topicId: ctx.tid, lang: v.lang, voice: v.id, fallbackText: ctx.excerpt });
      ansBox.textContent = res.engine === "indic-neural-mp3" ? "Playing AI Neural Lecture: " + v.label : "Playing fallback voice (" + v.label + ")";
    };

    const runAsk = async (qText) => {
      const v = voices[activeVoiceIdx] || voices[0];
      const ctx = getCtx();
      ansBox.textContent = "Thinking...";
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: ctx.topic, question: qText, lang: v.lang, excerpt: ctx.excerpt })
        });
        const d = await r.json();
        ansBox.textContent = d.answer || d.error || "Could not load explanation.";
      } catch { ansBox.textContent = "Offline or network error."; }
    };

    box.querySelector("#lsProfAsk").onclick = () => runAsk(box.querySelector("#lsProfQ").value.trim() || "Explain this topic simply for LL.B. exams");
    box.querySelectorAll(".lsQuickQ").forEach(b => { b.onclick = () => runAsk(b.dataset.q); });
    return true;
  }

  function cleanStatusBar() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeValue && /Device TTS|EN\s*\?/.test(n.nodeValue)) {
        n.nodeValue = n.nodeValue
          .replace(/\s*\?\s*Device TTS/g, " • Device TTS")
          .replace(/EN\s*\?\s*\?/g, "EN ✓ •")
          .replace(/TE\s*\?\s*\?/g, "TE ✓ •")
          .replace(/HI\s*\?/g, "HI ✓");
      }
    }
  }

  if (!mountInsidePlayer()) {
    const obs = new MutationObserver(() => { cleanStatusBar(); mountInsidePlayer(); });
    obs.observe(document.body, { childList: true, subtree: true });
  }
  setInterval(cleanStatusBar, 800);
})();