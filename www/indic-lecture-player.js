(() => {
  if (window.__lsUnifiedEngineV3) return;
  window.__lsUnifiedEngineV3 = true;

  const VOICES = [
    { id: "prof_female", lang: "en", label: "EN Female (Neerja)", bcp: "en-IN" },
    { id: "prof_male",   lang: "en", label: "EN Male (Prabhat)",  bcp: "en-IN" },
    { id: "prof_female", lang: "te", label: "TE Female (Shruti)", bcp: "te-IN" },
    { id: "prof_male",   lang: "te", label: "TE Male (Mohan)",    bcp: "te-IN" },
    { id: "prof_female", lang: "hi", label: "HI Female (Swara)",  bcp: "hi-IN" },
    { id: "prof_male",   lang: "hi", label: "HI Male (Madhur)",   bcp: "hi-IN" }
  ];

  const TTS_URL = "https://law-studyes.vercel.app/api/tts";
  const audio = new Audio();
  audio.preload = "auto";

  const origSpeak = window.speechSynthesis ? window.speechSynthesis.speak.bind(window.speechSynthesis) : null;
  const origCancel = window.speechSynthesis ? window.speechSynthesis.cancel.bind(window.speechSynthesis) : null;
  const origPause = window.speechSynthesis ? window.speechSynthesis.pause.bind(window.speechSynthesis) : null;
  const origResume = window.speechSynthesis ? window.speechSynthesis.resume.bind(window.speechSynthesis) : null;

  let playToken = 0;
  let activeCtrl = null;
  let activeUrl = null;
  let prefetchCache = new Map();
  const listeners = new Set();

  const st = {
    voiceIdx: Number(localStorage.getItem("ls_voice_idx") || 0) % VOICES.length,
    rate: 1.0,
    loop: false,
    mode: "idle",        // idle | loading | audio | synth
    playing: false,
    paused: false,
    engine: "ready",
    statusText: "Ready ? tap Play Topic, Play Full Unit, or AI Professor.",
    title: "",
    playMode: "topic",   // topic | unit | ai | podcast
    chunks: [],          // [{ text, voiceOverride? }]
    chunkIdx: 0,
    queue: [],           // [{ title, text, onSelect? }]
    queueIdx: 0,
    legacyOnEnd: null
  };

  function emit() {
    const snap = getState();
    listeners.forEach(fn => { try { fn(snap); } catch {} });
    syncMiniBar(snap);
  }

  function syncMiniBar(snap) {
    const titleEl = document.getElementById("audioCurrentTitle");
    const counterEl = document.getElementById("audioQueueCounter");
    const playBtn = document.getElementById("audioPlayPauseBtn");
    const progBar = document.getElementById("audioProgressBar") || document.getElementById("audioProgressFill");
    if (titleEl && snap.title) titleEl.textContent = snap.title;
    if (counterEl) {
      const vLabel = VOICES[snap.voiceIdx]?.label || "Neural";
      if (snap.playing && !snap.paused) {
        const qInfo = snap.queue.length > 1 ? `Topic ${snap.queueIdx + 1}/${snap.queue.length} ? ` : "";
        const cInfo = snap.chunks.length > 1 ? `Part ${snap.chunkIdx + 1}/${snap.chunks.length} ? ` : "";
        counterEl.textContent = `${qInfo}${cInfo}${vLabel}`;
      } else if (snap.paused) {
        counterEl.textContent = `Paused ? ${vLabel}`;
      } else {
        counterEl.textContent = snap.statusText || "Ready to listen";
      }
    }
    if (playBtn) {
      const span = playBtn.querySelector("span");
      const label = (snap.playing && !snap.paused) ? "Pause" : (snap.paused ? "Resume" : "Play");
      if (span) span.textContent = label;
    }
    if (progBar && snap.chunks.length > 0) {
      const pct = Math.min(100, Math.round(((snap.chunkIdx + (snap.playing ? 0.5 : 0)) / snap.chunks.length) * 100));
      progBar.style.width = pct + "%";
    }
    // Also live-update the floating bottom Audio Studio pill if present
    const vLabel = VOICES[snap.voiceIdx]?.label || "Neural";
    document.querySelectorAll("div,span,p").forEach(el => {
      if (el.closest("#lsUnifiedStudioV2") || el.children.length > 0) return;
      const t = (el.textContent || "").trim();
      if (el.dataset.lsPillTitle || /^Select a Topic to Listen$/i.test(t)) {
        el.dataset.lsPillTitle = "1";
        if (snap.title) el.textContent = snap.title;
      } else if (el.dataset.lsPillSub || /^AUDIO STUDIO\s*?\s*TAP TO OPEN$/i.test(t)) {
        el.dataset.lsPillSub = "1";
        el.textContent = snap.playing && !snap.paused
          ? `PLAYING ? ${vLabel.toUpperCase()}`
          : (snap.paused ? `PAUSED ? ${vLabel.toUpperCase()}` : `AUDIO STUDIO ? ${vLabel.toUpperCase()}`);
      }
    });
  }

  function splitIntoChunks(rawText, isPodcast = false) {
    const text = String(rawText || "").replace(/\r/g, "").trim();
    if (!text) return [];
    const baseVoice = VOICES[st.voiceIdx] || VOICES[0];
    const femaleVoice = VOICES.find(v => v.lang === baseVoice.lang && v.id === "prof_female") || VOICES[0];
    const maleVoice = VOICES.find(v => v.lang === baseVoice.lang && v.id === "prof_male") || VOICES[1];

    if (isPodcast || /^(Professor|Student|Host\s*[AB12])\s*:/im.test(text)) {
      const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
      const out = [];
      lines.forEach((line, idx) => {
        const isStudent = /^(Student|Host\s*[B2])\s*:/i.test(line);
        const cleanLine = line.replace(/^(Professor|Student|Host\s*[AB12])\s*:\s*/i, "").trim();
        if (!cleanLine) return;
        const vObj = isStudent ? femaleVoice : maleVoice;
        for (const sub of chunkPlain(cleanLine, 360)) {
          out.push({ text: sub, voiceOverride: vObj });
        }
      });
      if (out.length) return out;
    }
    return chunkPlain(text, 360).map(t => ({ text: t, voiceOverride: null }));
  }

  function chunkPlain(text, maxLen) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const sents = clean.match(/[^.!??\n]+[.!??]?/g) || [clean];
    const chunks = [];
    let cur = "";
    for (const s of sents) {
      const seg = s.trim();
      if (!seg) continue;
      if ((cur + " " + seg).trim().length <= maxLen) {
        cur = (cur + " " + seg).trim();
      } else {
        if (cur) chunks.push(cur);
        if (seg.length <= maxLen) {
          cur = seg;
        } else {
          for (let i = 0; i < seg.length; i += maxLen) {
            chunks.push(seg.slice(i, i + maxLen).trim());
          }
          cur = "";
        }
      }
    }
    if (cur) chunks.push(cur);
    return chunks;
  }

  function cleanupAudioOnly() {
    if (activeCtrl) { try { activeCtrl.abort(); } catch {} activeCtrl = null; }
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch {}
    if (activeUrl) { try { URL.revokeObjectURL(activeUrl); } catch {} activeUrl = null; }
    if (origCancel) { try { origCancel(); } catch {} }
  }

  function clearPrefetch() {
    prefetchCache.forEach(url => { try { URL.revokeObjectURL(url); } catch {} });
    prefetchCache.clear();
  }

  async function fetchChunkBlobUrl(chunkText, voiceObj, signal) {
    const resp = await fetch(TTS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: voiceObj.lang, voice: voiceObj.id, text: chunkText }),
      signal
    });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const blob = await resp.blob();
    if (!blob || blob.size < 400) throw new Error("Empty MP3");
    return URL.createObjectURL(blob);
  }

  function prefetchNext(token) {
    const nextIdx = st.chunkIdx + 1;
    if (nextIdx >= st.chunks.length) return;
    const ch = st.chunks[nextIdx];
    const v = ch.voiceOverride || VOICES[st.voiceIdx] || VOICES[0];
    const key = `${nextIdx}:${v.lang}:${v.id}`;
    if (prefetchCache.has(key)) return;
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 7000);
    fetchChunkBlobUrl(ch.text, v, ctrl.signal).then(url => {
      if (token === playToken) prefetchCache.set(key, url);
      else try { URL.revokeObjectURL(url); } catch {}
    }).catch(() => {});
  }

  function handleChunkFinished(token) {
    if (token !== playToken) return;
    if (st.chunkIdx + 1 < st.chunks.length) {
      st.chunkIdx++;
      playCurrentChunk(token);
      return;
    }
    // End of current topic/text
    if (st.queue.length > 0 && st.queueIdx + 1 < st.queue.length) {
      st.queueIdx++;
      const nextItem = st.queue[st.queueIdx];
      if (typeof nextItem.onSelect === "function") { try { nextItem.onSelect(); } catch {} }
      st.title = nextItem.title || st.title;
      st.chunks = splitIntoChunks(nextItem.text, false);
      st.chunkIdx = 0;
      clearPrefetch();
      playCurrentChunk(token);
      return;
    }
    if (st.loop && st.chunks.length > 0) {
      if (st.queue.length > 1) {
        st.queueIdx = 0;
        const first = st.queue[0];
        if (typeof first.onSelect === "function") { try { first.onSelect(); } catch {} }
        st.title = first.title || st.title;
        st.chunks = splitIntoChunks(first.text, false);
      }
      st.chunkIdx = 0;
      playCurrentChunk(token);
      return;
    }
    st.mode = "idle";
    st.playing = false;
    st.paused = false;
    st.statusText = "Completed.";
    const cb = st.legacyOnEnd;
    st.legacyOnEnd = null;
    emit();
    if (typeof cb === "function") { try { cb(); } catch {} }
  }

  audio.addEventListener("ended", () => handleChunkFinished(playToken));

  function speakFallbackChunk(text, v, token) {
    if (token !== playToken) return { ok: false, engine: "aborted", label: v.label };
    if (!origSpeak) return { ok: false, engine: "unavailable", label: v.label };
    try {
      if (origCancel) origCancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = v.bcp || "en-IN";
      u.rate = st.rate || 1.0;
      const vs = window.speechSynthesis.getVoices() || [];
      const m = vs.find(x => (x.lang || "").toLowerCase().startsWith((v.bcp || "en").slice(0, 2)));
      if (m) u.voice = m;
      u.onend = () => handleChunkFinished(token);
      st.mode = "synth";
      st.playing = true;
      st.paused = false;
      st.engine = "device-fallback";
      st.statusText = `Playing ${v.label} (device-fallback)`;
      emit();
      origSpeak(u);
      return { ok: true, engine: "device-fallback", label: v.label };
    } catch {
      return { ok: false, engine: "error", label: v.label };
    }
  }

  async function playCurrentChunk(token) {
    if (token !== playToken) return { ok: false, engine: "aborted" };
    cleanupAudioOnly();
    const ch = st.chunks[st.chunkIdx];
    if (!ch) { handleChunkFinished(token); return { ok: true, engine: "done" }; }

    const v = ch.voiceOverride || VOICES[st.voiceIdx] || VOICES[0];
    const key = `${st.chunkIdx}:${v.lang}:${v.id}`;
    st.mode = "loading";
    st.paused = false;
    const partInfo = st.chunks.length > 1 ? ` [${st.chunkIdx + 1}/${st.chunks.length}]` : "";
    st.statusText = `Loading ${v.label}${partInfo}...`;
    emit();

    const ctrl = new AbortController();
    activeCtrl = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 7500);

    try {
      let url = prefetchCache.get(key);
      if (url) {
        prefetchCache.delete(key);
      } else {
        url = await fetchChunkBlobUrl(ch.text, v, ctrl.signal);
      }
      clearTimeout(timer);
      if (token !== playToken) { try { URL.revokeObjectURL(url); } catch {} return { ok: false, engine: "aborted", label: v.label }; }

      activeUrl = url;
      audio.src = url;
      audio.playbackRate = st.rate;
      audio.loop = false;
      await audio.play();
      if (token !== playToken) { cleanupAudioOnly(); return { ok: false, engine: "aborted", label: v.label }; }

      st.mode = "audio";
      st.playing = true;
      st.paused = false;
      st.engine = "live-neural-tts";
      st.statusText = `Playing ${v.label}${partInfo} (live-neural-tts)`;
      emit();
      prefetchNext(token);
      return { ok: true, engine: "live-neural-tts", label: v.label };
    } catch {
      clearTimeout(timer);
      if (token !== playToken) return { ok: false, engine: "aborted", label: v.label };
      return speakFallbackChunk(ch.text, v, token);
    }
  }

  async function play(opts = {}) {
    const token = ++playToken;
    cleanupAudioOnly();
    clearPrefetch();

    if (typeof opts.voiceIdx === "number") {
      st.voiceIdx = opts.voiceIdx % VOICES.length;
      try { localStorage.setItem("ls_voice_idx", String(st.voiceIdx)); } catch {}
    } else if (opts.lang && opts.voice) {
      const idx = VOICES.findIndex(v => v.lang === opts.lang && v.id === opts.voice);
      if (idx >= 0) {
        st.voiceIdx = idx;
        try { localStorage.setItem("ls_voice_idx", String(st.voiceIdx)); } catch {}
      }
    }

    st.playMode = opts.playMode || (opts.isPodcast ? "podcast" : "topic");
    st.title = opts.title || document.querySelector("h1")?.textContent?.trim() || "Law Studyes Lecture";
    st.queue = [];
    st.queueIdx = 0;
    st.legacyOnEnd = opts.onEnd || null;
    st.chunks = splitIntoChunks(opts.text || "", st.playMode === "podcast");
    st.chunkIdx = 0;
    if (!st.chunks.length) {
      st.mode = "idle"; st.playing = false; st.statusText = "No text to play."; emit();
      return { ok: false, engine: "empty" };
    }
    return playCurrentChunk(token);
  }

  async function playQueue(items = [], startIdx = 0) {
    if (!items.length) return { ok: false, engine: "empty" };
    const token = ++playToken;
    cleanupAudioOnly();
    clearPrefetch();
    st.playMode = "unit";
    st.queue = items;
    st.queueIdx = Math.max(0, Math.min(startIdx, items.length - 1));
    const cur = st.queue[st.queueIdx];
    if (typeof cur.onSelect === "function") { try { cur.onSelect(); } catch {} }
    st.title = cur.title || "Unit Playback";
    st.legacyOnEnd = null;
    st.chunks = splitIntoChunks(cur.text || "", false);
    st.chunkIdx = 0;
    return playCurrentChunk(token);
  }

  async function switchVoice(newIdx, fallbackText, fallbackTitle) {
    st.voiceIdx = Number(newIdx) % VOICES.length;
    try { localStorage.setItem("ls_voice_idx", String(st.voiceIdx)); } catch {}
    clearPrefetch();
    // Re-tag podcast speakers if in podcast mode, or keep exact current chunk index!
    if (st.chunks.length > 0 && (st.playing || st.paused || st.mode === "loading")) {
      const token = ++playToken;
      if (st.playMode === "podcast") {
        const base = VOICES[st.voiceIdx];
        const fem = VOICES.find(v => v.lang === base.lang && v.id === "prof_female") || VOICES[0];
        const mal = VOICES.find(v => v.lang === base.lang && v.id === "prof_male") || VOICES[1];
        st.chunks.forEach((c, i) => { c.voiceOverride = (i % 2 === 0) ? mal : fem; });
      }
      st.statusText = `Switching to ${VOICES[st.voiceIdx].label}...`;
      emit();
      return playCurrentChunk(token);
    }
    // Idle state: keep voice selected without auto-starting playback
    st.statusText = `Voice set to ${VOICES[st.voiceIdx].label}.`;
    emit();
    return { ok: true, engine: "selected" };
  }

  function pause() {
    if (st.mode === "audio" && audio.src) { audio.pause(); st.paused = true; st.statusText = "Paused."; emit(); return true; }
    if (st.mode === "synth" && origPause) { origPause(); st.paused = true; st.statusText = "Paused."; emit(); return true; }
    return false;
  }

  function resume() {
    const vLabel = VOICES[st.voiceIdx]?.label || "Neural";
    if (st.mode === "audio" && audio.src) {
      audio.play().catch(() => {}); st.paused = false; st.statusText = `Playing ${vLabel} (resumed)`; emit(); return true;
    }
    if (st.mode === "synth" && origResume) {
      origResume(); st.paused = false; st.statusText = `Playing ${vLabel} (resumed)`; emit(); return true;
    }
    return false;
  }

  function togglePlayPause(fallbackText, fallbackTitle) {
    if (st.playing && !st.paused) return pause();
    if (st.paused) return resume();
    if (st.chunks.length > 0) {
      const token = ++playToken;
      playCurrentChunk(token);
      return true;
    }
    if (fallbackText) {
      play({ text: fallbackText, title: fallbackTitle });
      return true;
    }
    return false;
  }

  function stop() {
    playToken++;
    cleanupAudioOnly();
    clearPrefetch();
    st.mode = "idle";
    st.playing = false;
    st.paused = false;
    st.legacyOnEnd = null;
    st.statusText = "Stopped.";
    emit();
  }

  function setRate(r) { st.rate = r; audio.playbackRate = r; emit(); }
  function setLoop(on) { st.loop = !!on; emit(); }
  function getState() {
    return {
      ...st,
      voice: VOICES[st.voiceIdx] || VOICES[0]
    };
  }
  function onStateChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  // Intercept legacy window.speechSynthesis.speak() so "Play Unit" and legacy buttons ALWAYS use your selected Neural voice!
  if (window.speechSynthesis && origSpeak) {
    window.speechSynthesis.speak = function (utter) {
      try {
        const txt = utter && utter.text ? String(utter.text).trim() : "";
        if (!txt) return;
        const title = document.querySelector("h1")?.textContent?.trim() || st.title || "Law Studyes Lecture";
        play({
          text: txt,
          title,
          playMode: "unit",
          onEnd: () => { if (utter && typeof utter.onend === "function") utter.onend(new Event("end")); }
        });
      } catch {
        origSpeak(utter);
      }
    };
  }

  window.IndicLecturePlayer = {
    VOICES, play, playQueue, switchVoice, pause, resume, togglePlayPause,
    stop, setRate, setLoop, getState, onStateChange, audio
  };
})();
