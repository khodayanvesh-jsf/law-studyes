(() => {
  let voiceIdx = 0, rate = 1.0, loopOn = false, sleepMins = 0, lastAiText = "";
  const shortLabels = ["EN Female (Neerja)", "EN Male (Prabhat)", "TE Female (Shruti)", "TE Male (Mohan)", "HI Female (Swara)", "HI Male (Madhur)"];

  function getCtx() {
    const h = document.querySelector("h1")?.textContent?.trim() || document.title;
    const body = (document.querySelector("main") || document.body).innerText.slice(0, 1800);
    const tid = h.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    return { topic: h, tid, excerpt: body };
  }

  function syncMiniBar(titleText) {
    document.querySelectorAll("div,span").forEach(el => {
      if (el.children.length === 0 && /Ready to listen|Select a topic to listen/i.test(el.textContent || "")) {
        el.textContent = titleText;
      }
    });
  }

  function stepTopic(delta) {
    const list = Array.from(document.querySelectorAll("[data-topic-id]"));
    const curTitle = getCtx().topic;
    const idx = list.findIndex(el => el.className.includes("7B1E2B") || el.textContent?.includes(curTitle));
    if (idx >= 0 && list[idx + delta]) list[idx + delta].click();
  }

  function mountUnifiedStudio() {
    const existing = document.getElementById("lsUnifiedStudioV2");
    if (existing) {
      const tEl = existing.querySelector("#lsV2Topic");
      if (tEl) tEl.textContent = getCtx().topic;
      return true;
    }

    // Lowest common ancestor of modal title and Import NotebookLM Audio = exact Audio Player card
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
      <div id="lsV2Status" style="font-size:12px;padding:7px 10px;border-radius:8px;background:#fff;border:1px solid #E5D5C5;color:#5F554E;margin-bottom:10px;">Ready — tap Play or choose an AI Professor mode.</div>
      <div style="display:grid;grid-template-columns:1fr 2fr 1fr 1fr 1fr;gap:5px;margin-bottom:8px;">
        <button type="button" id="lsV2Prev" style="padding:9px 4px;border-radius:10px;border:1px solid #D6C3B3;background:#fff;font-weight:700;font-size:12px;cursor:pointer;">Prev</button>
        <button type="button" id="lsV2Play" style="padding:9px;border-radius:10px;border:none;background:#7B1E2B;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">Play</button>
        <button type="button" id="lsV2Pause" style="padding:9px 4px;border-radius:10px;border:1px solid #D6C3B3;background:#fff;font-weight:600;font-size:12px;cursor:pointer;">Pause</button>
        <button type="button" id="lsV2Stop" style="padding:9px 4px;border-radius:10px;border:1px solid #D6C3B3;background:#fff;font-weight:600;font-size:12px;cursor:pointer;">Stop</button>
        <button type="button" id="lsV2Next" style="padding:9px 4px;border-radius:10px;border:1px solid #D6C3B3;background:#fff;font-weight:700;font-size:12px;cursor:pointer;">Next</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">
        <button type="button" id="lsV2Loop" style="padding:5px 10px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:11px;font-weight:600;cursor:pointer;">Loop: OFF</button>
        <button type="button" id="lsV2Speed" style="padding:5px 10px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:11px;font-weight:600;cursor:pointer;">Speed: 1.0x</button>
        <button type="button" id="lsV2Sleep" style="padding:5px 10px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:11px;font-weight:600;cursor:pointer;">Sleep: OFF</button>
        <label style="padding:5px 10px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:11px;font-weight:600;cursor:pointer;margin-left:auto;">
          Import Audio <input id="lsV2File" type="file" accept="audio/*" style="display:none;" />
        </label>
      </div>
      <div style="font-size:11px;font-weight:700;color:#5F554E;margin-bottom:5px;">Indian Neural Voice (EN • TE • HI)</div>
      <div id="lsV2Voices" style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:10px;"></div>
      <div style="font-size:11px;font-weight:700;color:#5F554E;margin-bottom:5px;">AI Professor Modes (Gemini)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px;">
        <button type="button" class="lsV2Mode" data-mode="explain" style="padding:7px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Explain Simply</button>
        <button type="button" class="lsV2Mode" data-mode="podcast" style="padding:7px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">2-Host Podcast</button>
        <button type="button" class="lsV2Mode" data-mode="cases" style="padding:7px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Landmark Cases</button>
        <button type="button" class="lsV2Mode" data-mode="exam_tip" style="padding:7px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Exam Tip</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input id="lsV2Q" placeholder="Ask AI Professor any doubt..." style="flex:1;padding:8px;border-radius:8px;border:1px solid #D6C3B3;background:#fff;color:#1F1B18;font-size:12px;" />
        <button type="button" id="lsV2Ask" style="padding:8px 14px;border-radius:8px;border:none;background:#1F1B18;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Ask</button>
      </div>
      <div id="lsV2AnsWrap" style="display:none;background:#fff;border:1px solid #E5D5C5;border-radius:10px;padding:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="lsV2AnsTitle" style="font-size:12px;color:#7B1E2B;">AI Professor</strong>
          <button type="button" id="lsV2ReadAi" style="padding:4px 9px;border-radius:999px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Read Aloud</button>
        </div>
        <div id="lsV2Ans" style="font-size:12.5px;line-height:1.5;max-height:190px;overflow:auto;white-space:pre-wrap;color:#1F1B18;"></div>
      </div>
    `;
    card.appendChild(box);
    box.querySelector("#lsV2Topic").textContent = getCtx().topic;

    const statusEl = box.querySelector("#lsV2Status");
    const setStatus = m => { statusEl.textContent = m; };
    const vGrid = box.querySelector("#lsV2Voices");
    const renderVoices = () => {
      vGrid.innerHTML = "";
      voices.forEach((v, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = shortLabels[i] || v.label;
        const on = i === voiceIdx;
        b.style.cssText = `padding:6px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid ${on ? "#7B1E2B" : "#D6C3B3"};background:${on ? "#7B1E2B" : "#fff"};color:${on ? "#fff" : "#1F1B18"};`;
        b.onclick = async () => {
          voiceIdx = i;
          renderVoices();
          setStatus("Selected voice: " + b.textContent);
          if (window.IndicLecturePlayer?.active) {
            const v = voices[voiceIdx];
            const prev = window.IndicLecturePlayer.lastOpts || {};
            setStatus("Switching to " + b.textContent + "...");
            const res = await window.IndicLecturePlayer.play({
              topicId: prev.topicId || getCtx().tid,
              lang: v.lang, voice: v.id, rate, loop: loopOn,
              fallbackText: prev.fallbackText || getCtx().excerpt
            });
            if (res.engine !== "aborted") setStatus("Playing " + b.textContent + " (" + res.engine + ")");
          }
        };
        vGrid.appendChild(b);
      });
    };
    renderVoices();

    const playCurrent = async () => {
      const v = voices[voiceIdx] || voices[0];
      const ctx = getCtx();
      box.querySelector("#lsV2Topic").textContent = ctx.topic;
      syncMiniBar(ctx.topic);
      setStatus("Loading " + (shortLabels[voiceIdx] || v.label) + "...");
      const res = await window.IndicLecturePlayer.play({ topicId: ctx.tid, lang: v.lang, voice: v.id, rate, loop: loopOn, fallbackText: ctx.excerpt });
      setStatus("Playing " + (shortLabels[voiceIdx] || v.label) + " (" + res.engine + ")");
    };

    box.querySelector("#lsV2Play").onclick = playCurrent;
    box.querySelector("#lsV2Prev").onclick = () => { stepTopic(-1); setTimeout(playCurrent, 180); };
    box.querySelector("#lsV2Next").onclick = () => { stepTopic(1); setTimeout(playCurrent, 180); };

    const pauseBtn = box.querySelector("#lsV2Pause");
    pauseBtn.onclick = () => {
      const a = window.IndicLecturePlayer?.audio;
      if (a && a.src && !a.paused) { a.pause(); pauseBtn.textContent = "Resume"; setStatus("Paused."); }
      else if (a && a.src && a.paused) { a.play(); pauseBtn.textContent = "Pause"; setStatus("Resumed."); }
      else if ("speechSynthesis" in window) {
        if (window.speechSynthesis.paused) { window.speechSynthesis.resume(); pauseBtn.textContent = "Pause"; setStatus("Resumed."); }
        else { window.speechSynthesis.pause(); pauseBtn.textContent = "Resume"; setStatus("Paused."); }
      }
    };
    box.querySelector("#lsV2Stop").onclick = () => { window.IndicLecturePlayer?.stop(); pauseBtn.textContent = "Pause"; setStatus("Stopped."); };

    const loopBtn = box.querySelector("#lsV2Loop");
    loopBtn.onclick = () => {
      loopOn = !loopOn;
      window.IndicLecturePlayer?.setLoop(loopOn);
      loopBtn.textContent = "Loop: " + (loopOn ? "ON" : "OFF");
      loopBtn.style.background = loopOn ? "#7B1E2B" : "#fff";
      loopBtn.style.color = loopOn ? "#fff" : "#1F1B18";
    };

    const speeds = [0.85, 1.0, 1.25, 1.5];
    const spdBtn = box.querySelector("#lsV2Speed");
    spdBtn.onclick = () => {
      rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
      window.IndicLecturePlayer?.setSpeed(rate);
      spdBtn.textContent = "Speed: " + rate.toFixed(2).replace(/0$/, "") + "x";
    };

    const sleeps = [0, 15, 30];
    const slpBtn = box.querySelector("#lsV2Sleep");
    slpBtn.onclick = () => {
      sleepMins = sleeps[(sleeps.indexOf(sleepMins) + 1) % sleeps.length];
      window.IndicLecturePlayer?.setSleepTimer(sleepMins);
      slpBtn.textContent = "Sleep: " + (sleepMins ? sleepMins + "m" : "OFF");
    };

    box.querySelector("#lsV2File").onchange = e => {
      const file = e.target.files?.[0];
      if (!file || !window.IndicLecturePlayer?.audio) return;
      window.IndicLecturePlayer.stop();
      const a = window.IndicLecturePlayer.audio;
      a.src = URL.createObjectURL(file);
      a.playbackRate = rate;
      a.loop = loopOn;
      a.play();
      syncMiniBar(file.name);
      setStatus("Playing imported audio: " + file.name);
    };

    const ansWrap = box.querySelector("#lsV2AnsWrap");
    const ansTitle = box.querySelector("#lsV2AnsTitle");
    const ansEl = box.querySelector("#lsV2Ans");
    const runAi = async (mode, label, qText = "") => {
      const v = voices[voiceIdx] || voices[0];
      const ctx = getCtx();
      ansWrap.style.display = "block";
      ansTitle.textContent = label + " (" + v.lang.toUpperCase() + ")";
      ansEl.textContent = "Thinking...";
      setStatus("AI Professor generating " + label + "...");
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: ctx.topic, mode, question: qText, lang: v.lang, excerpt: ctx.excerpt })
        });
        const d = await r.json();
        lastAiText = d.answer || "";
        ansEl.textContent = d.answer || d.error || "Could not load explanation.";
        setStatus(d.answer ? "Ready — tap Read Aloud to listen." : "Error from AI Professor.");
      } catch { ansEl.textContent = "Offline or network error."; setStatus("Network error."); }
    };

    box.querySelectorAll(".lsV2Mode").forEach(b => { b.onclick = () => runAi(b.dataset.mode, b.textContent); });
    box.querySelector("#lsV2Ask").onclick = () => {
      const q = box.querySelector("#lsV2Q").value.trim();
      runAi(q ? "custom" : "explain", q ? "AI Doubt Answer" : "Explain Simply", q);
    };
    box.querySelector("#lsV2ReadAi").onclick = async () => {
      if (!lastAiText) return;
      const v = voices[voiceIdx] || voices[0];
      const lbl = shortLabels[voiceIdx] || v.label;
      setStatus("Loading " + lbl + "...");
      const res = await window.IndicLecturePlayer.play({ topicId: "__ai_live__", lang: v.lang, voice: v.id, rate, loop: false, fallbackText: lastAiText });
      if (res.engine !== "aborted") setStatus("Reading AI response (" + lbl + ", " + res.engine + ")");
    };
    return true;
  }

  document.addEventListener("click", () => {
    setTimeout(mountUnifiedStudio, 60);
    setTimeout(mountUnifiedStudio, 250);
  }, true);
  window.addEventListener("DOMContentLoaded", () => setTimeout(mountUnifiedStudio, 300));
})();