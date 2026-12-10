(() => {
  if (window.__lsStudioV3Loaded) return;
  window.__lsStudioV3Loaded = true;

  let rate = 1.0, loopOn = false, sleepMins = 0, sleepTimer = null;
  let lastAiText = "", lastAiMode = "explain";

  function getTopicTitle() {
    return document.querySelector("h1")?.textContent?.trim() || document.title || "Law Studyes";
  }

  function getTopicExcerpt() {
    const main = document.querySelector("main") || document.body;
    return (main.innerText || "").replace(/\s+/g, " ").trim().slice(0, 6000);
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

  function getCurrentTopicIdx(list) {
    const curClean = getTopicTitle().replace(/^\d+\.\s*/, "").trim().toLowerCase();
    const idx = list.findIndex(el => {
      const t = (el.textContent || "").replace(/^\d+\.\s*/, "").trim().toLowerCase();
      return t === curClean || (el.className || "").includes("7B1E2B");
    });
    return idx >= 0 ? idx : 0;
  }

  function stepTopic(delta) {
    const list = findTopicButtons();
    if (!list.length) return false;
    const idx = getCurrentTopicIdx(list);
    const nextIdx = (idx + delta + list.length) % list.length;
    list[nextIdx].click();
    return true;
  }

  function startFullUnitPlay() {
    const list = findTopicButtons();
    const startIdx = getCurrentTopicIdx(list);
    if (!list.length) {
      window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "unit" });
      return;
    }
    // Build live unit queue starting from current topic through end of unit
    const items = [];
    for (let i = startIdx; i < list.length; i++) {
      const btn = list[i];
      const title = (btn.textContent || "").trim();
      items.push({
        title,
        text: i === startIdx ? getTopicExcerpt() : title,
        onSelect: () => {
          btn.click();
          setTimeout(() => {
            const st = window.IndicLecturePlayer.getState();
            if (st.playMode === "unit" && st.queue[st.queueIdx] && st.queue[st.queueIdx].title === title) {
              const fresh = getTopicExcerpt();
              if (fresh.length > 80) {
                window.IndicLecturePlayer.play({ text: fresh, title, playMode: "unit" });
              }
            }
          }, 300);
        }
      });
    }
    window.IndicLecturePlayer.playQueue(items, 0);
  }

  // Unify Minimized Bottom Audio Bar with IndicLecturePlayer so both always control the EXACT same playback
  function bindMiniBarOnce() {
    const playBtn = document.getElementById("audioPlayPauseBtn");
    if (playBtn && !playBtn.__lsUnifiedBound) {
      playBtn.__lsUnifiedBound = true;
      playBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
      }, true);
    }
    if (typeof window.togglePlayPause === "function" && !window.__lsUnifiedGlobalToggle) {
      window.__lsUnifiedGlobalToggle = true;
      window.togglePlayPause = () => window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
    }
    if (typeof window.stopAudio === "function" && !window.__lsUnifiedGlobalStop) {
      window.__lsUnifiedGlobalStop = true;
      window.stopAudio = () => window.IndicLecturePlayer.stop();
    }
  }

  function mountUnifiedStudio() {
    bindMiniBarOnce();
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

    const voices = window.IndicLecturePlayer.VOICES;
    const box = document.createElement("div");
    box.id = "lsUnifiedStudioV2";
    box.style.cssText = "margin-top:8px;padding:14px;border-radius:14px;background:#FBF7F2;border:1px solid #E5D5C5;color:#1F1B18;font-family:system-ui,sans-serif;max-height:76vh;overflow-y:auto;";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
        <div id="lsV2Topic" style="font-size:14px;font-weight:700;color:#1F1B18;line-height:1.3;"></div>
        <span style="font-size:11px;padding:3px 8px;border-radius:999px;background:#7B1E2B;color:#fff;font-weight:600;white-space:nowrap;">Studio v3</span>
      </div>
      <div id="lsV2Status" style="font-size:12px;padding:7px 10px;border-radius:8px;background:#fff;border:1px solid #E5D5C5;color:#5F554E;margin-bottom:10px;">Ready ? tap Play Topic, Play Full Unit, or AI Professor.</div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button id="lsV2PlayTopic" style="padding:8px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Play Current Topic</button>
        <button id="lsV2PlayUnit" style="padding:8px;border-radius:9px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:12px;font-weight:700;cursor:pointer;">Play Full Unit</button>
      </div>

      <div style="font-size:11px;font-weight:700;color:#7B1E2B;margin-bottom:6px;">VOICE ENGINE (APPLIES IMMEDIATELY TO TOPIC, UNIT & AI)</div>
      <div id="lsV2Voices" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;"></div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="lsV2Prev" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Prev</button>
        <button id="lsV2Pause" style="flex:1.4;padding:8px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-weight:700;cursor:pointer;">Play / Pause</button>
        <button id="lsV2Stop" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Stop</button>
        <button id="lsV2Next" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-weight:600;cursor:pointer;">Next</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="lsV2Loop" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Loop: OFF</button>
        <button id="lsV2Speed" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Speed: 1.0x</button>
        <button id="lsV2Sleep" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:12px;cursor:pointer;">Sleep: OFF</button>
      </div>

      <div style="font-size:11px;font-weight:700;color:#7B1E2B;margin-bottom:6px;">PROFESSIONAL AI PROFESSOR (AUTO-SPEAKS IN SELECTED VOICE)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
        <button data-ai="explain" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Prof. Lecture</button>
        <button data-ai="podcast" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">2-Host Podcast</button>
        <button data-ai="cases" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Landmark Cases</button>
        <button data-ai="exam_tip" style="padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Exam Strategy</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input id="lsV2AskInput" type="text" placeholder="Ask a legal doubt on this topic..." style="flex:1;padding:8px 10px;border-radius:9px;border:1px solid #E5D5C5;font-size:12px;background:#fff;" />
        <button id="lsV2AskBtn" style="padding:8px 12px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Ask</button>
      </div>
      <div id="lsV2AiBox" style="display:none;padding:10px;border-radius:10px;background:#fff;border:1px solid #E5D5C5;font-size:12.5px;line-height:1.5;margin-top:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="lsV2AiTitle" style="color:#7B1E2B;">AI Professor</strong>
          <button id="lsV2ReadAi" style="padding:4px 10px;border-radius:7px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Replay Lecture</button>
        </div>
        <div id="lsV2AiBody" style="white-space:pre-wrap;max-height:200px;overflow-y:auto;"></div>
      </div>
    `;
    card.appendChild(box);

    const statusEl = box.querySelector("#lsV2Status");
    const topicEl = box.querySelector("#lsV2Topic");
    const pauseBtn = box.querySelector("#lsV2Pause");
    const voicesWrap = box.querySelector("#lsV2Voices");
    topicEl.textContent = getTopicTitle();

    function renderVoices(activeIdx) {
      voicesWrap.innerHTML = "";
      voices.forEach((v, i) => {
        const btn = document.createElement("button");
        btn.textContent = v.label;
        const active = i === activeIdx;
        btn.style.cssText = `padding:7px 8px;border-radius:9px;font-size:12px;font-weight:${active ? "700" : "500"};cursor:pointer;border:1px solid ${active ? "#7B1E2B" : "#E5D5C5"};background:${active ? "#7B1E2B" : "#fff"};color:${active ? "#fff" : "#1F1B18"};`;
        btn.onclick = () => {
          window.IndicLecturePlayer.switchVoice(i, getTopicExcerpt(), getTopicTitle());
        };
        voicesWrap.appendChild(btn);
      });
    }

    function syncFromEngine(snap) {
      statusEl.textContent = snap.statusText || "Ready.";
      if (snap.title && topicEl.textContent !== snap.title) topicEl.textContent = snap.title;
      pauseBtn.textContent = (snap.playing && !snap.paused) ? "Pause" : (snap.paused ? "Resume" : "Play");
      renderVoices(snap.voiceIdx);
    }

    syncFromEngine(window.IndicLecturePlayer.getState());
    window.IndicLecturePlayer.onStateChange(syncFromEngine);

    box.querySelector("#lsV2PlayTopic").onclick = () => {
      window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "topic" });
    };
    box.querySelector("#lsV2PlayUnit").onclick = () => startFullUnitPlay();
    box.querySelector("#lsV2Pause").onclick = () => {
      window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
    };
    box.querySelector("#lsV2Stop").onclick = () => window.IndicLecturePlayer.stop();

    box.querySelector("#lsV2Prev").onclick = () => {
      const wasPlaying = window.IndicLecturePlayer.getState().playing;
      if (!stepTopic(-1)) { statusEl.textContent = "No previous topic found."; return; }
      setTimeout(() => {
        const t = getTopicTitle();
        topicEl.textContent = t;
        if (wasPlaying) window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: t, playMode: "topic" });
        else statusEl.textContent = "Topic: " + t;
      }, 280);
    };
    box.querySelector("#lsV2Next").onclick = () => {
      const wasPlaying = window.IndicLecturePlayer.getState().playing;
      if (!stepTopic(1)) { statusEl.textContent = "No next topic found."; return; }
      setTimeout(() => {
        const t = getTopicTitle();
        topicEl.textContent = t;
        if (wasPlaying) window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: t, playMode: "topic" });
        else statusEl.textContent = "Topic: " + t;
      }, 280);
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
        sleepTimer = setTimeout(() => { window.IndicLecturePlayer.stop(); }, sleepMins * 60000);
      }
    };

    async function runAi(mode, question = "") {
      const snap = window.IndicLecturePlayer.getState();
      const v = snap.voice;
      const title = getTopicTitle();
      const excerpt = getTopicExcerpt();
      const aiBox = box.querySelector("#lsV2AiBox");
      const aiTitle = box.querySelector("#lsV2AiTitle");
      const aiBody = box.querySelector("#lsV2AiBody");
      const titles = { explain: "Professor Lecture", podcast: "2-Host Legal Podcast", cases: "Landmark Cases", exam_tip: "Exam Strategy", custom: "AI Doubt Answer" };
      lastAiMode = mode;
      aiBox.style.display = "block";
      aiTitle.textContent = `${titles[mode] || "AI Professor"} (${v.lang.toUpperCase()})`;
      aiBody.textContent = "Preparing professional lecture...";
      statusEl.textContent = `Generating ${titles[mode] || "AI Lecture"}...`;
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, lang: v.lang, topic: title, excerpt, question })
        });
        const d = await r.json();
        lastAiText = d.answer || d.error || "No response.";
        aiBody.textContent = lastAiText;
        if (d.answer) {
          // Auto-play the full professional lecture in the selected voice (2-host switches Male/Female per line!)
          window.IndicLecturePlayer.play({
            text: lastAiText,
            title: `${titles[mode]}: ${title}`,
            playMode: mode === "podcast" ? "podcast" : "ai",
            isPodcast: mode === "podcast"
          });
        }
      } catch {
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
      if (lastAiText) {
        window.IndicLecturePlayer.play({
          text: lastAiText,
          title: `AI Lecture: ${getTopicTitle()}`,
          playMode: lastAiMode === "podcast" ? "podcast" : "ai",
          isPodcast: lastAiMode === "podcast"
        });
      }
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
