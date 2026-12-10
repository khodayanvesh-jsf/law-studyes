window.IndicLecturePlayer = (() => {
  const CACHE_NAME = "lawstudyes-audio-v2";
  const audio = new Audio();
  let index = null, sleepId = null, isPlaying = false, lastOpts = null, ctrl = null;

  const VOICES = [
    { id: "prof_female", lang: "en", label: "Indian Female (Neerja - Clear)" },
    { id: "prof_male",   lang: "en", label: "Indian Male (Prabhat - Professor)" },
    { id: "prof_female", lang: "te", label: "Telugu Female (Shruti - Clear)" },
    { id: "prof_male",   lang: "te", label: "Telugu Male (Mohan - Professor)" },
    { id: "prof_female", lang: "hi", label: "Hindi Female (Swara - Clear)" },
    { id: "prof_male",   lang: "hi", label: "Hindi Male (Madhur - Professor)" }
  ];

  async function loadIndex() {
    if (index) return index;
    try {
      const r = await fetch("./audio-index.json", { cache: "no-cache" });
      index = r.ok ? await r.json() : {};
    } catch { index = {}; }
    return index;
  }

  async function resolveCachedUrl(url) {
    if (!("caches" in window)) return url;
    const cache = await caches.open(CACHE_NAME);
    let res = await cache.match(url);
    if (!res) {
      res = await fetch(url);
      if (res.ok) cache.put(url, res.clone());
    }
    return URL.createObjectURL(await res.blob());
  }

  function speakFallback(text, lang, voiceId, rate) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const loc = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-IN";
    u.lang = loc;
    u.rate = rate || 1.0;
    u.pitch = voiceId === "prof_male" ? 0.85 : 1.08;
    const vs = window.speechSynthesis.getVoices();
    const match = vs.find(v => v.lang.toLowerCase() === loc.toLowerCase()) || vs.find(v => v.lang.toLowerCase().startsWith(lang));
    if (match) u.voice = match;
    u.onend = () => { isPlaying = false; };
    window.speechSynthesis.speak(u);
  }

  async function play(opts) {
    stop();
    lastOpts = { ...opts };
    isPlaying = true;
    ctrl = new AbortController();
    const myCtrl = ctrl;
    const { topicId, lang = "en", voice = "prof_female", rate = 1.0, loop = false, fallbackText = "" } = opts;

    const idx = await loadIndex();
    const url = idx?.[topicId]?.[lang]?.[voice];
    if (url) {
      try {
        audio.src = await resolveCachedUrl(url);
        audio.playbackRate = rate;
        audio.loop = !!loop;
        audio.onended = () => { if (!audio.loop) isPlaying = false; };
        await audio.play();
        return { engine: "indic-neural-mp3", url };
      } catch {}
    }

    if (fallbackText && !myCtrl.signal.aborted) {
      try {
        const r = await fetch("https://law-studyes.vercel.app/api/tts", {
          method: "POST", signal: myCtrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang, voice, text: fallbackText.slice(0, 700) })
        });
        if (r.ok && !myCtrl.signal.aborted) {
          const blob = await r.blob();
          if (!myCtrl.signal.aborted) {
            audio.src = URL.createObjectURL(blob);
            audio.playbackRate = rate;
            audio.loop = !!loop;
            audio.onended = () => { if (!audio.loop) isPlaying = false; };
            await audio.play();
            return { engine: "live-neural-tts" };
          }
        }
      } catch (e) {
        if (e.name === "AbortError") return { engine: "aborted" };
      }
      if (!myCtrl.signal.aborted) speakFallback(fallbackText, lang, voice, rate);
    }
    return { engine: "device-fallback" };
  }

  function stop() {
    if (ctrl) { try { ctrl.abort(); } catch {} ctrl = null; }
    isPlaying = false;
    audio.pause();
    audio.removeAttribute("src");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function setSpeed(rate) { audio.playbackRate = Number(rate) || 1.0; }
  function setLoop(flag) { audio.loop = !!flag; }
  function setSleepTimer(minutes) {
    clearTimeout(sleepId);
    if (minutes > 0) sleepId = setTimeout(stop, minutes * 60 * 1000);
  }

  return { VOICES, play, stop, setSpeed, setLoop, setSleepTimer, audio, get active() { return isPlaying; }, get lastOpts() { return lastOpts; } };
})();