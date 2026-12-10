(() => {
  let voiceIdx = 0, rate = 1.0, loopOn = false, sleepMins = 0, sleepTimer = null;
  let lastAiText = "", activeText = "";
  const shortLabels = ["EN Female (Neerja)", "EN Male (Prabhat)", "TE Female (Shruti)", "TE Male (Mohan)", "HI Female (Swara)", "HI Male (Madhur)"];

  function getTopicTitle() {
    return document.querySelector("h1")?.textContent?.trim() || document.title;
  }
  function getCtx() {
    const h = getTopicTitle();
    const body = (document.querySelector("main") || document.body).innerText.slice(0, 1800);
    return { topic: h, excerpt: body };
  }

  function findTopicButtons() {
    const explicit = Array.from(document.querySelectorAll("[data-topic-id]")).filter(el => !el.closest("#lsUnifiedStudioV2"));
    if (explicit.length > 1) return explicit;
    return Array.from(document.querySelectorAll("button, a, li, [role='button']"))
      .filter(el => {
        if (el.closest("#lsUnifiedStudioV2")) return false;
        const txt = (el.textContent || "").trim();
        return /^\d+\.\s+\S/.test(txt) && txt.length > 6 && txt.length < 160 && el.offsetParent !== null;
      });
  }

  function stepTopic(delta) {
    const list = findTopicButtons();
    if (!list.length) return false;
    const curClean = getCtx().topic.replace(/^\d+\.\s*/, "").trim().toLowerCase();
    let idx = list.findIndex(el => {
      const t = (el.textContent || "").replace(/^\d+\.\s*/, "").trim().toLowerCase();
      return t === curClean || (el.className || "").includes("7B1E2B");
    });
    if (idx < 0) idx = 0;
    const nextIdx = (idx + delta + list.length) % list.length;
    list[nextIdx].click();
    return true;
  }

  function mountUnifiedStudio() {
    const existing = document.getElementById("lsUnifiedStudioV2");
    if (existing) {
      const tEl = existing.querySelector("#lsV2Topic");
      const cur = getTopicTitle();
      if (tEl && tEl.textContent !== cur) tEl.textContent = cur;
      return true;
    }

    const a = Array.from(document.querySelectorAll("h1,h2,h3,h4,div,span"))
      .find(el => /Law Studyes Audio Player/i.test(el.textContent || "") && (el.textContent || "").length < 60);
    const b = Array.from(document.querySelectorAll("button,label,div,span"))
      .find(el => /Import NotebookLM Audio/i.test(el.textContent || "") && (el.textContent || "").length < 60);
    if (!a || !b) return false;

    let card = a.parentElement;
    while (card && card !== document.body && !card.contains(b)) card = card.parentElement;
    if (!card || card === document.body) return false;

    const headerRow = Array.from(card.children).find(c => c.contains(a));
    Array.from(card.children).forEach(ch => {
      if (ch !== headerRow && ch.id !== "lsUnifiedStudioV2") ch.style.display = "none";
    });

    const voices = window.IndicLecturePlayer?.VOICES || [
      { id: "prof_female", lang: "en", label: "Indian Female (Neerja)" },
      { id: "prof_male",   lang: "en", label: "Indian Male (Prabhat)" },
      { id: "prof_female", lang: "te", label: "Telugu Female (Shruti)" },
      { id: "prof_male",   lang: "te", label: "Telugu Male (Mohan)" },
      { id: "prof_female", lang: "hi", label: "Hindi Female (Swara)" },
      { id: "prof_male",   lang: "hi", label: "Hindi Male (Madhur)" }
    ];

    const box = document.createElement("div");
    box.id = "lsUnifiedStudioV2";
    box.style.cssText = "margin-top:8px;padding:14px;border-radius:14px;background:#FBF7F2;border:1px solid #E5D5C5;color:#1F1B18;font-family:system-ui,sans-serif;max-height:74vh;overflow-y:auto;";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
        <div id="lsV2Topic" style="font-size:14px;font-weight:700;color:#1F1B18;line-height:1.3;"></div>
        <span style="font-size:11px;padding:3px 8px;border-radius:999px;background:#7B1E2B;color:#fff;font-weight:600;white-space:nowrap;">Studio v2</span>
      </div>
      <div id="lsV2Status" style="font-size:12px;padding:7px 10px;border-radius:8px;background:#fff;border:1px solid #E5D5C5;color:#5F554E;margin-bottom:10px;">Ready ? tap Play or choose an AI Professor mode.</div>
      <div style="font-size:11px;font-weight:700;color:#7B1E2B;margin-bottom:6px;">VOICE (SWITCHES IMMEDIATELY)</div>
      <div id="lsV2Voices" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="lsV2Prev" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Prev</button>
        <button id="lsV2Play" style="flex:1.4;padding:8px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-weight:700;cursor:pointer;">Play</button>
        <button id="lsV2Pause" style="flex:1.2;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Pause</button>
        <button id="lsV2Stop" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Stop</button>
        <button id="lsV2Next" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Next</button>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="lsV2Loop" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Loop: OFF</button>
        <button id="lsV2Speed" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Speed: 1.0x</button>
        <button id="lsV2Sleep" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Sleep: OFF</button>
      </div>
      <div style="font-size:11px;font-weight:700;color:#7B1E2B;margin-bottom:6px;">AI PROFESSOR (GEMINI)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
        <button data-ai="explain" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Explain Simply</button>
        <button data-ai="podcast" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">2-Host Podcast</button>
        <button data-ai="cases" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Landmark Cases</button>
        <button data-ai="exam_tip" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Exam Tip</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input id="lsV2AskInput" type="text" placeholder="Ask a legal doubt on this topic..." style="flex:1;padding:8px 10px;border-radius:9px;border:1px solid #E5D5C5;font-size:12px;background:#fff;" />
        <button id="lsV2AskBtn" style="padding:8px 12px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Ask</button>
      </div>
      <div id="lsV2AiBox" style="display:none;padding:10px;border-radius:10px;background:#fff;border:1px solid #E5D5C5;font-size:12.5px;line-height:1.5;margin-top:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="lsV2AiTitle" style="color:#7B1E2B;">AI Professor</strong>
          <button id="lsV2ReadAi" style="padding:4px 10px;border-radius:7px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Read Aloud</button>
        </div>
        <div id="lsV2AiBody" style="white-space:pre-wrap;max-height:180px;overflow-y:auto;"></div>
      </div>
    `;
    card.appendChild(box);

    const statusEl = box.querySelector("#lsV2Status");
    const topicEl = box.querySelector("#lsV2Topic");
    const pauseBtn = box.querySelector("#lsV2Pause");
    const voicesWrap = box.querySelector("#lsV2Voices");
    topicEl.textContent = getCtx().topic;

    function setStatus(msg) { statusEl.textContent = msg; }

    function renderVoices() {
      voicesWrap.innerHTML = "";
      voices.forEach((v, i) => {
        const btn = document.createElement("button");
        btn.textContent = shortLabels[i] || v.label;
        const active = i === voiceIdx;
        btn.style.cssText = `padding:7px 8px;border-radius:9px;font-size:12px;font-weight:${active ? "700" : "500"};cursor:pointer;border:1px solid ${active ? "#7B1E2B" : "#E5D5C5"};background:${active ? "#7B1E2B" : "#fff"};color:${active ? "#fff" : "#1F1B18"};`;
        btn.onclick = () => {
          voiceIdx = i;
          renderVoices();
          const textToPlay = activeText || getCtx().excerpt;
          playText(textToPlay, `Switching to ${shortLabels[i]}...`);
        };
        voicesWrap.appendChild(btn);
      });
    }
    renderVoices();

    async function playText(text, loadingMsg) {
      const v = voices[voiceIdx] || voices[0];
      activeText = text || getCtx().excerpt;
      pauseBtn.textContent = "Pause";
      setStatus(loadingMsg || `Loading ${shortLabels[voiceIdx]}...`);
      const res = await window.IndicLecturePlayer.play({
        lang: v.lang,
        voice: v.id,
        text: activeText
      });
      if (!res || res.engine === "aborted") return;
      if (res.ok) setStatus(`Playing ${shortLabels[voiceIdx]} (${res.engine})`);
      else setStatus(`Audio unavailable (${res.engine}).`);
    }

    box.querySelector("#lsV2Play").onclick = () => playText(getCtx().excerpt);
    box.querySelector("#lsV2Pause").onclick = () => {
      const st = window.IndicLecturePlayer.getState();
      if (st.playing && !st.paused) {
        if (window.IndicLecturePlayer.pause()) {
          pauseBtn.textContent = "Resume";
          setStatus("Paused.");
        }
      } else if (st.paused) {
        if (window.IndicLecturePlayer.resume()) {
          pauseBtn.textContent = "Pause";
          setStatus(`Playing ${shortLabels[voiceIdx]} (resumed)`);
        }
      } else {
        playText(activeText || getCtx().excerpt);
      }
    };
    box.querySelector("#lsV2Stop").onclick = () => {
      window.IndicLecturePlayer.stop();
      pauseBtn.textContent = "Pause";
      setStatus("Stopped.");
    };
    box.querySelector("#lsV2Prev").onclick = () => {
      const wasPlaying = window.IndicLecturePlayer.getState().playing;
      if (!stepTopic(-1)) return setStatus("No previous topic found.");
      setTimeout(() => {
        topicEl.textContent = getCtx().topic;
        activeText = getCtx().excerpt;
        setStatus(`Topic: ${getCtx().topic}`);
        if (wasPlaying) playText(activeText);
      }, 250);
    };
    box.querySelector("#lsV2Next").onclick = () => {
      const wasPlaying = window.IndicLecturePlayer.getState().playing;
      if (!stepTopic(1)) return setStatus("No next topic found.");
      setTimeout(() => {
        topicEl.textContent = getCtx().topic;
        activeText = getCtx().excerpt;
        setStatus(`Topic: ${getCtx().topic}`);
        if (wasPlaying) playText(activeText);
      }, 250);
    };

    const speeds = [0.75, 1.0, 1.25, 1.5, 2.0];
    box.querySelector("#lsV2Loop").onclick = (e) => {
      loopOn = !loopOn;
      window.IndicLecturePlayer.setLoop(loopOn);
      e.target.textContent = `Loop: ${loopOn ? "ON" : "OFF"}`;
    };
    box.querySelector("#lsV2Speed").onclick = (e) => {
      rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
      window.IndicLecturePlayer.setRate(rate);
      e.target.textContent = `Speed: ${rate.toFixed(rate % 1 ? 2 : 1)}x`;
    };
    const sleeps = [0, 15, 30, 45, 60];
    box.querySelector("#lsV2Sleep").onclick = (e) => {
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      sleepMins = sleeps[(sleeps.indexOf(sleepMins) + 1) % sleeps.length];
      e.target.textContent = `Sleep: ${sleepMins ? sleepMins + "m" : "OFF"}`;
      if (sleepMins) {
        sleepTimer = setTimeout(() => {
          window.IndicLecturePlayer.stop();
          pauseBtn.textContent = "Pause";
          setStatus("Sleep timer ended ? stopped.");
        }, sleepMins * 60000);
      }
    };

    async function runAi(mode, question = "") {
      const v = voices[voiceIdx] || voices[0];
      const ctx = getCtx();
      const aiBox = box.querySelector("#lsV2AiBox");
      const aiTitle = box.querySelector("#lsV2AiTitle");
      const aiBody = box.querySelector("#lsV2AiBody");
      const titles = { explain: "Simple Explanation", podcast: "2-Host Podcast", cases: "Landmark Cases", exam_tip: "Exam Tip", custom: "AI Doubt Answer" };
      aiBox.style.display = "block";
      aiTitle.textContent = `${titles[mode] || "AI Professor"} (${v.lang.toUpperCase()})`;
      aiBody.textContent = "Thinking...";
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, lang: v.lang, topic: ctx.topic, content: ctx.excerpt, question })
        });
        const d = await r.json();
        lastAiText = d.answer || d.error || "No response.";
        aiBody.textContent = lastAiText;
      } catch (err) {
        aiBody.textContent = "Network error contacting AI Professor.";
      }
    }

    box.querySelectorAll("[data-ai]").forEach(btn => {
      btn.onclick = () => runAi(btn.getAttribute("data-ai"));
    });
    box.querySelector("#lsV2AskBtn").onclick = () => {
      const q = box.querySelector("#lsV2AskInput").value.trim();
      if (q) runAi("custom", q);
    };
    box.querySelector("#lsV2ReadAi").onclick = () => {
      if (lastAiText) playText(lastAiText, `Reading AI notes in ${shortLabels[voiceIdx]}...`);
    };

    return true;
  }

  let mountTimer = null;
  function scheduleMount() {
    if (mountTimer) return;
    mountTimer = setTimeout(() => { mountTimer = null; mountUnifiedStudio(); }, 250);
  }
  new MutationObserver(scheduleMount).observe(document.body || document.documentElement, { childList: true, subtree: true });
  window.addEventListener("DOMContentLoaded", () => setTimeout(mountUnifiedStudio, 300));
})();
