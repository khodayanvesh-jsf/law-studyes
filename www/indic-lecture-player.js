(() => {
  const VOICES = [
    { id: "prof_female", lang: "en", label: "Indian Female (Neerja)", bcp: "en-IN" },
    { id: "prof_male",   lang: "en", label: "Indian Male (Prabhat)",  bcp: "en-IN" },
    { id: "prof_female", lang: "te", label: "Telugu Female (Shruti)", bcp: "te-IN" },
    { id: "prof_male",   lang: "te", label: "Telugu Male (Mohan)",    bcp: "te-IN" },
    { id: "prof_female", lang: "hi", label: "Hindi Female (Swara)",   bcp: "hi-IN" },
    { id: "prof_male",   lang: "hi", label: "Hindi Male (Madhur)",    bcp: "hi-IN" }
  ];

  const audio = new Audio();
  audio.preload = "auto";
  let playToken = 0, activeCtrl = null, activeUrl = null;
  let state = { mode: "idle", playing: false, paused: false, rate: 1.0, loop: false, lastOpts: null };

  audio.addEventListener("ended", () => {
    if (!state.loop) { state.playing = false; state.paused = false; state.mode = "idle"; }
  });

  function cleanupMedia() {
    if (activeCtrl) { try { activeCtrl.abort(); } catch {} activeCtrl = null; }
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch {}
    if (activeUrl) { try { URL.revokeObjectURL(activeUrl); } catch {} activeUrl = null; }
    try { window.speechSynthesis?.cancel(); } catch {}
  }

  function speakFallback(text, bcp, rate, token, label) {
    if (token !== playToken) return { ok: false, engine: "aborted", label };
    const synth = window.speechSynthesis;
    if (!synth) return { ok: false, engine: "unavailable", label };
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text || "").slice(0, 600));
      u.lang = bcp || "en-IN";
      u.rate = rate || 1.0;
      const vs = synth.getVoices() || [];
      const match = vs.find(v => (v.lang || "").toLowerCase().startsWith((bcp || "en").slice(0, 2)));
      if (match) u.voice = match;
      u.onend = () => {
        if (token !== playToken) return;
        if (state.loop && state.lastOpts) play(state.lastOpts);
        else { state.playing = false; state.paused = false; state.mode = "idle"; }
      };
      state.mode = "synth";
      state.playing = true;
      state.paused = false;
      synth.speak(u);
      return { ok: true, engine: "device-fallback", label };
    } catch {
      return { ok: false, engine: "error", label };
    }
  }

  async function play(opts = {}) {
    const token = ++playToken;
    cleanupMedia();
    state.lastOpts = { ...opts };
    state.playing = false;
    state.paused = false;
    state.mode = "loading";

    const v = VOICES.find(x => x.lang === opts.lang && x.id === opts.voice) || VOICES[0];
    const clean = String(opts.text || "").replace(/\s+/g, " ").trim().slice(0, 450);
    if (!clean) { state.mode = "idle"; return { ok: false, engine: "empty", label: v.label }; }

    const ctrl = new AbortController();
    activeCtrl = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 7000);

    try {
      const resp = await fetch("https://law-studyes.vercel.app/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: v.lang, voice: v.id, text: clean }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (token !== playToken) return { ok: false, engine: "aborted", label: v.label };
      if (!resp.ok) throw new Error("HTTP " + resp.status);

      const blob = await resp.blob();
      if (token !== playToken) return { ok: false, engine: "aborted", label: v.label };
      if (!blob || blob.size < 400) throw new Error("Empty MP3");

      activeUrl = URL.createObjectURL(blob);
      audio.src = activeUrl;
      audio.playbackRate = state.rate;
      audio.loop = state.loop;
      await audio.play();
      if (token !== playToken) { cleanupMedia(); return { ok: false, engine: "aborted", label: v.label }; }

      state.mode = "audio";
      state.playing = true;
      state.paused = false;
      return { ok: true, engine: "live-neural-tts", label: v.label };
    } catch {
      clearTimeout(timer);
      if (token !== playToken) return { ok: false, engine: "aborted", label: v.label };
      return speakFallback(clean, v.bcp, state.rate, token, v.label);
    }
  }

  function pause() {
    if (state.mode === "audio" && audio.src) { audio.pause(); state.paused = true; return true; }
    if (state.mode === "synth" && window.speechSynthesis) { window.speechSynthesis.pause(); state.paused = true; return true; }
    return false;
  }

  function resume() {
    if (state.mode === "audio" && audio.src) { audio.play().catch(() => {}); state.paused = false; return true; }
    if (state.mode === "synth" && window.speechSynthesis) { window.speechSynthesis.resume(); state.paused = false; return true; }
    return false;
  }

  function stop() {
    playToken++;
    cleanupMedia();
    state.mode = "idle";
    state.playing = false;
    state.paused = false;
  }

  function setRate(r) { state.rate = r; audio.playbackRate = r; }
  function setLoop(on) { state.loop = !!on; audio.loop = !!on; }
  function getState() { return { ...state }; }

  window.IndicLecturePlayer = { VOICES, play, pause, resume, stop, setRate, setLoop, getState, audio };
})();
