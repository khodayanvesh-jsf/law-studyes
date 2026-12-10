(() => {
  if (window.__lsStudioV44Loaded) return;
  window.__lsStudioV44Loaded = true;

  let selectedScope = "topic";
  let selectedMode = "explain";
  let selectedUnitLabel = "";
  let selectedLength = "medium";
  let scannedImageB64 = "", scannedImageMime = "image/jpeg", scannedImageName = "";
  let rate = 1.0, loopOn = false, sleepMins = 0, sleepTimer = null;
  let lastAiText = "", lastAiMode = "explain", lastQuestionText = "";

  const MODE_META = {
    direct:   { name: "Direct Notes",    desc: "Reads complete notes smoothly" },
    explain:  { name: "Prof. Lecture",   desc: "Bare Act, Essentials & Cases" },
    podcast:  { name: "2-Host Podcast",  desc: "Male + Female study dialogue" },
    cases:    { name: "Landmark Cases",  desc: "Facts, Ratio & Exam use" },
    exam_tip: { name: "Exam Strategy",   desc: "Structure, Keywords & Hook" }
  };

  function getTopicTitle() {
    return document.querySelector("h1")?.textContent?.trim() || document.title || "Law Studyes";
  }

  function getSubjectAndUnit() {
    let subject = "Law Studyes";
    let unit = selectedUnitLabel || "Unit 1";
    const subMatch = Array.from(document.querySelectorAll("div,span,h2,h3,button"))
      .map(el => (el.textContent || "").trim())
      .find(t => /Semester\s+[IVX]+\s*\u00B7|Law of Contract|Law of Torts|Constitutional Law|Family Law|CrPC|IPC|BNS|Jurisprudence|Property Law|Company Law|Labour Law|Administrative Law/i.test(t) && t.length < 90);
    if (subMatch) subject = subMatch.replace(/^Semester\s+[IVX]+\s*\u00B7\s*/i, "").trim();
    if (!selectedUnitLabel) {
      const uMatch = Array.from(document.querySelectorAll("button,div,span,h2,h3"))
        .map(el => (el.textContent || "").trim())
        .find(t => /^Unit\s+\d+\b/i.test(t) && t.length < 40);
      if (uMatch) unit = uMatch.match(/^Unit\s+\d+/i)[0];
    }
    return { subject, unit };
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

  async function collectAllUnitSubUnits() {
    const list = findTopicButtons();
    if (list.length <= 1) return { count: 1, digest: getTopicExcerpt() };
    const origIdx = getCurrentTopicIdx(list);
    const perLimit = Math.max(320, Math.floor(5800 / list.length));
    const sections = [];
    for (let i = 0; i < list.length; i++) {
      const btn = list[i];
      const subTitle = (btn.textContent || "").replace(/\s+/g, " ").trim();
      btn.click();
      await new Promise(r => setTimeout(r, 35));
      const body = getTopicExcerpt().slice(0, perLimit);
      sections.push("[Sub-Unit " + (i + 1) + ": " + subTitle + "]\n" + body);
    }
    if (list[origIdx]) list[origIdx].click();
    return { count: list.length, digest: sections.join("\n\n").slice(0, 6400) };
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
    const playerBtn = Array.from(document.querySelectorAll("button"))
      .find(el => !el.closest("#lsUnifiedStudioV2") && el.offsetParent !== null && /^Player$/i.test((el.textContent || "").trim()));
    if (playerBtn) { playerBtn.click(); return; }
    const bar = document.getElementById("audioCurrentTitle") || document.getElementById("audioQueueCounter");
    if (bar) bar.click();
  }

  document.addEventListener("click", (e) => {
    const target = e.target && e.target.closest ? e.target.closest("button, a, [role='button']") : null;
    if (!target || target.closest("#lsUnifiedStudioV2")) return;
    const txt = (target.textContent || "").replace(/\s+/g, " ").trim();
    if (/Listen\s+to\s+Unit|Play\s+Unit|Unit\s+\d+\s+Audio/i.test(txt) && txt.length < 60) {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectedScope = "unit";
      selectedUnitLabel = txt.replace(/^Listen\s+to\s+/i, "").trim() || "Unit 1";
      if (window.IndicLecturePlayer) window.IndicLecturePlayer.stop();
      setTimeout(() => openAudioModalIfClosed(), 30);
      setTimeout(() => {
        mountUnifiedStudio();
        const box = document.getElementById("lsUnifiedStudioV2");
        if (box && typeof box.__lsRefreshSetup === "function") {
          box.__lsRefreshSetup(selectedUnitLabel + " ready \u2014 choose Voice & Mode, then tap Play or Deep-Dive.");
        }
      }, 280);
    }
  }, true);

  function bindMiniBarOnce() {
    const playBtn = document.getElementById("audioPlayPauseBtn");
    if (playBtn && !playBtn.__lsUnifiedBound) {
      playBtn.__lsUnifiedBound = true;
      playBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (window.IndicLecturePlayer) window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
      }, true);
    }
    if (typeof window.togglePlayPause === "function" && !window.__lsUnifiedGlobalToggle) {
      window.__lsUnifiedGlobalToggle = true;
      window.togglePlayPause = () => window.IndicLecturePlayer && window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
    }
    if (typeof window.stopAudio === "function" && !window.__lsUnifiedGlobalStop) {
      window.__lsUnifiedGlobalStop = true;
      window.stopAudio = () => window.IndicLecturePlayer && window.IndicLecturePlayer.stop();
    }
  }

  async function stitchNeuralPodcastMp3(script, lang, onProgress) {
    const rawLines = String(script || "").split(/\n+/).map(l => l.trim()).filter(Boolean);
    const jobs = [];
    rawLines.forEach((line) => {
      const isHostA = /^(HostA|Student|Host\s*A)\s*:/i.test(line);
      const clean = line.replace(/^(HostA|HostB|Professor|Student|Host\s*[AB12])\s*:\s*/i, "").trim().slice(0, 420);
      if (clean) jobs.push({ voice: isHostA ? "prof_female" : "prof_male", text: clean });
    });
    if (!jobs.length) throw new Error("Empty dialogue");
    const results = new Array(jobs.length);
    let nextIdx = 0, done = 0;
    async function worker() {
      while (nextIdx < jobs.length) {
        const idx = nextIdx++;
        const job = jobs[idx];
        try {
          const r = await fetch("https://law-studyes.vercel.app/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lang, voice: job.voice, text: job.text })
          });
          if (r.ok) {
            const ab = await r.arrayBuffer();
            if (ab.byteLength > 400) results[idx] = ab;
          }
        } catch {}
        done++;
        if (onProgress) onProgress(done, jobs.length);
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    const parts = results.filter(Boolean);
    if (!parts.length) throw new Error("No audio chunks generated");
    return new Blob(parts, { type: "audio/mpeg" });
  }

  function showBgProgress(msg) {
    let el = document.getElementById("lsBgJobPill");
    if (!el) {
      el = document.createElement("div");
      el.id = "lsBgJobPill";
      el.style.cssText = "position:fixed;top:14px;right:14px;z-index:99998;max-width:340px;padding:10px 14px;border-radius:12px;background:#1E1B4B;color:#fff;font-family:system-ui,sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.28);border:1px solid rgba(165,180,252,0.35);";
      document.body.appendChild(el);
    }
    el.innerHTML = '<div style="font-weight:700;color:#C7D2FE;margin-bottom:2px;">\u26A1 Preparing Audio Class in Background</div><div id="lsBgJobMsg"></div><div style="font-size:10.5px;color:#A5B4FC;margin-top:3px;">You can keep reading \u2014 we will notify you when ready.</div>';
    el.querySelector("#lsBgJobMsg").textContent = msg;
  }

  function hideBgProgress() {
    const el = document.getElementById("lsBgJobPill");
    if (el) el.remove();
  }

  function showReadyNotification(rec, onRefresh) {
    hideBgProgress();
    if (navigator.vibrate) { try { navigator.vibrate([90, 50, 90]); } catch {} }
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification("Audio Class Ready \u2728", { body: rec.subject + " \u00B7 " + rec.title });
        n.onclick = () => { window.focus(); window.LawStudyesOfflineVault.openAuroraPlayer(rec, onRefresh); };
      } catch {}
    }
    const old = document.getElementById("lsReadyNotif");
    if (old) old.remove();
    const nEl = document.createElement("div");
    nEl.id = "lsReadyNotif";
    nEl.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;width:min(94vw,420px);padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#064E3B 0%,#065F46 100%);color:#fff;font-family:system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.35);border:1px solid rgba(110,231,183,0.4);display:flex;align-items:center;gap:10px;";
    const txt = document.createElement("div");
    txt.style.cssText = "flex:1;min-width:0;";
    txt.innerHTML = '<div style="font-size:11px;font-weight:700;color:#A7F3D0;text-transform:uppercase;letter-spacing:0.05em;">\u2728 Audio Class Ready</div><div id="lsNotifTitle" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div><div id="lsNotifSub" style="font-size:11px;color:#D1FAE5;"></div>';
    txt.querySelector("#lsNotifTitle").textContent = rec.title;
    txt.querySelector("#lsNotifSub").textContent = rec.subject + " \u00B7 " + rec.unit + " \u00B7 " + (rec.lang || "EN").toUpperCase();
    const playBtn = document.createElement("button");
    playBtn.textContent = "\u25B6 Play";
    playBtn.style.cssText = "padding:7px 12px;border-radius:9px;border:none;background:#fff;color:#065F46;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;";
    playBtn.onclick = () => { nEl.remove(); window.LawStudyesOfflineVault.openAuroraPlayer(rec, onRefresh); };
    const closeBtn = document.createElement("button");
    closeBtn.textContent = "\u00D7";
    closeBtn.style.cssText = "background:none;border:none;color:#A7F3D0;font-size:18px;cursor:pointer;padding:0 4px;";
    closeBtn.onclick = () => nEl.remove();
    nEl.appendChild(txt); nEl.appendChild(playBtn); nEl.appendChild(closeBtn);
    document.body.appendChild(nEl);
  }

  function startFullUnitDirect() {
    const list = findTopicButtons();
    const startIdx = getCurrentTopicIdx(list);
    if (!list.length) {
      window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "unit" });
      return;
    }
    const items = [];
    for (let i = 0; i < list.length; i++) {
      const btn = list[i];
      const title = (btn.textContent || "").trim();
      items.push({
        title,
        text: i === 0 && startIdx === 0 ? getTopicExcerpt() : title,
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

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          let iw = img.width, ih = img.height;
          if (iw > maxDim || ih > maxDim) {
            const r = Math.min(maxDim / iw, maxDim / ih);
            iw = Math.round(iw * r); ih = Math.round(ih * r);
          }
          const c = document.createElement("canvas");
          c.width = iw; c.height = ih;
          c.getContext("2d").drawImage(img, 0, 0, iw, ih);
          resolve(c.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function mountUnifiedStudio() {
    bindMiniBarOnce();
    if (!window.IndicLecturePlayer) return false;

    const existing = document.getElementById("lsUnifiedStudioV2");
    if (existing) {
      const tEl = existing.querySelector("#lsV2Topic");
      const cur = getTopicTitle();
      if (tEl && tEl.textContent !== cur) {
        tEl.textContent = cur;
        if (typeof existing.__lsSyncDeepDiveBtn === "function") existing.__lsSyncDeepDiveBtn();
      }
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
    box.style.cssText = "margin-top:8px;padding:15px;border-radius:16px;background:linear-gradient(180deg,#FDF9F4 0%,#F7EFE6 100%);border:1px solid #E2D1BE;color:#1F1B18;font-family:system-ui,-apple-system,sans-serif;max-height:78vh;overflow-y:auto;";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
        <div>
          <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#7B1E2B;text-transform:uppercase;margin-bottom:2px;">Notebook Audio Studio</div>
          <div id="lsV2Topic" style="font-size:14.5px;font-weight:700;color:#1F1B18;line-height:1.3;"></div>
        </div>
        <span style="font-size:10.5px;padding:4px 9px;border-radius:999px;background:#7B1E2B;color:#FDF9F4;font-weight:700;white-space:nowrap;">Studio v4</span>
      </div>

      <div id="lsV2Status" style="font-size:12px;padding:8px 11px;border-radius:10px;background:#fff;border:1px solid #E5D5C5;color:#5F554E;margin-bottom:12px;">Choose Scope, Voice Engine &amp; Mode below, then tap Start or Deep-Dive.</div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">1. WHAT TO PLAY</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:12px;">
        <button id="lsV2ScopeTopic" style="padding:9px 10px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;text-align:left;">Current Topic<div style="font-size:10.5px;font-weight:400;opacity:0.85;">Active lesson only</div></button>
        <button id="lsV2ScopeUnit" style="padding:9px 10px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;text-align:left;">Complete Unit<div id="lsV2UnitSub" style="font-size:10.5px;font-weight:400;opacity:0.85;">All sub-units in unit</div></button>
      </div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">2. VOICE ENGINE (SELECT BEFORE PLAY OR SWITCH LIVE)</div>
      <div id="lsV2Voices" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;"></div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:6px;">3. PROFESSOR &amp; STUDIO MODE</div>
      <div id="lsV2Modes" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;"></div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
        <button id="lsV2LenMed" style="padding:7px 8px;border-radius:9px;font-size:11.5px;font-weight:700;cursor:pointer;">Medium Notebook (3-4m)</button>
        <button id="lsV2LenLarge" style="padding:7px 8px;border-radius:9px;font-size:11.5px;font-weight:700;cursor:pointer;">Large Masterclass (7-9m)</button>
      </div>

      <button id="lsV2DeepDiveBtn" style="width:100%;padding:11px 14px;border-radius:12px;border:none;background:linear-gradient(135deg,#1E1B4B 0%,#4F46E5 55%,#7C3AED 100%);color:#fff;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(79,70,229,0.32);margin-bottom:8px;">\u2728 Generate Notebook Deep-Dive</button>

      <div id="lsV2VaultRow" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:#F3E8FF;border:1px solid #DDD6FE;font-size:11.5px;color:#4C1D95;margin-bottom:10px;">
        <span id="lsV2VaultInfo">Saved Library: checking...</span>
        <button id="lsV2OpenVaultBtn" style="padding:4px 9px;border-radius:7px;border:none;background:#4F46E5;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">My Saved Classes</button>
      </div>
      <div id="lsV2VaultList" style="display:none;margin-bottom:10px;max-height:190px;overflow-y:auto;background:#fff;border:1px solid #DDD6FE;border-radius:10px;padding:8px;"></div>

      <button id="lsV2StartBtn" style="width:100%;padding:12px 14px;border-radius:12px;border:none;background:linear-gradient(135deg,#7B1E2B 0%,#A12A3B 100%);color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;margin-bottom:10px;">\u25B6 Start Audio Session</button>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button id="lsV2Prev" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Prev</button>
        <button id="lsV2Pause" style="flex:1.4;padding:8px;border-radius:9px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:12px;font-weight:700;cursor:pointer;">Play</button>
        <button id="lsV2Stop" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Stop</button>
        <button id="lsV2Next" style="flex:1;padding:8px;border-radius:9px;border:1px solid #E5D5C5;background:#fff;font-size:12px;font-weight:600;cursor:pointer;">Next</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button id="lsV2Loop" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Loop: OFF</button>
        <button id="lsV2Speed" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Speed: 1.0x</button>
        <button id="lsV2Sleep" style="flex:1;padding:6px;border-radius:8px;border:1px solid #E5D5C5;background:#fff;font-size:11.5px;cursor:pointer;">Sleep: OFF</button>
      </div>

      <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;color:#7B1E2B;margin-bottom:5px;">4. ASK PROFESSOR (TYPE MULTIPLE QUESTIONS OR SCAN PHOTO / PAPER)</div>
      <textarea id="lsV2AskInput" rows="2" placeholder="Type 1 or multiple questions (or tap Scan Paper to upload a question paper photo)..." style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:9px;border:1px solid #E5D5C5;font-size:12px;background:#fff;resize:vertical;margin-bottom:6px;font-family:inherit;"></textarea>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
        <input id="lsV2ScanInput" type="file" accept="image/*" style="display:none;" />
        <button id="lsV2ScanBtn" style="flex:1;padding:8px 10px;border-radius:9px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:12px;font-weight:700;cursor:pointer;">&#128247; Scan Paper / Photo</button>
        <button id="lsV2AskBtn" style="flex:1.2;padding:8px 13px;border-radius:9px;border:none;background:#7B1E2B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Get Professor Answers</button>
      </div>
      <div id="lsV2ScanPreview" style="display:none;font-size:11.5px;padding:6px 9px;border-radius:8px;background:#FEF3C7;border:1px solid #FDE68A;color:#92400E;margin-bottom:8px;justify-content:space-between;align-items:center;">
        <span id="lsV2ScanName">Photo attached</span>
        <button id="lsV2ScanClear" style="border:none;background:none;color:#92400E;font-weight:700;cursor:pointer;">&times; Remove</button>
      </div>

      <div id="lsV2QaVaultRow" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:#FEF2F2;border:1px solid #FECACA;font-size:11.5px;color:#7B1E2B;margin-bottom:8px;">
        <span id="lsV2QaInfo">Saved Q&amp;A Sheets: 0</span>
        <button id="lsV2OpenQaBtn" style="padding:4px 9px;border-radius:7px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">My Saved Q&amp;A</button>
      </div>
      <div id="lsV2QaList" style="display:none;margin-bottom:8px;max-height:170px;overflow-y:auto;background:#fff;border:1px solid #FECACA;border-radius:10px;padding:8px;"></div>

      <div id="lsV2AiBox" style="display:none;padding:11px;border-radius:12px;background:#fff;border:1px solid #E5D5C5;font-size:12.5px;line-height:1.55;margin-top:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <strong id="lsV2AiTitle" style="color:#7B1E2B;">Professor Reply</strong>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button id="lsV2SaveQa" style="padding:4px 8px;border-radius:7px;border:1px solid #059669;background:#ECFDF5;color:#065F46;font-size:11px;font-weight:700;cursor:pointer;">Save Q&amp;A</button>
            <button id="lsV2DlQa" style="padding:4px 8px;border-radius:7px;border:1px solid #4F46E5;background:#EEF2FF;color:#3730A3;font-size:11px;font-weight:700;cursor:pointer;">Download A4</button>
            <button id="lsV2PrintQa" style="padding:4px 8px;border-radius:7px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:11px;font-weight:700;cursor:pointer;">Print A4</button>
            <button id="lsV2ReadAi" style="padding:4px 8px;border-radius:7px;border:none;background:#7B1E2B;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Listen</button>
          </div>
        </div>
        <div id="lsV2AiBody" style="white-space:pre-wrap;max-height:220px;overflow-y:auto;color:#2C2622;"></div>
      </div>
    `;
    card.appendChild(box);

    const statusEl = box.querySelector("#lsV2Status");
    const topicEl = box.querySelector("#lsV2Topic");
    const pauseBtn = box.querySelector("#lsV2Pause");
    const startBtn = box.querySelector("#lsV2StartBtn");
    const deepDiveBtn = box.querySelector("#lsV2DeepDiveBtn");
    const scopeTopicBtn = box.querySelector("#lsV2ScopeTopic");
    const scopeUnitBtn = box.querySelector("#lsV2ScopeUnit");
    const unitSubEl = box.querySelector("#lsV2UnitSub");
    const lenMedBtn = box.querySelector("#lsV2LenMed");
    const lenLargeBtn = box.querySelector("#lsV2LenLarge");
    const voicesWrap = box.querySelector("#lsV2Voices");
    const modesWrap = box.querySelector("#lsV2Modes");
    topicEl.textContent = getTopicTitle();

    function stylePill(el, active) {
      el.style.border = active ? "1.5px solid #7B1E2B" : "1px solid #E5D5C5";
      el.style.background = active ? "#7B1E2B" : "#fff";
      el.style.color = active ? "#fff" : "#1F1B18";
    }

    function getDeepDiveKeyAndTitle() {
      const snap = window.IndicLecturePlayer.getState();
      const lang = (snap.voice && snap.voice.lang) || "en";
      const { subject, unit } = getSubjectAndUnit();
      const topic = getTopicTitle();
      const subCount = findTopicButtons().length;
      const lenTag = selectedLength === "large" ? "Large" : "Medium";
      const baseTitle = selectedScope === "unit" ? (unit + " \u00B7 Complete Unit (" + (subCount || 1) + " Sub-Units)") : topic;
      const title = baseTitle + " (" + lenTag + ")";
      const cacheId = (subject + "::" + unit + "::" + title + "::" + lang + (lang === "en" ? "" : "::native")).toLowerCase().replace(/[^a-z0-9:]+/g, "-").slice(0, 120);
      return { cacheId, subject, unit, title, lang };
    }

    async function syncDeepDiveBtn() {
      if (!window.LawStudyesOfflineVault) return;
      const { cacheId, lang } = getDeepDiveKeyAndTitle();
      const lenTag = selectedLength === "large" ? "Large" : "Medium";
      const cached = await window.LawStudyesOfflineVault.getClass(cacheId);
      if (cached && cached.audioBlob) {
        deepDiveBtn.textContent = "\u25B6 Play Saved " + lenTag + " Class (" + lang.toUpperCase() + ")";
        deepDiveBtn.style.background = "linear-gradient(135deg,#065F46 0%,#059669 100%)";
      } else {
        deepDiveBtn.textContent = "\u2728 Generate " + lenTag + " Deep-Dive (" + lang.toUpperCase() + ")";
        deepDiveBtn.style.background = "linear-gradient(135deg,#1E1B4B 0%,#4F46E5 55%,#7C3AED 100%)";
      }
    }
    box.__lsSyncDeepDiveBtn = syncDeepDiveBtn;

    function styleLengthBtns() {
      stylePill(lenMedBtn, selectedLength === "medium");
      stylePill(lenLargeBtn, selectedLength === "large");
      syncDeepDiveBtn();
    }

    function updateStartLabel() {
      const snap = window.IndicLecturePlayer.getState();
      const vName = (snap.voice && snap.voice.label) ? snap.voice.label : "EN Female";
      const mName = (MODE_META[selectedMode] && MODE_META[selectedMode].name) ? MODE_META[selectedMode].name : "Prof. Lecture";
      const sName = selectedScope === "unit" ? (selectedUnitLabel || "Complete Unit") : "Current Topic";
      startBtn.textContent = "\u25B6 Start " + mName + " \u00B7 " + sName + " (" + vName.split(" ")[0] + ")";
      stylePill(scopeTopicBtn, selectedScope === "topic");
      stylePill(scopeUnitBtn, selectedScope === "unit");
      unitSubEl.textContent = selectedUnitLabel || "All sub-units in unit";
      styleLengthBtns();
    }

    function renderVoices(activeIdx) {
      voicesWrap.innerHTML = "";
      voices.forEach((v, i) => {
        const btn = document.createElement("button");
        btn.textContent = v.label;
        const active = i === activeIdx;
        btn.style.cssText = "padding:7px 9px;border-radius:9px;font-size:12px;font-weight:" + (active ? "700" : "500") + ";cursor:pointer;border:" + (active ? "1.5px solid #7B1E2B" : "1px solid #E5D5C5") + ";background:" + (active ? "#7B1E2B" : "#fff") + ";color:" + (active ? "#fff" : "#1F1B18") + ";";
        btn.onclick = () => { window.IndicLecturePlayer.switchVoice(i); updateStartLabel(); };
        voicesWrap.appendChild(btn);
      });
    }

    function renderModes() {
      modesWrap.innerHTML = "";
      Object.keys(MODE_META).forEach((key) => {
        const info = MODE_META[key];
        const btn = document.createElement("button");
        btn.setAttribute("data-mode", key);
        const active = key === selectedMode;
        btn.style.cssText = "padding:8px 9px;border-radius:10px;text-align:left;cursor:pointer;border:" + (active ? "1.5px solid #7B1E2B" : "1px solid #E5D5C5") + ";background:" + (active ? "#7B1E2B" : "#fff") + ";color:" + (active ? "#fff" : "#1F1B18") + ";";
        btn.innerHTML = '<div style="font-size:12px;font-weight:700;">' + info.name + '</div><div style="font-size:10px;opacity:0.85;margin-top:1px;">' + info.desc + '</div>';
        btn.onclick = () => {
          selectedMode = key;
          renderModes();
          updateStartLabel();
          statusEl.textContent = "Selected " + info.name + " \u2014 tap Start Audio Session to begin.";
        };
        modesWrap.appendChild(btn);
      });
    }

    async function refreshVaultInfo() {
      const infoEl = box.querySelector("#lsV2VaultInfo");
      const listEl = box.querySelector("#lsV2VaultList");
      if (!window.LawStudyesOfflineVault || !infoEl) return;
      const items = await window.LawStudyesOfflineVault.listClasses();
      const totalMb = items.reduce((a, x) => a + (x.sizeBytes || 0), 0) / 1048576;
      infoEl.textContent = items.length ? ("Saved Library: " + items.length + " class" + (items.length > 1 ? "es" : "") + " (" + totalMb.toFixed(1) + " MB)") : "Saved Library: 0 classes yet";
      if (listEl) {
        listEl.innerHTML = items.length ? "" : '<div style="font-size:11.5px;color:#6B7280;">Generate any Deep-Dive Class to save it unit-wise under each subject.</div>';
        const grouped = {};
        items.forEach(it => {
          const s = it.subject || "Law Studyes";
          const u = it.unit || "Unit 1";
          if (!grouped[s]) grouped[s] = {};
          if (!grouped[s][u]) grouped[s][u] = [];
          grouped[s][u].push(it);
        });
        Object.keys(grouped).forEach(subj => {
          const sHead = document.createElement("div");
          sHead.style.cssText = "font-size:11px;font-weight:800;color:#7B1E2B;padding:5px 2px 2px;border-bottom:1px solid #F3E8FF;";
          sHead.textContent = subj;
          listEl.appendChild(sHead);
          Object.keys(grouped[subj]).forEach(unitName => {
            const uHead = document.createElement("div");
            uHead.style.cssText = "font-size:10.5px;font-weight:700;color:#4F46E5;padding:4px 4px 2px;";
            uHead.textContent = unitName;
            listEl.appendChild(uHead);
            grouped[subj][unitName].forEach(item => {
              const row = document.createElement("div");
              row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 4px;border-bottom:1px solid #F3F4F6;font-size:12px;";
              const left = document.createElement("div");
              left.style.cssText = "flex:1;min-width:0;";
              const tDiv = document.createElement("div");
              tDiv.style.cssText = "font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
              tDiv.textContent = item.title;
              const mDiv = document.createElement("div");
              mDiv.style.cssText = "font-size:10px;color:#6B7280;";
              mDiv.textContent = (item.lang || "EN").toUpperCase() + " \u00B7 " + (item.sizeBytes / 1048576).toFixed(2) + " MB" + (item.completed ? " \u00B7 Completed \u2713" : "");
              left.appendChild(tDiv); left.appendChild(mDiv);
              const pBtn = document.createElement("button");
              pBtn.textContent = "\u25B6 Play";
              pBtn.style.cssText = "padding:4px 9px;border-radius:7px;border:none;background:#4F46E5;color:#fff;font-size:11px;font-weight:700;cursor:pointer;";
              pBtn.onclick = () => window.LawStudyesOfflineVault.openAuroraPlayer(item, refreshVaultInfo);
              const dBtn = document.createElement("button");
              dBtn.textContent = "\u00D7";
              dBtn.style.cssText = "padding:4px 7px;border-radius:7px;border:1px solid #E5E7EB;background:#fff;color:#6B7280;font-size:11px;cursor:pointer;";
              dBtn.onclick = async () => { await window.LawStudyesOfflineVault.deleteClass(item.id); refreshVaultInfo(); syncDeepDiveBtn(); };
              row.appendChild(left); row.appendChild(pBtn); row.appendChild(dBtn);
              listEl.appendChild(row);
            });
          });
        });
      }
    }

    async function refreshQaList() {
      const infoEl = box.querySelector("#lsV2QaInfo");
      const listEl = box.querySelector("#lsV2QaList");
      if (!window.LawStudyesOfflineVault || !window.LawStudyesOfflineVault.listQA) return;
      const items = await window.LawStudyesOfflineVault.listQA();
      infoEl.textContent = "Saved Q&A Sheets: " + items.length;
      listEl.innerHTML = items.length ? "" : '<div style="font-size:11.5px;color:#6B7280;">Save any Professor Q&amp;A reply to review, download, or print later.</div>';
      items.forEach(item => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 4px;border-bottom:1px solid #F3F4F6;font-size:12px;";
        const left = document.createElement("div");
        left.style.cssText = "flex:1;min-width:0;cursor:pointer;";
        left.innerHTML = '<div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div><div style="font-size:10px;color:#6B7280;"></div>';
        left.children[0].textContent = item.title;
        left.children[1].textContent = (item.subject || "Law Studyes") + " \u00B7 " + (item.unit || "Unit 1") + " \u00B7 " + (item.lang || "EN").toUpperCase();
        left.onclick = () => {
          lastAiText = item.answer; lastQuestionText = item.question || "";
          box.querySelector("#lsV2AiBox").style.display = "block";
          box.querySelector("#lsV2AiTitle").textContent = item.title;
          box.querySelector("#lsV2AiBody").textContent = item.answer;
        };
        const pBtn = document.createElement("button");
        pBtn.textContent = "Print";
        pBtn.style.cssText = "padding:3px 7px;border-radius:6px;border:1px solid #7B1E2B;background:#fff;color:#7B1E2B;font-size:10.5px;font-weight:700;cursor:pointer;";
        pBtn.onclick = () => window.LawStudyesOfflineVault.exportQASheet(item, "print");
        const dBtn = document.createElement("button");
        dBtn.textContent = "\u00D7";
        dBtn.style.cssText = "padding:3px 6px;border-radius:6px;border:1px solid #E5E7EB;background:#fff;color:#6B7280;font-size:11px;cursor:pointer;";
        dBtn.onclick = async () => { await window.LawStudyesOfflineVault.deleteQA(item.id); refreshQaList(); };
        row.appendChild(left); row.appendChild(pBtn); row.appendChild(dBtn);
        listEl.appendChild(row);
      });
    }

    async function launchAiSession(mode, question = "") {
      const snap = window.IndicLecturePlayer.getState();
      const v = snap.voice;
      let excerpt = getTopicExcerpt().slice(0, 3500);
      let scopeTitle = getTopicTitle();
      if (selectedScope === "unit" && mode !== "custom") {
        statusEl.textContent = "Collecting all sub-units in " + (selectedUnitLabel || "Unit") + "...";
        const allSub = await collectAllUnitSubUnits();
        scopeTitle = (selectedUnitLabel || "Unit 1") + " \u00B7 Complete Unit (" + allSub.count + " Sub-Units)";
        excerpt = allSub.digest;
      }
      const aiBox = box.querySelector("#lsV2AiBox");
      const aiTitle = box.querySelector("#lsV2AiTitle");
      const aiBody = box.querySelector("#lsV2AiBody");
      const mName = mode === "custom" ? "Professor Q&A" : ((MODE_META[mode] && MODE_META[mode].name) || "AI Professor");
      lastAiMode = mode;
      aiBox.style.display = "block";
      aiTitle.textContent = mName + " (" + v.lang.toUpperCase() + ")";
      aiBody.textContent = "Preparing Professor response...";
      statusEl.textContent = "Generating " + mName + " in " + v.label + "...";
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, lang: v.lang, topic: scopeTitle, excerpt, question })
        });
        const d = await r.json();
        lastAiText = d.answer || d.error || "No response.";
        aiBody.textContent = lastAiText;
        if (d.answer && mode !== "custom") {
          window.IndicLecturePlayer.play({
            text: lastAiText,
            title: mName + ": " + getTopicTitle(),
            playMode: mode === "podcast" ? "podcast" : "ai",
            isPodcast: mode === "podcast"
          });
        } else {
          statusEl.textContent = "Answers ready \u2014 tap Save Q&A, Download A4, Print A4, or Listen.";
        }
      } catch {
        aiBody.textContent = "Network error contacting AI Professor.";
        statusEl.textContent = "Network error contacting AI Professor.";
      }
    }

    function buildCurrentQaRecord() {
      const snap = window.IndicLecturePlayer.getState();
      const { subject, unit } = getSubjectAndUnit();
      const lang = (snap.voice && snap.voice.lang) || "en";
      const title = (lastQuestionText ? lastQuestionText.slice(0, 60) : getTopicTitle());
      return {
        id: "qa::" + Date.now(),
        subject, unit, lang, title,
        question: lastQuestionText || (scannedImageName ? ("Scanned Photo: " + scannedImageName) : getTopicTitle()),
        answer: lastAiText
      };
    }

    box.querySelector("#lsV2OpenVaultBtn").onclick = () => {
      const l = box.querySelector("#lsV2VaultList");
      l.style.display = l.style.display === "none" ? "block" : "none";
      refreshVaultInfo();
    };
    box.querySelector("#lsV2OpenQaBtn").onclick = () => {
      const l = box.querySelector("#lsV2QaList");
      l.style.display = l.style.display === "none" ? "block" : "none";
      refreshQaList();
    };

    lenMedBtn.onclick = () => { selectedLength = "medium"; styleLengthBtns(); };
    lenLargeBtn.onclick = () => { selectedLength = "large"; styleLengthBtns(); };

    const scanInput = box.querySelector("#lsV2ScanInput");
    const scanPrev = box.querySelector("#lsV2ScanPreview");
    const scanNameEl = box.querySelector("#lsV2ScanName");
    box.querySelector("#lsV2ScanBtn").onclick = () => scanInput.click();
    box.querySelector("#lsV2ScanClear").onclick = () => {
      scannedImageB64 = ""; scannedImageName = ""; scanInput.value = "";
      scanPrev.style.display = "none";
    };
    scanInput.onchange = async () => {
      const f = scanInput.files && scanInput.files[0];
      if (!f) return;
      try {
        statusEl.textContent = "Preparing scanned question paper photo...";
        scannedImageB64 = await compressImageFile(f);
        scannedImageMime = "image/jpeg";
        scannedImageName = f.name || "Question Paper Photo";
        scanNameEl.textContent = "Attached: " + scannedImageName;
        scanPrev.style.display = "flex";
        statusEl.textContent = "Photo ready \u2014 tap Get Professor Answers.";
      } catch {
        statusEl.textContent = "Could not read selected image.";
      }
    };

    box.querySelector("#lsV2SaveQa").onclick = async () => {
      if (!lastAiText || !window.LawStudyesOfflineVault) return;
      await window.LawStudyesOfflineVault.saveQA(buildCurrentQaRecord());
      refreshQaList();
      statusEl.textContent = "Q&A Sheet saved to your device library!";
    };
    box.querySelector("#lsV2DlQa").onclick = () => {
      if (lastAiText && window.LawStudyesOfflineVault) window.LawStudyesOfflineVault.exportQASheet(buildCurrentQaRecord(), "download");
    };
    box.querySelector("#lsV2PrintQa").onclick = () => {
      if (lastAiText && window.LawStudyesOfflineVault) window.LawStudyesOfflineVault.exportQASheet(buildCurrentQaRecord(), "print");
    };

    box.querySelector("#lsV2AskBtn").onclick = async () => {
      const q = box.querySelector("#lsV2AskInput").value.trim();
      if (!q && !scannedImageB64) { statusEl.textContent = "Type question(s) or attach a question paper photo first."; return; }
      lastQuestionText = q || ("Scanned Paper: " + scannedImageName);
      if (scannedImageB64) {
        const snap = window.IndicLecturePlayer.getState();
        const v = snap.voice;
        const aiBox = box.querySelector("#lsV2AiBox");
        const aiTitle = box.querySelector("#lsV2AiTitle");
        const aiBody = box.querySelector("#lsV2AiBody");
        aiBox.style.display = "block";
        aiTitle.textContent = "Scanned Q&A Answers (" + v.lang.toUpperCase() + ")";
        aiBody.textContent = "Reading question paper photo & writing Professor answers...";
        statusEl.textContent = "Scanning photo & preparing Professor answers...";
        try {
          const r = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "scan_qa", lang: v.lang, topic: getTopicTitle(),
              excerpt: getTopicExcerpt().slice(0, 2500), question: q,
              imageBase64: scannedImageB64, imageMime: scannedImageMime
            })
          });
          const d = await r.json();
          lastAiText = d.answer || d.error || "No response.";
          aiBody.textContent = lastAiText;
          statusEl.textContent = "Answers ready \u2014 tap Save Q&A, Download A4, or Print A4.";
        } catch {
          aiBody.textContent = "Network error scanning question paper.";
          statusEl.textContent = "Network error scanning question paper.";
        }
      } else {
        launchAiSession("custom", q);
      }
    };

    deepDiveBtn.onclick = async () => {
      const { cacheId, subject, unit, title, lang } = getDeepDiveKeyAndTitle();
      if (window.LawStudyesOfflineVault) {
        const cached = await window.LawStudyesOfflineVault.getClass(cacheId);
        if (cached && cached.audioBlob) {
          statusEl.textContent = "Opening saved Deep-Dive Class...";
          window.LawStudyesOfflineVault.openAuroraPlayer(cached, refreshVaultInfo);
          return;
        }
      }
      if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
      const updateMsg = (m) => { statusEl.textContent = m; showBgProgress(m); };
      let excerpt = getTopicExcerpt().slice(0, 3500);
      if (selectedScope === "unit") {
        updateMsg("Step 1/2: Collecting all sub-units in " + unit + "...");
        const allSub = await collectAllUnitSubUnits();
        excerpt = allSub.digest;
      }
      updateMsg("Step 1/2: Writing " + selectedLength + " Deep-Dive script (" + lang.toUpperCase() + ")...");
      try {
        const sr = await fetch("https://law-studyes.vercel.app/api/ask-professor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "deepdive", lang, length: selectedLength, topic: title, excerpt })
        });
        const sd = await sr.json();
        if (!sd.answer) throw new Error(sd.error || "Script generation failed");

        let blob = null, engineName = "Gemini Multi-Speaker";
        if (lang === "en" && selectedLength === "medium") {
          updateMsg("Step 2/2: Synthesizing Gemini Multi-Speaker Audio...");
          const ar = await fetch("https://law-studyes.vercel.app/api/podcast-audio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ script: sd.answer, lang, style: "podcast" })
          });
          if (ar.ok && (ar.headers.get("content-type") || "").includes("audio")) {
            blob = await ar.blob();
            engineName = ar.headers.get("x-audio-engine") || "Gemini Multi-Speaker";
          }
        }
        if (!blob) {
          updateMsg("Step 2/2: Fast parallel 2-Host Audio (" + lang.toUpperCase() + ")...");
          blob = await stitchNeuralPodcastMp3(sd.answer, lang, (cur, tot) => {
            updateMsg("Step 2/2: Building Audio (" + cur + "/" + tot + ")...");
          });
          engineName = "Neural 2-Host (" + lang.toUpperCase() + ")";
        }

        const rec = { id: cacheId, subject, unit, title, lang, script: sd.answer, audioBlob: blob, sizeBytes: blob.size, engine: engineName };
        if (window.LawStudyesOfflineVault) await window.LawStudyesOfflineVault.saveClass(rec);
        refreshVaultInfo();
        syncDeepDiveBtn();
        statusEl.textContent = "Ready under " + subject + " \u00B7 " + unit + " (" + (blob.size / 1048576).toFixed(2) + " MB).";
        showReadyNotification(rec, refreshVaultInfo);
      } catch (err) {
        hideBgProgress();
        statusEl.textContent = "Could not generate Deep-Dive: " + (err && err.message ? err.message : err);
      }
    };

    function syncFromEngine(snap) {
      statusEl.textContent = snap.statusText || "Ready.";
      if (snap.title && topicEl.textContent !== snap.title) topicEl.textContent = snap.title;
      pauseBtn.textContent = (snap.playing && !snap.paused) ? "Pause" : (snap.paused ? "Resume" : "Play");
      renderVoices(snap.voiceIdx);
      updateStartLabel();
    }

    box.__lsRefreshSetup = (msg) => {
      renderModes();
      renderVoices(window.IndicLecturePlayer.getState().voiceIdx);
      updateStartLabel();
      if (msg) statusEl.textContent = msg;
    };

    scopeTopicBtn.onclick = () => { selectedScope = "topic"; updateStartLabel(); statusEl.textContent = "Selected Current Topic \u2014 tap Start or Deep-Dive."; };
    scopeUnitBtn.onclick = () => { selectedScope = "unit"; updateStartLabel(); statusEl.textContent = "Selected Complete Unit \u2014 tap Start or Deep-Dive."; };
    startBtn.onclick = () => {
      if (selectedMode === "direct") {
        if (selectedScope === "unit") startFullUnitDirect();
        else window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: getTopicTitle(), playMode: "topic" });
      } else {
        launchAiSession(selectedMode);
      }
    };

    pauseBtn.onclick = () => window.IndicLecturePlayer.togglePlayPause(getTopicExcerpt(), getTopicTitle());
    box.querySelector("#lsV2Stop").onclick = () => window.IndicLecturePlayer.stop();
    box.querySelector("#lsV2Prev").onclick = () => {
      const wasPlaying = window.IndicLecturePlayer.getState().playing;
      if (!stepTopic(-1)) { statusEl.textContent = "No previous topic found."; return; }
      setTimeout(() => {
        const t = getTopicTitle();
        topicEl.textContent = t;
        syncDeepDiveBtn();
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
        syncDeepDiveBtn();
        if (wasPlaying) window.IndicLecturePlayer.play({ text: getTopicExcerpt(), title: t, playMode: "topic" });
        else statusEl.textContent = "Topic: " + t;
      }, 280);
    };

    const speeds = [0.75, 1.0, 1.25, 1.5, 2.0];
    box.querySelector("#lsV2Loop").onclick = (e) => {
      loopOn = !loopOn;
      window.IndicLecturePlayer.setLoop(loopOn);
      e.target.textContent = "Loop: " + (loopOn ? "ON" : "OFF");
    };
    box.querySelector("#lsV2Speed").onclick = (e) => {
      rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
      window.IndicLecturePlayer.setRate(rate);
      e.target.textContent = "Speed: " + rate.toFixed(rate % 1 ? 2 : 1) + "x";
    };
    const sleeps = [0, 15, 30, 45, 60];
    box.querySelector("#lsV2Sleep").onclick = (e) => {
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; }
      sleepMins = sleeps[(sleeps.indexOf(sleepMins) + 1) % sleeps.length];
      e.target.textContent = "Sleep: " + (sleepMins ? sleepMins + "m" : "OFF");
      if (sleepMins) sleepTimer = setTimeout(() => window.IndicLecturePlayer.stop(), sleepMins * 60000);
    };

    box.querySelector("#lsV2ReadAi").onclick = () => {
      if (lastAiText) {
        window.IndicLecturePlayer.play({
          text: lastAiText,
          title: "Professor Reply: " + getTopicTitle(),
          playMode: lastAiMode === "podcast" ? "podcast" : "ai",
          isPodcast: lastAiMode === "podcast"
        });
      }
    };

    refreshVaultInfo();
    refreshQaList();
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
