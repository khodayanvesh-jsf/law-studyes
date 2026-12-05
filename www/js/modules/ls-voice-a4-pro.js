(function () {
  "use strict";
  if (window.__lsVoiceA4ProV328) return;
  window.__lsVoiceA4ProV328 = true;

  const PREF_KEY = "ls_voice_a4_pro_v1";
  let voices = [];
  let speaking = false;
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

  async function loadDeviceVoices() {
    const list = [];
    const tts = capTts();
    if (tts && typeof tts.getSupportedVoices === "function") {
      try {
        const res = await tts.getSupportedVoices();
        const raw = (res && (res.voices || res)) || [];
        raw.forEach((v, i) => {
          const lang = v.lang || v.language || "en-IN";
          const name = v.name || v.voiceURI || ("Device Voice " + (i + 1));
          list.push({ id: "cap:" + i, idx: i, name, lang, native: true });
        });
      } catch (_) {}
    }
    if (!list.length && window.speechSynthesis) {
      const raw = window.speechSynthesis.getVoices() || [];
      raw.forEach((v, i) => {
        list.push({ id: "web:" + i, idx: i, name: v.name || ("Voice " + (i + 1)), lang: v.lang || "en-IN", native: false, ref: v });
      });
    }
    voices = list;
    renderVoiceSelectors();
    return voices;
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
    clone.querySelectorAll("script,style,button,nav,#lsVoiceA4Dock,#lsVoiceA4Modal").forEach(n => n.remove());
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
    const turns = [];
    turns.push({ host: 0, text: "Welcome to your Law Studyes Audio Overview. Today we are covering " + note.title + "." });
    turns.push({ host: 1, text: "Let us break down the core principles, key provisions, and exam points clearly." });
    const picks = note.blocks.slice(0, 14);
    picks.forEach((b, i) => {
      const host = i % 2;
      const prefix = b.tag.startsWith("h")
        ? (host === 0 ? "Next important topic: " : "Let us look closely at ")
        : (host === 0 ? "" : "To put that simply, ");
      turns.push({ host, text: (prefix + b.text).slice(0, 420) });
    });
    turns.push({ host: 0, text: "That wraps up the quick overview of " + note.title + ". Revise the headings and case names before your exam." });
    return turns;
  }

  async function speakChunk(text, voiceObj, lang, rate, pitch) {
    if (stopFlag) return;
    const tts = capTts();
    if (tts && typeof tts.speak === "function") {
      const opts = { text, lang: lang || "en-IN", rate: rate || 1.0, pitch: pitch || 1.0, volume: 1.0, category: "playback" };
      if (voiceObj && voiceObj.native && typeof voiceObj.idx === "number") opts.voice = voiceObj.idx;
      await tts.speak(opts);
      return;
    }
    if (window.speechSynthesis) {
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang || "en-IN";
        u.rate = rate || 1.0;
        u.pitch = pitch || 1.0;
        if (voiceObj && voiceObj.ref) u.voice = voiceObj.ref;
        u.onend = resolve;
        u.onerror = resolve;
        window.speechSynthesis.speak(u);
      });
    }
  }

  async function stopAll() {
    stopFlag = true;
    speaking = false;
    if (activeAudio) { try { activeAudio.pause(); activeAudio = null; } catch (_) {} }
    const tts = capTts();
    if (tts && typeof tts.stop === "function") { try { await tts.stop(); } catch (_) {} }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (_) {} }
    setStatus("Stopped");
  }

  function setStatus(msg) {
    const el = document.getElementById("lsVaStatus");
    if (el) el.textContent = msg;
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
      setStatus("Playing Audio Overview MP3 (" + shortLang.toUpperCase() + ")");
      await activeAudio.play();
      return true;
    } catch (_) { return false; }
  }

  async function startPlayback() {
    await stopAll();
    stopFlag = false;
    speaking = true;
    const prefs = loadPrefs();
    const langSel = document.getElementById("lsVaLang");
    const voiceSel = document.getElementById("lsVaVoice");
    const modeSel = document.getElementById("lsVaMode");
    const rateSel = document.getElementById("lsVaRate");

    const lang = (langSel && langSel.value) || prefs.lang || "en-IN";
    const mode = (modeSel && modeSel.value) || prefs.mode || "overview";
    const rate = parseFloat((rateSel && rateSel.value) || prefs.rate || "1.15");
    savePrefs({ lang, voiceId: voiceSel ? voiceSel.value : "", mode, rate });

    const langVoices = voices.filter(v => v.lang.toLowerCase().startsWith(lang.split("-")[0].toLowerCase()));
    const primary = voices.find(v => v.id === (voiceSel && voiceSel.value)) || langVoices[0] || voices[0] || null;
    const secondary = langVoices.find(v => primary && v.id !== primary.id) || primary;

    if (mode === "overview") {
      const playedMp3 = await tryNotebookMp3(lang);
      if (playedMp3) return;
      const note = getActiveNoteData();
      const turns = buildOverviewTurns(note);
      for (let i = 0; i < turns.length; i++) {
        if (stopFlag) break;
        const t = turns[i];
        const vObj = t.host === 0 ? primary : secondary;
        const pitch = t.host === 0 ? 1.04 : (secondary === primary ? 0.90 : 0.98);
        setStatus((t.host === 0 ? "Host A" : "Host B") + " (" + (i + 1) + "/" + turns.length + "): " + t.text.slice(0, 65) + "...");
        await speakChunk(t.text, vObj, (vObj && vObj.lang) || lang, rate, pitch);
      }
    } else {
      const note = getActiveNoteData();
      const chunks = note.fullText.match(/[^.!?]+[.!?]*/g) || [note.fullText];
      let buf = "";
      const grouped = [];
      for (const c of chunks) {
        if ((buf + " " + c).length > 360) { if (buf) grouped.push(buf.trim()); buf = c; }
        else buf += " " + c;
      }
      if (buf.trim()) grouped.push(buf.trim());
      for (let i = 0; i < grouped.length; i++) {
        if (stopFlag) break;
        setStatus("Reading " + (i + 1) + "/" + grouped.length + " (" + lang + ")");
        await speakChunk(grouped[i], primary, (primary && primary.lang) || lang, rate, 1.0);
      }
    }
    if (!stopFlag) setStatus("Finished");
    speaking = false;
  }

  async function downloadDeviceVoices() {
    const tts = capTts();
    if (tts && typeof tts.openInstall === "function") {
      try {
        setStatus("Opening device voice pack downloader...");
        await tts.openInstall();
        setStatus("After installing voices, tap Refresh Voices.");
        return;
      } catch (e) {
        setStatus("Open Android Settings > Accessibility > Text-to-Speech to install voices.");
        return;
      }
    }
    setStatus("On Web/Desktop: install voices in OS Speech Settings, then tap Refresh Voices.");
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
.ls-a4-footer { margin-top: 20px; font-size: 9pt; color: #555; border-top: 1px solid #ccc; padding-top: 6px; }
</style></head><body><h1>${note.title}</h1>${note.html}<div class="ls-a4-footer">Law Studyes v3.2.8 ? A4 Print / Study Copy</div></body></html>`;
  }

  function printA4() {
    if (window.LSPdfExport && typeof window.LSPdfExport.printPdf === "function") {
      try { window.LSPdfExport.printPdf(); return; } catch (_) {}
    }
    const note = getActiveNoteData();
    const w = window.open("", "_blank");
    if (w) {
      w.document.open();
      w.document.write(buildA4Document(note));
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 350);
    } else {
      window.print();
    }
  }

  function downloadA4() {
    if (window.LSPdfExport && typeof window.LSPdfExport.exportPdf === "function") {
      try { window.LSPdfExport.exportPdf(); return; } catch (_) {}
    }
    const note = getActiveNoteData();
    const html = buildA4Document(note);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (note.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 50) || "law-studyes-note") + "-A4.html";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    setStatus("Downloaded A4 study file");
  }

  function renderVoiceSelectors() {
    const langSel = document.getElementById("lsVaLang");
    const voiceSel = document.getElementById("lsVaVoice");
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

  function mountUI() {
    if (document.getElementById("lsVoiceA4Dock")) return;
    const style = document.createElement("style");
    style.textContent = `
      @media print { #lsVoiceA4Dock, #lsVoiceA4Modal { display: none !important; } @page { size: A4 portrait; margin: 14mm; } }
      #lsVoiceA4Dock { position: fixed; right: 12px; bottom: 76px; z-index: 99990; display: flex; gap: 6px; }
      #lsVoiceA4Dock button { background: #1e3a8a; color: #fff; border: 1px solid rgba(255,255,255,.25); border-radius: 999px; padding: 8px 12px; font-size: 12px; font-weight: 600; box-shadow: 0 4px 14px rgba(0,0,0,.35); cursor: pointer; }
      #lsVoiceA4Dock button.ls-a4-btn { background: #0f766e; }
      #lsVoiceA4Modal { position: fixed; right: 12px; bottom: 122px; width: min(350px, calc(100vw - 24px)); z-index: 99991; background: #0f172a; color: #f8fafc; border: 1px solid #334155; border-radius: 14px; padding: 12px; box-shadow: 0 12px 30px rgba(0,0,0,.5); font-family: system-ui, sans-serif; font-size: 12px; display: none; }
      #lsVoiceA4Modal.open { display: block; }
      #lsVoiceA4Modal select, #lsVoiceA4Modal button { width: 100%; margin-top: 6px; padding: 7px 8px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-size: 12px; }
      #lsVoiceA4Modal .ls-row { display: flex; gap: 6px; margin-top: 6px; }
      #lsVoiceA4Modal .ls-row button { margin-top: 0; cursor: pointer; font-weight: 600; }
      #lsVoiceA4Modal .ls-primary { background: #2563eb; border-color: #3b82f6; }
      #lsVoiceA4Modal .ls-danger { background: #b91c1c; border-color: #ef4444; }
      #lsVoiceA4Modal .ls-teal { background: #0f766e; border-color: #14b8a6; }
      #lsVaStatus { margin-top: 8px; padding: 6px 8px; background: #1e293b; border-radius: 6px; color: #93c5fd; min-height: 28px; line-height: 1.35; }
    `;
    document.head.appendChild(style);

    const dock = document.createElement("div");
    dock.id = "lsVoiceA4Dock";
    dock.innerHTML = `<button type="button" id="lsVaToggleBtn">Voice Studio</button><button type="button" class="ls-a4-btn" id="lsVaPrintQuickBtn">A4 Print/PDF</button>`;
    document.body.appendChild(dock);

    const modal = document.createElement("div");
    modal.id = "lsVoiceA4Modal";
    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;">
        <span>Voice Engine &amp; A4 Studio (v3.2.8)</span>
        <button type="button" id="lsVaCloseBtn" style="width:auto;margin:0;padding:2px 8px;">X</button>
      </div>
      <label style="display:block;margin-top:8px;color:#cbd5e1;">Device Language</label>
      <select id="lsVaLang"></select>
      <label style="display:block;margin-top:6px;color:#cbd5e1;">Device Voice</label>
      <select id="lsVaVoice"></select>
      <div class="ls-row">
        <button type="button" id="lsVaDownloadVoicesBtn">Download Device Voices</button>
        <button type="button" id="lsVaRefreshVoicesBtn" style="width:42%;">Refresh</button>
      </div>
      <div class="ls-row">
        <select id="lsVaMode">
          <option value="overview">2-Host Audio Overview (Free)</option>
          <option value="single">Single Voice Reader</option>
        </select>
        <select id="lsVaRate" style="width:42%;">
          <option value="0.9">0.9x</option>
          <option value="1.0">1.0x</option>
          <option value="1.15" selected>1.15x</option>
          <option value="1.25">1.25x</option>
          <option value="1.5">1.5x</option>
        </select>
      </div>
      <div class="ls-row">
        <button type="button" class="ls-primary" id="lsVaPlayBtn">Play</button>
        <button type="button" class="ls-danger" id="lsVaStopBtn">Stop</button>
      </div>
      <div class="ls-row">
        <button type="button" class="ls-teal" id="lsVaA4PrintBtn">Print A4</button>
        <button type="button" class="ls-teal" id="lsVaA4DownloadBtn">Download A4</button>
      </div>
      <div id="lsVaStatus">Ready. Pick a language/voice or tap Play.</div>
    `;
    document.body.appendChild(modal);

    document.getElementById("lsVaToggleBtn").onclick = () => { modal.classList.toggle("open"); loadDeviceVoices(); };
    document.getElementById("lsVaCloseBtn").onclick = () => modal.classList.remove("open");
    document.getElementById("lsVaPrintQuickBtn").onclick = printA4;
    document.getElementById("lsVaLang").onchange = renderVoiceSelectors;
    document.getElementById("lsVaPlayBtn").onclick = startPlayback;
    document.getElementById("lsVaStopBtn").onclick = stopAll;
    document.getElementById("lsVaDownloadVoicesBtn").onclick = downloadDeviceVoices;
    document.getElementById("lsVaRefreshVoicesBtn").onclick = () => { loadDeviceVoices(); setStatus("Voices refreshed (" + voices.length + " found)"); };
    document.getElementById("lsVaA4PrintBtn").onclick = printA4;
    document.getElementById("lsVaA4DownloadBtn").onclick = downloadA4;

    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = () => loadDeviceVoices();
    }
    loadDeviceVoices();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountUI);
  else mountUI();
})();
