(function () {
  "use strict";
  if (window.__lsVoicePlayerEnhanceV328) return;
  window.__lsVoicePlayerEnhanceV328 = true;

  const PREF_KEY = "ls_pw_voice_enhance_v1";
  let voices = [];
  let stopFlag = false;
  let activeAudio = null;

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch (_) { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (_) {}
  }
  function capTts() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;
  }

  function setCaption(msg) {
    const cap = document.getElementById("lsPwCaptionHost");
    if (cap) cap.textContent = msg;
    const st = document.getElementById("lsPwVoiceStatus");
    if (st) st.textContent = msg;
  }

  async function loadDeviceVoices() {
    const list = [];
    const tts = capTts();
    if (tts && typeof tts.getSupportedVoices === "function") {
      try {
        const res = await tts.getSupportedVoices();
        const raw = (res && (res.voices || res)) || [];
        raw.forEach((v, i) => {
          list.push({
            id: "cap:" + i,
            idx: i,
            name: v.name || v.voiceURI || ("Device Voice " + (i + 1)),
            lang: v.lang || v.language || "en-IN",
            native: true
          });
        });
      } catch (_) {}
    }
    if (!list.length && window.speechSynthesis) {
      const raw = window.speechSynthesis.getVoices() || [];
      raw.forEach((v, i) => {
        list.push({
          id: "web:" + i,
          idx: i,
          name: v.name || ("Voice " + (i + 1)),
          lang: v.lang || "en-IN",
          native: false,
          ref: v
        });
      });
    }
    voices = list;
    renderVoiceSelectors();
    return voices;
  }

  function renderVoiceSelectors() {
    const langSel = document.getElementById("lsPwDevLang");
    const voiceSel = document.getElementById("lsPwDevVoice");
    if (!langSel || !voiceSel) return;
    const prefs = loadPrefs();
    const langs = Array.from(new Set(["en-IN", "te-IN", "hi-IN", ...voices.map(v => v.lang).filter(Boolean)])).sort();
    const curLang = langSel.value || prefs.lang || "en-IN";
    langSel.innerHTML = langs.map(l => `<option value="${l}"${l === curLang ? " selected" : ""}>${l}</option>`).join("");
    const prefix = (langSel.value || "en-IN").split("-")[0].toLowerCase();
    const filtered = voices.filter(v => v.lang.toLowerCase().startsWith(prefix));
    const shown = filtered.length ? filtered : voices;
    voiceSel.innerHTML = shown.length
      ? shown.map(v => `<option value="${v.id}"${v.id === prefs.voiceId ? " selected" : ""}>${v.name} (${v.lang})</option>`).join("")
      : `<option value="">Device Default (${langSel.value})</option>`;
  }

  function getActiveNoteData() {
    const selectors = ["#readingPane", "#noteContent", "#topicContent", ".note-content", ".topic-body", "article", "main"];
    let el = null;
    for (const s of selectors) {
      const cand = document.querySelector(s);
      if (cand && cand.innerText && cand.innerText.trim().length > 80) { el = cand; break; }
    }
    if (!el) el = document.body;
    const clone = el.cloneNode(true);
    clone.querySelectorAll("script,style,button,nav,#lsPlayerWindowCard,#audioPlayerBar").forEach(n => n.remove());
    const titleEl = clone.querySelector("h1,h2,h3") || document.querySelector("h1,h2");
    const title = (titleEl ? titleEl.innerText : document.title || "Law Studyes Note").trim();
    const blocks = [];
    clone.querySelectorAll("h1,h2,h3,h4,p,li").forEach(n => {
      const t = (n.innerText || "").replace(/\s+/g, " ").trim();
      if (t.length > 15) blocks.push({ tag: n.tagName.toLowerCase(), text: t });
    });
    const fullText = blocks.length ? blocks.map(b => b.text).join(". ") : (clone.innerText || "").replace(/\s+/g, " ").trim();
    return { title, blocks, fullText, html: clone.innerHTML };
  }

  function buildOverviewTurns(note) {
    const turns = [
      { host: 0, text: "Welcome to Law Studyes Audio Overview. Today we are covering " + note.title + "." },
      { host: 1, text: "Let us break down the key legal principles, sections, and exam takeaways." }
    ];
    note.blocks.slice(0, 14).forEach((b, i) => {
      const host = i % 2;
      const prefix = b.tag.startsWith("h")
        ? (host === 0 ? "Next key heading: " : "Let us examine ")
        : (host === 0 ? "" : "In simple terms, ");
      turns.push({ host, text: (prefix + b.text).slice(0, 420) });
    });
    turns.push({ host: 0, text: "That completes the Audio Overview for " + note.title + "." });
    return turns;
  }

  async function speakChunk(text, voiceObj, lang, rate, pitch) {
    if (stopFlag) return;
    const tts = capTts();
    if (tts && typeof tts.speak === "function") {
      const opts = { text, lang: lang || "en-IN", rate: rate || 1.15, pitch: pitch || 1.0, volume: 1.0, category: "playback" };
      if (voiceObj && voiceObj.native && typeof voiceObj.idx === "number") opts.voice = voiceObj.idx;
      await tts.speak(opts);
      return;
    }
    if (window.speechSynthesis) {
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang || "en-IN";
        u.rate = rate || 1.15;
        u.pitch = pitch || 1.0;
        if (voiceObj && voiceObj.ref) u.voice = voiceObj.ref;
        u.onend = resolve;
        u.onerror = resolve;
        window.speechSynthesis.speak(u);
      });
    }
  }

  async function stopOverview() {
    stopFlag = true;
    if (activeAudio) { try { activeAudio.pause(); activeAudio = null; } catch (_) {} }
    const tts = capTts();
    if (tts && typeof tts.stop === "function") { try { await tts.stop(); } catch (_) {} }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (_) {} }
  }

  async function tryNotebookMp3(langCode) {
    const hash = (location.hash || "").replace(/^#\/?/, "").replace(/[^a-z0-9_-]/gi, "");
    if (!hash) return false;
    const shortLang = (langCode || "en").split("-")[0].toLowerCase();
    const url = "./audio/" + shortLang + "/" + hash + ".mp3";
    try {
      const r = await fetch(url, { method: "HEAD" });
      if (!r.ok) return false;
      activeAudio = new Audio(url);
      setCaption("Playing NotebookLM Audio Overview MP3 (" + shortLang.toUpperCase() + ")");
      await activeAudio.play();
      return true;
    } catch (_) { return false; }
  }

  async function playOverview() {
    if (window.LSAudioEngine && typeof window.LSAudioEngine.stop === "function") {
      try { window.LSAudioEngine.stop(); } catch (_) {}
    }
    await stopOverview();
    stopFlag = false;
    if (!voices.length) await loadDeviceVoices();

    const langSel = document.getElementById("lsPwDevLang");
    const voiceSel = document.getElementById("lsPwDevVoice");
    const speedSel = document.getElementById("audioSpeedSelect");
    const lang = (langSel && langSel.value) || "en-IN";
    const rate = parseFloat((speedSel && speedSel.value) || "1.15") || 1.15;
    savePrefs({ lang, voiceId: voiceSel ? voiceSel.value : "" });

    if (await tryNotebookMp3(lang)) return;

    const langVoices = voices.filter(v => v.lang.toLowerCase().startsWith(lang.split("-")[0].toLowerCase()));
    const primary = voices.find(v => v.id === (voiceSel && voiceSel.value)) || langVoices[0] || voices[0] || null;
    const secondary = langVoices.find(v => primary && v.id !== primary.id) || primary;
    const note = getActiveNoteData();
    const turns = buildOverviewTurns(note);

    for (let i = 0; i < turns.length; i++) {
      if (stopFlag) break;
      const t = turns[i];
      const vObj = t.host === 0 ? primary : secondary;
      const pitch = t.host === 0 ? 1.04 : (secondary === primary ? 0.90 : 0.98);
      setCaption((t.host === 0 ? "Host A" : "Host B") + " (" + (i + 1) + "/" + turns.length + "): " + t.text.slice(0, 75));
      await speakChunk(t.text, vObj, (vObj && vObj.lang) || lang, rate, pitch);
    }
    if (!stopFlag) setCaption("Audio Overview finished.");
  }

  async function downloadDeviceVoices() {
    const tts = capTts();
    if (tts && typeof tts.openInstall === "function") {
      try {
        setCaption("Opening device TTS voice pack downloader...");
        await tts.openInstall();
        setCaption("Install your language voice pack, then tap Refresh Voices.");
        return;
      } catch (_) {}
    }
    setCaption("Open device Settings > Accessibility > Text-to-Speech to download voices, then tap Refresh.");
  }

  function buildA4Document(note) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>${note.title}</title>
<style>
@page { size: A4 portrait; margin: 14mm; }
body { font-family: Georgia, "Times New Roman", serif; color: #111; line-height: 1.55; max-width: 190mm; margin: 0 auto; font-size: 11pt; }
h1 { font-size: 16pt; border-bottom: 1.5px solid #222; padding-bottom: 6px; margin-bottom: 12px; }
h2, h3 { page-break-after: avoid; color: #1a237e; }
table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10pt; }
th, td { border: 1px solid #999; padding: 6px; text-align: left; }
</style></head><body><h1>${note.title}</h1>${note.html}</body></html>`;
  }

  function printA4() {
    if (window.LSPdfExport && typeof window.LSPdfExport.printPdf === "function") {
      try { window.LSPdfExport.printPdf(); return; } catch (_) {}
    }
    const note = getActiveNoteData();
    const w = window.open("", "_blank");
    if (w) {
      w.document.open(); w.document.write(buildA4Document(note)); w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 350);
    } else { window.print(); }
  }

  function downloadA4() {
    if (window.LSPdfExport && typeof window.LSPdfExport.exportPdf === "function") {
      try { window.LSPdfExport.exportPdf(); return; } catch (_) {}
    }
    const note = getActiveNoteData();
    const blob = new Blob([buildA4Document(note)], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (note.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 50) || "law-studyes-note") + "-A4.html";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    setCaption("Downloaded A4 study file.");
  }

  function enhancePlayerWindow() {
    const card = document.getElementById("lsPlayerWindowCard");
    if (!card || card.dataset.lsEnhancedV328 === "1") return;
    card.dataset.lsEnhancedV328 = "1";

    if (!document.getElementById("lsPwEnhanceCss")) {
      const st = document.createElement("style");
      st.id = "lsPwEnhanceCss";
      st.textContent = `
        @media print { @page { size: A4 portrait; margin: 14mm; } #lsPlayerWindowCard, #audioPlayerBar { display: none !important; } }
        .ls-pw-inline-row { display: flex; gap: 6px; margin-top: 6px; }
        .ls-pw-inline-row select, .ls-pw-inline-row button { flex: 1; padding: 7px 8px; border-radius: 8px; font-size: 12px; }
        #lsPwVoiceStatus { margin-top: 6px; font-size: 11px; opacity: 0.85; }
      `;
      document.head.appendChild(st);
    }

    const scope = card.querySelector(".ls-pw-scope");
    if (scope && !document.getElementById("lsPwOverviewBtn")) {
      const ovBtn = document.createElement("button");
      ovBtn.type = "button";
      ovBtn.id = "lsPwOverviewBtn";
      ovBtn.className = "ls-pw-scope-btn";
      ovBtn.textContent = "2-Host Audio Overview (Free)";
      ovBtn.onclick = playOverview;
      scope.appendChild(ovBtn);
    }

    const voiceHost = document.getElementById("lsPwVoiceHost");
    if (voiceHost && !document.getElementById("lsPwDevLang")) {
      const box = document.createElement("div");
      box.innerHTML = `
        <div class="ls-pw-inline-row">
          <select id="lsPwDevLang" title="Device Language"></select>
          <select id="lsPwDevVoice" title="Device Voice"></select>
        </div>
        <div class="ls-pw-inline-row">
          <button type="button" class="ls-pw-scope-btn" id="lsPwDownloadVoicesBtn">Download Device Voices</button>
          <button type="button" class="ls-pw-scope-btn" id="lsPwRefreshVoicesBtn" style="flex:0.45;">Refresh</button>
        </div>
        <div id="lsPwVoiceStatus"></div>
      `;
      voiceHost.appendChild(box);
      document.getElementById("lsPwDevLang").onchange = () => {
        renderVoiceSelectors();
        savePrefs({ lang: document.getElementById("lsPwDevLang").value, voiceId: document.getElementById("lsPwDevVoice").value });
      };
      document.getElementById("lsPwDevVoice").onchange = () => {
        savePrefs({ lang: document.getElementById("lsPwDevLang").value, voiceId: document.getElementById("lsPwDevVoice").value });
      };
      document.getElementById("lsPwDownloadVoicesBtn").onclick = downloadDeviceVoices;
      document.getElementById("lsPwRefreshVoicesBtn").onclick = async () => {
        await loadDeviceVoices();
        setCaption("Loaded " + voices.length + " device voices.");
      };
    }

    const settings = card.querySelector(".ls-pw-settings");
    if (settings && !document.getElementById("lsPwA4PrintBtn")) {
      const row = document.createElement("div");
      row.className = "ls-pw-field full";
      row.innerHTML = `
        <span class="ls-pw-label">A4 Print / Download</span>
        <div class="ls-pw-inline-row">
          <button type="button" class="ls-pw-scope-btn" id="lsPwA4PrintBtn">Print A4</button>
          <button type="button" class="ls-pw-scope-btn" id="lsPwA4DownloadBtn">Download A4</button>
        </div>
      `;
      settings.appendChild(row);
      document.getElementById("lsPwA4PrintBtn").onclick = printA4;
      document.getElementById("lsPwA4DownloadBtn").onclick = downloadA4;
    }

    const stopBtn = document.getElementById("audioStopBtn");
    if (stopBtn && !stopBtn.dataset.lsOvHook) {
      stopBtn.dataset.lsOvHook = "1";
      stopBtn.addEventListener("click", () => { stopOverview(); });
    }

    loadDeviceVoices();
  }

  function hookWindow() {
    if (window.LSAudioWindow && !window.LSAudioWindow.__lsProHooked) {
      window.LSAudioWindow.__lsProHooked = true;
      const origMount = window.LSAudioWindow.mount;
      const origOpen = window.LSAudioWindow.open;
      window.LSAudioWindow.mount = function () {
        const r = origMount && origMount.apply(this, arguments);
        setTimeout(enhancePlayerWindow, 40);
        return r;
      };
      window.LSAudioWindow.open = function () {
        const r = origOpen && origOpen.apply(this, arguments);
        setTimeout(enhancePlayerWindow, 40);
        return r;
      };
    }
    enhancePlayerWindow();
  }

  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => loadDeviceVoices();
  setTimeout(hookWindow, 450);
  setTimeout(hookWindow, 1400);
  document.addEventListener("click", () => setTimeout(enhancePlayerWindow, 120), true);
})();
