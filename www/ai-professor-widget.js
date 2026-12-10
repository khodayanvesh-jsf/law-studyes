(() => {
  if (window.__lsStudioV4Loaded) return;
  window.__lsStudioV4Loaded = true;

  let selectedScope = "topic";   // "topic" | "unit"
  let selectedMode = "explain";  // "direct" | "explain" | "podcast" | "cases" | "exam_tip"
  let selectedUnitLabel = "";
  let rate = 1.0, loopOn = false, sleepMins = 0, sleepTimer = null;
  let lastAiText = "", lastAiMode = "explain";

  const MODE_META = {
    direct:   { name: "Direct Notes",    badge: "Full Read-Aloud",  desc: "Reads complete notes smoothly" },
    explain:  { name: "Prof. Lecture",   badge: "AI Classroom",     desc: "Bare Act, Essentials & Cases" },
    podcast:  { name: "2-Host Podcast",  badge: "NotebookLM Style", desc: "Male + Female study dialogue" },
    cases:    { name: "Landmark Cases",  badge: "Case Laws",        desc: "Facts, Ratio & Exam use" },
    exam_tip: { name: "Exam Strategy",   badge: "High-Score Plan",  desc: "Structure, Keywords & Hook" }
  };

  function getTopicTitle() {
    return document.querySelector("h1")\u25B6.textContent\u25B6.trim() || document.title || "Law Studyes";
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
    return idx >= 0 \u25B6 idx : 0;
  }

  function stepTopic(delta) {
    const list = findTopicButtons();
    if (!list.length) return false;
    const idx = getCurrentTopicIdx(list);
    const nextIdx = (idx + delta + list.length) % list.length;
    list[nextIdx].click();
    return true;
  }

  function openAudioModalIfClosed() {
    if (document.getElementById("lsUnifiedStudioV2")) return;
    // Find the bottom Audio Studio opener bar/button and click it
    const playerBtn = Array.from(document.querySelectorAll("button"))
      .find(el => !el.closest("#lsUnifiedStudioV2") && el.offsetParent !== null && /^Player$/i.test((el.textContent || "").trim()));
    if (playerBtn) { playerBtn.click(); return; }
    const opener = Array.from(document.querySelectorAll("button, div"))
      .find(el => !el.closest("#lsUnifiedStudioV2") && el.offsetParent !== null &&
        /AUDIO STUDIO|TAP TO OPEN|Select a Topic to Listen/i.test(el.textContent || "") &&
        (el.textContent || "").length < 120);
    if (opener) opener.click();
  }

  // Intercept "Listen to Unit X" buttons so they open the Studio for option selection BEFORE playing
  document.addEventListener("click", (e) => {
    const target = e.target\u25B6.closest\u25B6.("button, a, [role='button']");
    if (!target || target.closest("#lsUnifiedStudioV2")) return;
    const txt = (target.textContent || "").replace(/\s+/g, " ").trim();
    if (/Listen\s+to\s+Unit|Play\s+Unit|Unit\s+\d+\s+Audio/i.test(txt) && txt.length < 60) {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectedScope = "unit";
      selectedUnitLabel = txt.replace(/^Listen\s+to\s+/i, "").trim() || "Complete Unit";
      window.IndicLecturePlayer.stop();
      openAudioModalIfClosed();
      setTimeout(() => {
        mountUnifiedStudio();
        const box = document.getElementById("lsUnifiedStudioV2");
        if (box && typeof box.__lsRefreshSetup === "function") {
          box.__lsRefreshSetup(`${selectedUnitLabel} ready \u25B6 choose Voice & Professor Mode, then tap Start Audio Session.`);
        }
      }, 220);
    }
  }, true);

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

  function startFullUnitDirect() {
    const list = findTopicButtons();
    const startIdx = getCurrentTopicIdx(list);
    if (!list.length) {
      window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "unit" });
      return;
    }
    const items = [];
    for (let i = startIdx; i < list.length; i++) {
      const btn = list[i];
      const title = (btn.textContent || "").trim();
      items.push({
        title,
        text: i === startIdx \u25B6 getTopicExcerpt() : title,
        onSelect: () => {
          btn.click();
          setTimeout(() => {
            const st = window.IndicLecturePlayer.getState();
            if (st.playMode === "unit" && st.queue[st.queueIdx] && st.queue[st.queueIdx].title === title) {
              const fresh = getTopicExcerpt();
              if (fresh.length > 80) window.IndicLecturePlayer.play({ text: fresh, title, playMode: "unit" });
            }
          }, 300);
        }
      });
    }
    window.IndicLecturePlayer.playQueue(items, 0);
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
    box.style.cssText = "margin-top:8px;padding:15px;border-radius:16px;background:linear-gradient(180deg,#FDF9F4 0%,#F7EFE6 100%);border:1px solid #E2D1BE;color:#1F1B18;font-family:system-ui,-apple-system,sans-serif;max-height:78vh;overflow-y:auto;box-shadow:0 6px 24px rgba(123,30,43,0.08);";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
        <div>
          <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#7B1E2B;text-transform:uppercase;margin-bottom:2px;">Notebook Audio Studio</div>
          <div id="lsV2Topic" style="font-size:14.5px;font-weight:700;color:#1F1B18;line-height:1.3;"></div>
        </div>
        <span style="font-size:10.5px;padding:4px 9px;border-radius:999px;background:#7B1E2B;color:#FDF9F4;font-weight:700;white-space:nowrap;">Studio v4</span>
      </div>

      <div id="lsV2Status" style="font-size:12px;padding:8px 11px;border-radius:10px;background:#fff;border:1px solid #E5D5C5;color:#5F554E;margin-bottom:12px;">Choose Scope, Voice Engine & Professor Mode below, then tap Start Audio Session.</div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">1. WHAT TO PLAY</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:12px;">
        <button id="lsV2ScopeTopic" style="padding:9px 10px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;text-align:left;">Current Topic<div style="font-size:10.5px;font-weight:400;opacity:0.85;">Active lesson only</div></button>
        <button id="lsV2ScopeUnit" style="padding:9px 10px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;text-align:left;">Complete Unit<div id="lsV2UnitSub" style="font-size:10.5px;font-weight:400;opacity:0.85;">All topics in unit</div></button>
      </div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">2. VOICE ENGINE (SELECT BEFORE PLAY OR SWITCH LIVE)</div>
      <div id="lsV2Voices" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;"></div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">3. PROFESSOR & STUDIO MODE</div>
      <div id="lsV2Modes" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;"></div>

      <button id="lsV2DeepDiveBtn" style="width:100%;padding:11px 14px;border-radius:12px;border:none;background:linear-gradient(135deg,#1E1B4B 0%,#4F46E5 55%,#7C3AED 100%);color:#fff;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(79,70,229,0.32);margin-bottom:8px;">✨ Generate & Save Notebook Deep-Dive (Offline)</button>
      <div id="lsV2VaultRow" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:#F3E8FF;border:1px solid #DDD6FE;font-size:11.5px;color:#4C1D95;margin-bottom:10px;">
        <span id="lsV2VaultInfo">Offline Classes: checking...</span>
        <button id="lsV2OpenVaultBtn" style="padding:4px 9px;border-radius:7px;border:none;background:#4F46E5;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">My Saved Classes</button>
      </div>
      <div id="lsV2VaultList" style="display:none;margin-bottom:10px;max-height:160px;overflow-y:auto;background:#fff;border:1px solid #DDD6FE;border-radius:10px;padding:8px;"></div>
      <button id="lsV2StartBtn" style="width:100%;padding:12px 14px;border-radius:12px;border:none;background:linear-gradient(135deg,#7B1E2B 0%,#A12A3B 100%);color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(123,30,43,0.28);margin-bottom:10px;">\u25B6 Start Audio Session</button>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="lsV2Prev" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Prev</button>
        <button id="lsV2Pause" style="flex:1.4;padding:8px;border-radius:9px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:12px;font-weight:700;cursor:pointer;">Pause</button>
        <button id="lsV2Stop" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Stop</button>
        <button id="lsV2Next" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Next</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="lsV2Loop" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Loop: OFF</button>
        <button id="lsV2Speed" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Speed: 1.0x</button>
        <button id="lsV2Sleep" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Sleep: OFF</button>
      </div>

      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input id="lsV2AskInput" type="text" placeholder="Ask Professor a legal doubt on this topic..." style="flex:1;padding:8px 10px;border-radius:9px;border:1px solid #E5D5C5;font-size:12px;background:#fff;" />
        <button id="lsV2AskBtn" style="padding:8px 13px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Ask</button>
      </div>

      <div id="lsV2AiBox" style="display:none;padding:11px;border-radius:12px;background:#fff;border:1px solid #E5D5C5;font-size:12.5px;line-height:1.55;margin-top:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="lsV2AiTitle" style="color:#7B1E2B;">Studio Transcript</strong>
          <button id="lsV2ReadAi" style="padding:4px 10px;border-radius:7px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Replay Audio</button>
        </div>
        <div id="lsV2AiBody" style="white-space:pre-wrap;max-height:200px;overflow-y:auto;color:#2C2622;"></div>
      </div>
    `;
    card.appendChild(box);

    const statusEl = box.querySelector("#lsV2Status");
    const topicEl = box.querySelector("#lsV2Topic");
    const pauseBtn = box.querySelector("#lsV2Pause");
    const startBtn = box.querySelector("#lsV2StartBtn");
    const scopeTopicBtn = box.querySelector("#lsV2ScopeTopic");
    const scopeUnitBtn = box.querySelector("#lsV2ScopeUnit");
    const unitSubEl = box.querySelector("#lsV2UnitSub");
    const voicesWrap = box.querySelector("#lsV2Voices");
    const modesWrap = box.querySelector("#lsV2Modes");
    topicEl.textContent = getTopicTitle();

    function stylePill(el, active) {
      el.style.border = active \u25B6 "1.5px solid #7B1E2B" : "1px solid #E5D5C5";
      el.style.background = active \u25B6 "#7B1E2B" : "#fff";
      el.style.color = active \u25B6 "#fff" : "#1F1B18";
    }

    function updateStartLabel() {
      const snap = window.IndicLecturePlayer.getState();
      const vName = snap.voice\u25B6.label || "EN Female";
      const mName = MODE_META[selectedMode]\u25B6.name || "Prof. Lecture";
      const sName = selectedScope === "unit" \u25B6 (selectedUnitLabel || "Complete Unit") : "Current Topic";
      startBtn.textContent = `\u25B6 Start ${mName} \u25B6 ${sName} (${vName.split(" ")[0]})`;
      stylePill(scopeTopicBtn, selectedScope === "topic");
      stylePill(scopeUnitBtn, selectedScope === "unit");
      unitSubEl.textContent = selectedUnitLabel || "All topics in unit";
    }

    function renderVoices(activeIdx) {
      voicesWrap.innerHTML = "";
      voices.forEach((v, i) => {
        const btn = document.createElement("button");
        btn.textContent = v.label;
        const active = i === activeIdx;
        btn.style.cssText = `padding:7px 9px;border-radius:9px;font-size:12px;font-weight:${active \u25B6 "700" : "500"};cursor:pointer;border:${active \u25B6 "1.5px solid #7B1E2B" : "1px solid #E5D5C5"};background:${active \u25B6 "#7B1E2B" : "#fff"};color:${active \u25B6 "#fff" : "#1F1B18"};`;
        btn.onclick = () => {
          window.IndicLecturePlayer.switchVoice(i);
          updateStartLabel();
        };
        voicesWrap.appendChild(btn);
      });
    }

    function renderModes() {
      modesWrap.innerHTML = "";
      Object.entries(MODE_META).forEach(([key, info]) => {
        const btn = document.createElement("button");
        btn.setAttribute("data-mode", key);
        const active = key === selectedMode;
        btn.style.cssText = `padding:8px 9px;border-radius:10px;text-align:left;cursor:pointer;border:${active \u25B6 "1.5px solid #7B1E2B" : "1px solid #E5D5C5"};background:${active \u25B6 "#7B1E2B" : "#fff"};color:${active \u25B6 "#fff" : "#1F1B18"};`;
        btn.innerHTML = `<div style="font-size:12px;font-weight:700;">${info.name}</div><div style="font-size:10px;opacity:0.85;margin-top:1px;">${info.desc}</div>`;
        btn.onclick = () => {
          selectedMode = key;
          async function refreshVaultInfo() {
      const infoEl = box.querySelector("#lsV2VaultInfo");
      const listEl = box.querySelector("#lsV2VaultList");
      if (!window.LawStudyesOfflineVault || !infoEl) return;
      const items = await window.LawStudyesOfflineVault.listClasses();
      const totalMb = items.reduce((a, x) => a + (x.sizeBytes || 0), 0) / 1048576;
      infoEl.textContent = items.length \u25B6 `Saved Offline: ${items.length} class${items.length > 1 \u25B6 "es" : ""} (${totalMb.toFixed(1)} MB)` : "Offline Vault: 0 saved classes yet";
      if (listEl) {
        listEl.innerHTML = items.length \u25B6 "" : '<div style="font-size:11.5px;color:#6B7280;">Generate any Deep-Dive Class to save it offline on your device.</div>';
        items.forEach(item => {
          const row = document.createElement("div");
          row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 4px;border-bottom:1px solid #F3F4F6;font-size:12px;";
          row.innerHTML = `<div style="flex:1;min-width:0;"><div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${item.title}</div><div style="font-size:10.5px;color:#6B7280;">${(item.sizeBytes/1048576).toFixed(2)} MB · Offline</div></div>`;
          const pBtn = document.createElement("button");
          pBtn.textContent = "▶ Play";
          pBtn.style.cssText = "padding:4px 9px;border-radius:7px;border:none;background:#4F46E5;color:#fff;font-size:11px;font-weight:700;cursor:pointer;";
          pBtn.onclick = () => window.LawStudyesOfflineVault.openAuroraPlayer(item);
          const dBtn = document.createElement("button");
          dBtn.textContent = "×";
          dBtn.style.cssText = "padding:4px 7px;border-radius:7px;border:1px solid #E5E7EB;background:#fff;color:#6B7280;font-size:11px;cursor:pointer;";
          dBtn.onclick = async () => { await window.LawStudyesOfflineVault.deleteClass(item.id); refreshVaultInfo(); };
          row.appendChild(pBtn);
          row.appendChild(dBtn);
          listEl.appendChild(row);
        });
      }
    }

    box.querySelector("#lsV2OpenVaultBtn").onclick = () => {
      const listEl = box.querySelector("#lsV2VaultList");
      listEl.style.display = listEl.style.display === "none" \u25B6 "block" : "none";
      refreshVaultInfo();
    };

    box.querySelector("#lsV2DeepDiveBtn").onclick = async () => {
      const snap = window.IndicLecturePlayer.getState();
      const v = snap.voice;
      const list = findTopicButtons();
      const title = selectedScope === "unit" \u25B6 `${selectedUnitLabel || "Unit"} Deep-Dive: ${getTopicTitle()}` : `Deep-Dive: ${getTopicTitle()}`;
      const cacheId = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}::${v.lang}`;

      if (window.LawStudyesOfflineVault) {
        const cached = await window.LawStudyesOfflineVault.getClass(cacheId);
        if (cached && cached.audioBlob) {
          statusEl.textContent = "Opening saved offline Audio Class (0 data used)...";
          window.LawStudyesOfflineVault.openAuroraPlayer(cached);
          return;
        }
      }

      const unitOutline = selectedScope === "unit" && list.length
        \u25B6 "Unit Topics: " + list.map(b => (b.textContent || "").trim()).join(" | ") + "\n\nNotes: " : "";
      const excerpt = (unitOutline + getTopicExcerpt()).slice(0, 3200);
      statusEl.textContent = `Step 1/2: Writing Notebook Deep-Dive script (${v.lang.toUpperCase()})...`;

      try {
        const sr = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "deepdive", lang: v.lang, topic: title, excerpt })
        });
        const sd = await sr.json();
        if (!sd.answer) throw new Error(sd.error || "Script generation failed");

        statusEl.textContent = "Step 2/2: Synthesizing Gemini Multi-Speaker Audio & saving offline...";
        const ar = await fetch("https://law-studyes.vercel.app/api/podcast-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ script: sd.answer, lang: v.lang, style: "podcast" })
        });

        if (ar.ok && (ar.headers.get("content-type") || "").includes("audio")) {
          const blob = await ar.blob();
          const rec = {
            id: cacheId,
            title,
            lang: v.lang,
            script: sd.answer,
            audioBlob: blob,
            sizeBytes: blob.size,
            engine: ar.headers.get("x-audio-engine") || "Gemini Multi-Speaker"
          };
          if (window.LawStudyesOfflineVault) await window.LawStudyesOfflineVault.saveClass(rec);
          refreshVaultInfo();
          statusEl.textContent = `Saved offline (${(blob.size / 1048576).toFixed(2)} MB) — opening Aurora Player!`;
          window.LawStudyesOfflineVault.openAuroraPlayer(rec);
        } else {
          // Graceful fallback to chunked neural streaming
          statusEl.textContent = "Playing 2-Host Deep-Dive via Neural Stream...";
          window.IndicLecturePlayer.play({ text: sd.answer, title, playMode: "podcast", isPodcast: true });
        }
      } catch (err) {
        statusEl.textContent = "Could not generate Deep-Dive: " + (err.message || err);
      }
    };

    refreshVaultInfo();

    renderModes();
          updateStartLabel();
          statusEl.textContent = `Selected ${info.name} \u25B6 tap Start Audio Session to begin.`;
        };
        modesWrap.appendChild(btn);
      });
    }

    async function launchAiSession(mode, question = "") {
      const snap = window.IndicLecturePlayer.getState();
      const v = snap.voice;
      const list = findTopicButtons();
      const scopeTitle = selectedScope === "unit"
        \u25B6 `${selectedUnitLabel || "Complete Unit"} (${list.length || 1} Topics) \u25B6 ${getTopicTitle()}`
        : getTopicTitle();
      const unitOutline = selectedScope === "unit" && list.length
        \u25B6 "Unit Topics: " + list.map(b => (b.textContent || "").trim()).join(" | ") + "\n\nCurrent Topic Notes: "
        : "";
      const excerpt = (unitOutline + getTopicExcerpt()).slice(0, 3000);

      const aiBox = box.querySelector("#lsV2AiBox");
      const aiTitle = box.querySelector("#lsV2AiTitle");
      const aiBody = box.querySelector("#lsV2AiBody");
      const mName = mode === "custom" \u25B6 "AI Doubt Answer" : (MODE_META[mode]\u25B6.name || "AI Professor");
      lastAiMode = mode;
      aiBox.style.display = "block";
      aiTitle.textContent = `${mName} (${v.lang.toUpperCase()})`;
      aiBody.textContent = "Preparing professional studio session...";
      statusEl.textContent = `Generating ${mName} in ${v.label}...`;
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, lang: v.lang, topic: scopeTitle, excerpt, question })
        });
        const d = await r.json();
        lastAiText = d.answer || d.error || "No response.";
        aiBody.textContent = lastAiText;
        if (d.answer) {
          window.IndicLecturePlayer.play({
            text: lastAiText,
            title: `${mName}: ${getTopicTitle()}`,
            playMode: mode === "podcast" \u25B6 "podcast" : "ai",
            isPodcast: mode === "podcast"
          });
        }
      } catch {
        aiBody.textContent = "Network error contacting AI Professor.";
        statusEl.textContent = "Network error contacting AI Professor.";
      }
    }

    function startConfiguredSession() {
      if (selectedMode === "direct") {
        if (selectedScope === "unit") startFullUnitDirect();
        else window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "topic" });
      } else {
        launchAiSession(selectedMode);
      }
    }

    function syncFromEngine(snap) {
      statusEl.textContent = snap.statusText || "Ready.";
      if (snap.title && topicEl.textContent !== snap.title) topicEl.textContent = snap.title;
      pauseBtn.textContent = (snap.playing && !snap.paused) \u25B6 "Pause" : (snap.paused \u25B6 "Resume" : "Play");
      renderVoices(snap.voiceIdx);
      updateStartLabel();
    }

    box.__lsRefreshSetup = (msg) => {
      renderModes();
      renderVoices(window.IndicLecturePlayer.getState().voiceIdx);
      updateStartLabel();
      if (msg) statusEl.textContent = msg;
    };

    scopeTopicBtn.onclick = () => { selectedScope = "topic"; updateStartLabel(); statusEl.textContent = "Selected Current Topic \u25B6 tap Start Audio Session."; };
    scopeUnitBtn.onclick = () => { selectedScope = "unit"; updateStartLabel(); statusEl.textContent = "Selected Complete Unit \u25B6 tap Start Audio Session."; };
    startBtn.onclick = () => startConfiguredSession();

    pauseBtn.onclick = () => window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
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
      e.target.textContent = `Loop: ${loopOn \u25B6 "ON" : "OFF"}`;
    };
    box.querySelector("#lsV2Speed").onclick = (e) => {
      rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
      window.IndicLecturePlayer.setRate(rate);
      e.target.textContent = `Speed: ${rate.toFixed(rate % 1 \u25B6 2 : 1)}x`;
    };
    const sleeps = [0, 15, 30, 45, 60];
    box.querySelector("#lsV2Sleep").onclick = (e) => {
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      sleepMins = sleeps[(sleeps.indexOf(sleepMins) + 1) % sleeps.length];
      e.target.textContent = `Sleep: ${sleepMins \u25B6 sleepMins + "m" : "OFF"}`;
      if (sleepMins) sleepTimer = setTimeout(() => window.IndicLecturePlayer.stop(), sleepMins * 60000);
    };

    box.querySelector("#lsV2AskBtn").onclick = () => {
      const q = box.querySelector("#lsV2AskInput").value.trim();
      if (q) launchAiSession("custom", q);
    };
    box.querySelector("#lsV2ReadAi").onclick = () => {
      if (lastAiText) {
        window.IndicLecturePlayer.play({
          text: lastAiText,
          title: `Studio Replay: ${getTopicTitle()}`,
          playMode: lastAiMode === "podcast" \u25B6 "podcast" : "ai",
          isPodcast: lastAiMode === "podcast"
        });
      }
    };

    renderModes();
    syncFromEngine(window.IndicLecturePlayer.getState());
    window.IndicLecturePlayer.onStateChange(syncFromEngine);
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
