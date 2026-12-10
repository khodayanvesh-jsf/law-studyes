(() => {
  function mountInsidePlayer() {
    if (document.getElementById("lsAiProfEmbedded")) return true;
    const anchor = Array.from(document.querySelectorAll("button,div,label,span"))
      .find(el => el.children.length === 0 && /Import NotebookLM Audio|Voice Engine/i.test(el.textContent || ""));
    if (!anchor) return false;
    const host = anchor.closest(".overflow-y-auto, .space-y-4, .space-y-3, [role='dialog'] > div") || anchor.parentElement?.parentElement;
    if (!host) return false;

    const box = document.createElement("div");
    box.id = "lsAiProfEmbedded";
    box.style.cssText = "margin-top:12px;padding:12px;border-radius:12px;background:#FBF7F2;border:1px solid #E5D5C5;color:#1F1B18;font-family:system-ui,sans-serif;";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="color:#7B1E2B;font-size:13px;">AI Professor Studio (Indian Neural Voices)</strong>
        <span style="font-size:11px;color:#5F554E;">EN • TE • HI</span>
      </div>
      <label for="lsProfVoice" style="display:block;font-size:11px;font-weight:600;color:#5F554E;margin-bottom:4px;">Select Indian Neural Voice (6 Voices)</label><select id="lsProfVoice" style="display:block;width:100%;min-height:36px;padding:6px 8px;border-radius:8px;margin-bottom:8px;background:#fff;color:#1F1B18;border:1px solid #7B1E2B;font-size:13px;appearance:auto;"></select>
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
      <div id="lsProfAns" style="margin-top:8px;font-size:12px;line-height:1.45;max-height:160px;overflow:auto;white-space:pre-wrap;color:#3B332E;"></div>
    `;
    host.appendChild(box);

    const sel = box.querySelector("#lsProfVoice");
    (window.IndicLecturePlayer?.VOICES || []).forEach((v, i) => {
      const o = document.createElement("option");
      o.value = i; o.textContent = v.label; sel.appendChild(o);
    });

    const getCtx = () => {
      const h = document.querySelector("h1")?.textContent?.trim() || document.title;
      const body = (document.querySelector("main") || document.body).innerText.slice(0, 1800);
      const tid = h.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      return { topic: h, tid, excerpt: body };
    };

    const ansBox = box.querySelector("#lsProfAns");
    box.querySelector("#lsProfStop").onclick = () => { window.IndicLecturePlayer?.stop(); ansBox.textContent = "Stopped."; };
    box.querySelector("#lsProfPlay").onclick = async () => {
      const v = window.IndicLecturePlayer.VOICES[Number(sel.value) || 0];
      const ctx = getCtx();
      ansBox.textContent = "Loading " + v.label + "...";
      const res = await window.IndicLecturePlayer.play({ topicId: ctx.tid, lang: v.lang, voice: v.id, fallbackText: ctx.excerpt });
      ansBox.textContent = res.engine === "indic-neural-mp3" ? "Playing AI Neural Lecture: " + v.label : "Playing fallback voice (" + v.label + ")";
    };

    const runAsk = async (qText) => {
      const v = window.IndicLecturePlayer.VOICES[Number(sel.value) || 0];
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

  if (!mountInsidePlayer()) {
    const obs = new MutationObserver(() => { if (mountInsidePlayer()) obs.disconnect(); });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function cleanStatusBar() {
    document.querySelectorAll("div,span,p").forEach(el => {
      if (el.children.length === 0 && /Device TTS/.test(el.textContent || "") && el.textContent.includes("?")) {
        el.textContent = el.textContent
          .replace(/\s*\?\s*Device TTS/g, " ? Device TTS")
          .replace(/EN\s*\?\s*\?/g, "EN ? ?")
          .replace(/TE\s*\?\s*\?/g, "TE ? ?")
          .replace(/HI\s*\?/g, "HI ?");
      }
    });
  }
  setInterval(cleanStatusBar, 800);

})();