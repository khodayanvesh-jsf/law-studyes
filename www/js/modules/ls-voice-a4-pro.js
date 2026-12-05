(function () {
  "use strict";
  if (window.__lsVoicePrintBackV3211) return;
  window.__lsVoicePrintBackV3211 = true;

  const PREF_KEY = "ls_pw_voice_enhance_v3";
  let voices = [];
  let engineInfo = { defaultEngineLabel: "Device TTS", engines: [] };
  let stopFlag = false;
  let activeAudio = null;

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch (_) { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (_) {}
  }
  function nativeSvc() { return window.LSNativeTtsService || null; }
  function capTts() { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech; }

  // IndexedDB store for user-imported Google NotebookLM Audio Overviews (.mp3 / .wav)
  function openNbDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("ls_notebooklm_audio_v1", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("clips", { keyPath: "key" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function saveNbClip(key, file) {
    const db = await openNbDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clips", "readwrite");
      tx.objectStore("clips").put({ key, name: file.name, blob: file, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function getNbClip(key) {
    try {
      const db = await openNbDb();
      return await new Promise((resolve) => {
        const tx = db.transaction("clips", "readonly");
        const r = tx.objectStore("clips").get(key);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      });
    } catch (_) { return null; }
  }

  // Android Back Button Handler
  window.__lsHandleAndroidBack = function () {
    const printModal = document.getElementById("lsTopicPrintModal");
    if (printModal && printModal.classList.contains("open")) {
      printModal.classList.remove("open");
      return "HANDLED";
    }
    const playerCard = document.getElementById("lsPlayerWindowCard");
    if (playerCard && playerCard.offsetParent !== null) {
      const closeBtn = document.getElementById("lsPlayerCloseBtn");
      if (closeBtn) { closeBtn.click(); return "HANDLED"; }
    }
    const backdrop = document.getElementById("sidebarBackdrop");
    if (backdrop && backdrop.offsetParent !== null) {
      backdrop.click();
      return "HANDLED";
    }
    const backBtn = document.getElementById("inAppBackBtn");
    if (backBtn && backBtn.offsetParent !== null) {
      backBtn.click();
      return "HANDLED";
    }
    return "ROOT";
  };

  window.__lsOnAppResume = function () { loadDeviceVoices(); };

  function setCaption(msg) {
    const cap = document.getElementById("lsPwCaptionHost");
    if (cap) cap.textContent = msg;
    const st = document.getElementById("lsPwVoiceStatus");
    if (st) st.textContent = msg;
  }

  function voiceScore(v) {
    const n = (v.name || "").toLowerCase();
    let s = 0;
    if (n.includes("network") || n.includes("neural") || n.includes("wavenet") || n.includes("studio") || n.includes("-x-")) s += 30;
    if (n.includes("google")) s += 10;
    if (v.lang && v.lang.toLowerCase().endsWith("-in")) s += 8;
    if (v.local) s += 3;
    return s;
  }

  function applySelectedVoiceToNative(voiceObj) {
    if (!voiceObj) return;
    const svc = nativeSvc();
    if (svc && typeof svc.setVoice === "function") {
      try { svc.setVoice(voiceObj.name); } catch (_) {}
    }
    const legacySel = document.getElementById("audioVoiceSelect");
    if (legacySel) {
      for (let i = 0; i < legacySel.options.length; i++) {
        if (legacySel.options[i].value === voiceObj.name || legacySel.options[i].text.includes(voiceObj.name)) {
          legacySel.selectedIndex = i;
          legacySel.dispatchEvent(new Event("change", { bubbles: true }));
          break;
        }
      }
    }
  }

  async function loadDeviceVoices() {
    const list = [];
    const svc = nativeSvc();
    if (svc && typeof svc.getTtsEngineInfo === "function") {
      try { engineInfo = JSON.parse(svc.getTtsEngineInfo() || "{}"); } catch (_) {}
    }
    if (svc && typeof svc.getAllVoices === "function") {
      try {
        const raw = JSON.parse(svc.getAllVoices() || "[]");
        raw.forEach((v, i) => {
          list.push({ id: "nat:" + v.name, idx: i, name: v.name, lang: v.lang || "en-IN", local: !!v.localService, native: true });
        });
      } catch (_) {}
    }
    if (!list.length) {
      const tts = capTts();
      if (tts && typeof tts.getSupportedVoices === "function") {
        try {
          const res = await tts.getSupportedVoices();
          const raw = (res && (res.voices || res)) || [];
          raw.forEach((v, i) => {
            list.push({ id: "cap:" + i, idx: i, name: v.name || ("Voice " + (i + 1)), lang: v.lang || "en-IN", local: !!v.localService, native: true });
          });
        } catch (_) {}
      }
    }
    if (!list.length && window.speechSynthesis) {
      (window.speechSynthesis.getVoices() || []).forEach((v, i) => {
        list.push({ id: "web:" + i, idx: i, name: v.name || ("Voice " + (i + 1)), lang: v.lang || "en-IN", local: !!v.localService, native: false, ref: v });
      });
    }
    list.sort((a, b) => voiceScore(b) - voiceScore(a));
    voices = list;
    renderVoiceSelectors();
    return voices;
  }

  function renderVoiceSelectors() {
    const langSel = document.getElementById("lsPwDevLang");
    const voiceSel = document.getElementById("lsPwDevVoice");
    const infoEl = document.getElementById("lsPwEngineInfo");
    const dlBtn = document.getElementById("lsPwDownloadVoicesBtn");
    if (!langSel || !voiceSel) return;

    const prefs = loadPrefs();
    const langs = Array.from(new Set(["en-IN", "te-IN", "hi-IN", ...voices.map(v => v.lang).filter(Boolean)])).sort();
    const curLang = langSel.value || prefs.lang || "en-IN";
    langSel.innerHTML = langs.map(l => `<option value="${l}"${l === curLang ? " selected" : ""}>${l}</option>`).join("");

    const selLang = langSel.value || "en-IN";
    const prefix = selLang.split("-")[0].toLowerCase();
    const filtered = voices.filter(v => v.lang.toLowerCase().startsWith(prefix));
    voiceSel.innerHTML = filtered.length
      ? filtered.map(v => {
          const tag = v.name.toLowerCase().includes("network") ? "HD/Natural" : (v.local ? "Offline" : "Online");
          return `<option value="${v.id}"${v.id === prefs.voiceId ? " selected" : ""}>${v.name} [${tag}]</option>`;
        }).join("")
      : `<option value="">No ${selLang} voice installed ? tap Download below</option>`;

    const picked = voices.find(v => v.id === voiceSel.value) || filtered[0];
    if (picked) applySelectedVoiceToNative(picked);

    if (dlBtn) dlBtn.textContent = filtered.length ? `Download More ${selLang} Voices` : `Download ${selLang} Voice Pack`;
    if (infoEl) {
      const has = (code) => voices.some(v => v.lang.toLowerCase().startsWith(code));
      const eng = engineInfo.defaultEngineLabel || "Device TTS";
      infoEl.textContent = `v3.2.11 ? ${eng} (${voices.length} voices) | EN ${has("en") ? "?" : "?"} ? TE ${has("te") ? "?" : "?"} ? HI ${has("hi") ? "?" : "?"}`;
    }
  }

  function getTopicEl() {
    for (const s of ["#readingPane", "#noteContent", "#topicContent", ".note-content", "article", "main"]) {
      const el = document.querySelector(s);
      if (el && el.innerText && el.innerText.trim().length > 60) return el;
    }
    return document.body;
  }

  function extractTopicSections() {
    const root = getTopicEl().cloneNode(true);
    root.querySelectorAll("script,style,button,nav,#lsPlayerWindowCard,#audioPlayerBar,#lsTopicPrintModal").forEach(n => n.remove());
    const titleEl = root.querySelector("h1,h2") || document.querySelector("h1,h2");
    const title = (titleEl ? titleEl.innerText : document.title || "Law Studyes Topic").trim();
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 64) || "default-topic";

    const sections = [];
    let current = { title: "Introduction / Overview", html: "" };
    Array.from(root.children).forEach(child => {
      if (/^H[1-3]$/.test(child.tagName)) {
        if (current.html.trim()) sections.push(current);
        current = { title: child.innerText.trim() || "Section", html: child.outerHTML };
      } else {
        current.html += child.outerHTML;
      }
    });
    if (current.html.trim()) sections.push(current);
    if (!sections.length) sections.push({ title, html: root.innerHTML });
    return { key, title, fullHtml: root.innerHTML, sections };
  }

  function buildA4Html(title, bodyHtml) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>
@page { size: A4 portrait; margin: 14mm; }
body { font-family: Georgia, "Times New Roman", serif; color: #111; line-height: 1.55; max-width: 190mm; margin: 0 auto; font-size: 11pt; }
h1 { font-size: 16pt; border-bottom: 1.5px solid #222; padding-bottom: 6px; margin-bottom: 12px; }
h2, h3 { page-break-after: avoid; color: #1a237e; margin-top: 14px; }
table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10pt; page-break-inside: avoid; }
th, td { border: 1px solid #999; padding: 6px; text-align: left; }
svg, img { max-width: 100%; height: auto; page-break-inside: avoid; }
</style></head><body><h1>${title}</h1>${bodyHtml}</body></html>`;
  }

  function triggerA4Print(title, bodyHtml) {
    const html = buildA4Html(title, bodyHtml);
    const svc = nativeSvc();
    if (svc && typeof svc.printHtmlA4 === "function") { svc.printHtmlA4(title, html); return; }
    const w = window.open("", "_blank");
    if (w) { w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 350); }
    else window.print();
  }

  function triggerA4Download(title, bodyHtml) {
    const svc = nativeSvc();
    if (svc && typeof svc.savePdfA4 === "function") { svc.savePdfA4(title, buildA4Html(title, bodyHtml)); return; }
    const blob = new Blob([buildA4Html(title, bodyHtml)], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 50) || "law-studyes") + "-A4.html";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function openTopicPrintModal() {
    let modal = document.getElementById("lsTopicPrintModal");
    if (!modal) {
      const st = document.createElement("style");
      st.textContent = `
        #lsTopicPrintModal { position: fixed; inset: 0; z-index: 99995; background: rgba(2,6,23,.72); display: none; align-items: center; justify-content: center; padding: 14px; }
        #lsTopicPrintModal.open { display: flex; }
        #lsTopicPrintCard { width: min(440px, 100%); max-height: 85vh; overflow: auto; background: #0f172a; color: #f8fafc; border: 1px solid #334155; border-radius: 14px; padding: 14px; font-family: system-ui, sans-serif; font-size: 13px; }
        #lsTopicPrintCard .ls-pr-opt { display: flex; align-items: center; gap: 8px; padding: 8px; border-radius: 8px; background: #1e293b; margin-top: 6px; cursor: pointer; }
        #lsTopicPrintCard .ls-pr-secs { max-height: 200px; overflow: auto; margin-top: 8px; padding: 8px; background: #020617; border: 1px solid #334155; border-radius: 8px; display: none; }
        #lsTopicPrintCard .ls-pr-secs.show { display: block; }
        #lsTopicPrintCard .ls-pr-sec-item { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 12px; }
        #lsTopicPrintCard .ls-pr-btns { display: flex; gap: 8px; margin-top: 12px; }
        #lsTopicPrintCard .ls-pr-btns button { flex: 1; padding: 9px; border-radius: 8px; border: 1px solid #334155; font-weight: 600; cursor: pointer; color: #fff; background: #1e293b; }
        #lsTopicPrintCard .ls-pr-btns .primary { background: #0f766e; border-color: #14b8a6; }
      `;
      document.head.appendChild(st);
      modal = document.createElement("div");
      modal.id = "lsTopicPrintModal";
      document.body.appendChild(modal);
    }

    const data = extractTopicSections();
    modal.innerHTML = `
      <div id="lsTopicPrintCard">
        <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px;">
          <span>A4 Print / Download Options</span>
          <button type="button" id="lsPrCloseBtn" style="background:none;border:none;color:#cbd5e1;font-size:18px;cursor:pointer;">&times;</button>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Topic: ${data.title}</div>
        <label class="ls-pr-opt"><input type="radio" name="lsPrScope" value="topic" checked> <span>Current Topic (Full A4)</span></label>
        <label class="ls-pr-opt"><input type="radio" name="lsPrScope" value="sections"> <span>Select Specific Sections (${data.sections.length} found)</span></label>
        <div class="ls-pr-secs" id="lsPrSecList">
          ${data.sections.map((s, i) => `<label class="ls-pr-sec-item"><input type="checkbox" class="ls-pr-sec-cb" value="${i}" checked> <span>${s.title}</span></label>`).join("")}
        </div>
        <label class="ls-pr-opt"><input type="radio" name="lsPrScope" value="unit"> <span>Whole Unit (All Topics in Unit)</span></label>
        <div class="ls-pr-btns">
          <button type="button" class="primary" id="lsPrDoPrint">Print / Save A4 PDF</button>
          <button type="button" id="lsPrDoDownload">Save A4 .PDF to Device</button>
        </div>
      </div>
    `;
    modal.classList.add("open");
    modal.querySelector("#lsPrCloseBtn").onclick = () => modal.classList.remove("open");
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("open"); };
    modal.querySelectorAll('input[name="lsPrScope"]').forEach(r => {
      r.onchange = () => modal.querySelector("#lsPrSecList").classList.toggle("show", r.value === "sections" && r.checked);
    });

    function runExport(mode) {
      const scope = (modal.querySelector('input[name="lsPrScope"]:checked') || {}).value || "topic";
      modal.classList.remove("open");
      if (scope === "unit" && window.LSPdfExport && typeof window.LSPdfExport.exportUnit === "function") {
        try { window.LSPdfExport.exportUnit(); return; } catch (_) {}
      }
      let bodyHtml = data.fullHtml;
      let outTitle = data.title;
      if (scope === "sections") {
        const picked = Array.from(modal.querySelectorAll(".ls-pr-sec-cb:checked")).map(cb => data.sections[parseInt(cb.value, 10)]).filter(Boolean);
        if (picked.length) { bodyHtml = picked.map(s => s.html).join("\n"); outTitle = data.title + " (Selected Sections)"; }
      }
      if (mode === "print") triggerA4Print(outTitle, bodyHtml);
      else triggerA4Download(outTitle, bodyHtml);
    }
    modal.querySelector("#lsPrDoPrint").onclick = () => runExport("print");
    modal.querySelector("#lsPrDoDownload").onclick = () => runExport("download");
  }

  function mountTopicPrintButton() {
    if (document.getElementById("lsTopicPrintA4Btn")) return;
    const anchor = document.getElementById("exportTopicMdBtn") || document.getElementById("editTopicBtn") || document.getElementById("listenTopicBtn");
    if (!anchor || !anchor.parentNode) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "lsTopicPrintA4Btn";
    btn.className = anchor.className || "";
    btn.textContent = "Print / A4";
    btn.onclick = openTopicPrintModal;
    anchor.parentNode.insertBefore(btn, anchor.nextSibling);
  }

  async function speakChunk(text, voiceObj, lang, rate, pitch) {
    if (stopFlag) return;
    const tts = capTts();
    if (tts && typeof tts.speak === "function") {
      const opts = { text, lang: lang || "en-IN", rate: rate || 1.1, pitch: pitch || 1.0, volume: 1.0, category: "playback" };
      if (voiceObj && voiceObj.native && typeof voiceObj.idx === "number") opts.voice = voiceObj.idx;
      await tts.speak(opts);
      return;
    }
    if (window.speechSynthesis) {
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang || "en-IN"; u.rate = rate || 1.1; u.pitch = pitch || 1.0;
        if (voiceObj && voiceObj.ref) u.voice = voiceObj.ref;
        u.onend = resolve; u.onerror = resolve;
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

  async function playNotebookOrOverview() {
    if (window.LSAudioEngine && typeof window.LSAudioEngine.stop === "function") {
      try { window.LSAudioEngine.stop(); } catch (_) {}
    }
    await stopOverview();
    stopFlag = false;
    const data = extractTopicSections();

    // 1) Check user-imported Google NotebookLM Audio Overview saved offline for this topic
    const clip = await getNbClip(data.key);
    if (clip && clip.blob) {
      const url = URL.createObjectURL(clip.blob);
      activeAudio = new Audio(url);
      setCaption("Playing NotebookLM Audio Overview: " + clip.name);
      await activeAudio.play();
      return;
    }

    // 2) Fallback: Free 2-Host Device Voice Overview using user's selected voice
    if (!voices.length) await loadDeviceVoices();
    const lang = (document.getElementById("lsPwDevLang") || {}).value || "en-IN";
    const voiceId = (document.getElementById("lsPwDevVoice") || {}).value || "";
    const rate = parseFloat((document.getElementById("audioSpeedSelect") || {}).value || "1.1") || 1.1;
    const langVoices = voices.filter(v => v.lang.toLowerCase().startsWith(lang.split("-")[0].toLowerCase()));
    const primary = voices.find(v => v.id === voiceId) || langVoices[0] || voices[0] || null;
    const secondary = langVoices.find(v => primary && v.id !== primary.id) || primary;

    const turns = [
      { host: 0, text: "Welcome to Law Studyes Audio Overview. Today we are covering " + data.title + "." },
      { host: 1, text: "Let us walk through the key sections and exam takeaways clearly." }
    ];
    data.sections.slice(0, 12).forEach((s, i) => {
      const tmp = document.createElement("div"); tmp.innerHTML = s.html;
      const clean = (tmp.innerText || "").replace(/\s+/g, " ").trim().slice(0, 400);
      if (clean.length > 20) turns.push({ host: i % 2, text: clean });
    });

    for (let i = 0; i < turns.length; i++) {
      if (stopFlag) break;
      const t = turns[i];
      const vObj = t.host === 0 ? primary : secondary;
      const pitch = t.host === 0 ? 1.03 : (secondary === primary ? 0.92 : 0.98);
      setCaption((t.host === 0 ? "Host A" : "Host B") + " (" + (i + 1) + "/" + turns.length + "): " + t.text.slice(0, 70));
      await speakChunk(t.text, vObj, (vObj && vObj.lang) || lang, rate, pitch);
    }
    if (!stopFlag) setCaption("Audio Overview finished.");
  }

  async function testSelectedVoice() {
    await stopOverview();
    stopFlag = false;
    if (!voices.length) await loadDeviceVoices();
    const lang = (document.getElementById("lsPwDevLang") || {}).value || "en-IN";
    const voiceId = (document.getElementById("lsPwDevVoice") || {}).value || "";
    const picked = voices.find(v => v.id === voiceId) || voices[0];
    if (picked) applySelectedVoiceToNative(picked);
    setCaption("Testing voice: " + (picked ? picked.name : lang));
    await speakChunk("Hello, this is your selected Law Studyes voice in " + lang + ".", picked, (picked && picked.lang) || lang, 1.05, 1.0);
  }

  function importNotebookAudio() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "audio/*,.mp3,.wav,.m4a";
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const data = extractTopicSections();
      await saveNbClip(data.key, file);
      setCaption("Saved NotebookLM Audio (" + file.name + ") offline for this topic!");
      playNotebookOrOverview();
    };
    inp.click();
  }

  function enhancePlayerWindow() {
    mountTopicPrintButton();
    const card = document.getElementById("lsPlayerWindowCard");
    if (!card || card.dataset.lsEnhancedV329 === "1") return;
    card.dataset.lsEnhancedV329 = "1";

    if (!document.getElementById("lsPwEnhanceCss")) {
      const st = document.createElement("style");
      st.id = "lsPwEnhanceCss";
      st.textContent = `
        .ls-pw-inline-row { display: flex; gap: 6px; margin-top: 6px; }
        .ls-pw-inline-row select, .ls-pw-inline-row button { flex: 1; padding: 7px 8px; border-radius: 8px; font-size: 12px; }
        #lsPwEngineInfo { margin-top: 6px; font-size: 11px; color: #93c5fd; }
        #lsPwVoiceStatus { margin-top: 4px; font-size: 11px; opacity: 0.85; }
      `;
      document.head.appendChild(st);
    }

    const scope = card.querySelector(".ls-pw-scope");
    if (scope && !document.getElementById("lsPwOverviewBtn")) {
      const ovBtn = document.createElement("button");
      ovBtn.type = "button";
      ovBtn.id = "lsPwOverviewBtn";
      ovBtn.className = "ls-pw-scope-btn";
      ovBtn.textContent = "NotebookLM / 2-Host Overview";
      ovBtn.onclick = playNotebookOrOverview;
      scope.appendChild(ovBtn);
    }

    const voiceHost = document.getElementById("lsPwVoiceHost");
    if (voiceHost && !document.getElementById("lsPwDevLang")) {
      const box = document.createElement("div");
      box.innerHTML = `
        <div id="lsPwEngineInfo">Checking device TTS engine...</div>
        <div class="ls-pw-inline-row">
          <select id="lsPwDevLang" title="Device Language"></select>
          <select id="lsPwDevVoice" title="Device Voice"></select>
        </div>
        <div class="ls-pw-inline-row">
          <button type="button" class="ls-pw-scope-btn" id="lsPwTestVoiceBtn" style="flex:0.55;">Test Voice</button>
          <button type="button" class="ls-pw-scope-btn" id="lsPwDownloadVoicesBtn">Download Voice Pack</button>
          <button type="button" class="ls-pw-scope-btn" id="lsPwTtsSettingsBtn" style="flex:0.55;">TTS Settings</button>
        </div>
        <div class="ls-pw-inline-row">
          <button type="button" class="ls-pw-scope-btn" id="lsPwImportNbBtn">Import NotebookLM Audio (.mp3/.wav)</button>
          <button type="button" class="ls-pw-scope-btn" id="lsPwRefreshVoicesBtn" style="flex:0.4;">Refresh</button>
        </div>
        <div id="lsPwVoiceStatus"></div>
      `;
      voiceHost.appendChild(box);
      document.getElementById("lsPwDevLang").onchange = () => {
        renderVoiceSelectors();
        savePrefs({ lang: document.getElementById("lsPwDevLang").value, voiceId: document.getElementById("lsPwDevVoice").value });
      };
      document.getElementById("lsPwDevVoice").onchange = () => {
        const vid = document.getElementById("lsPwDevVoice").value;
        savePrefs({ lang: document.getElementById("lsPwDevLang").value, voiceId: vid });
        const picked = voices.find(v => v.id === vid);
        if (picked) {
          applySelectedVoiceToNative(picked);
          setCaption("Voice set to: " + picked.name);
        }
      };
      document.getElementById("lsPwTestVoiceBtn").onclick = testSelectedVoice;
      document.getElementById("lsPwDownloadVoicesBtn").onclick = () => {
        const svc = nativeSvc();
        if (svc && svc.openVoiceInstaller) { setCaption("In Android Settings: tap Install voice data -> pick language -> press Back."); svc.openVoiceInstaller(); }
        else setCaption("Open Android Settings > Accessibility > Text-to-Speech to download voices.");
      };
      document.getElementById("lsPwTtsSettingsBtn").onclick = () => {
        const svc = nativeSvc();
        if (svc && svc.openTtsSettings) { setCaption("Opening TTS Engine settings..."); svc.openTtsSettings(); }
      };
      document.getElementById("lsPwImportNbBtn").onclick = importNotebookAudio;
      document.getElementById("lsPwRefreshVoicesBtn").onclick = async () => {
        await loadDeviceVoices();
        setCaption("Refreshed: " + voices.length + " device voices found.");
      };
    }

    const stopBtn = document.getElementById("audioStopBtn");
    if (stopBtn && !stopBtn.dataset.lsOvHook) {
      stopBtn.dataset.lsOvHook = "1";
      stopBtn.addEventListener("click", () => { stopOverview(); });
    }
    loadDeviceVoices();
  }

  function boot() {
    if (window.LSAudioWindow && !window.LSAudioWindow.__lsProHooked) {
      window.LSAudioWindow.__lsProHooked = true;
      const origMount = window.LSAudioWindow.mount;
      const origOpen = window.LSAudioWindow.open;
      window.LSAudioWindow.mount = function () { const r = origMount && origMount.apply(this, arguments); setTimeout(enhancePlayerWindow, 40); return r; };
      window.LSAudioWindow.open = function () { const r = origOpen && origOpen.apply(this, arguments); setTimeout(enhancePlayerWindow, 40); return r; };
    }
    enhancePlayerWindow();
  }

  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => loadDeviceVoices();
  setTimeout(boot, 400);
  setTimeout(boot, 1300);
  document.addEventListener("click", () => setTimeout(enhancePlayerWindow, 120), true);
})();
