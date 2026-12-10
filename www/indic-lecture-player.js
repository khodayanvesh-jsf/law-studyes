window.IndicLecturePlayer = (() => {
  const CACHE_NAME = "lawstudyes-audio-v1";
  const audio = new Audio();
  let index = null, sleepId = null;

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

  function speakFallback(text, lang, rate) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const loc = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-IN";
    u.lang = loc;
    u.rate = rate || 0.98;
    const vs = window.speechSynthesis.getVoices();
    const match = vs.find(v => v.lang.toLowerCase() === loc.toLowerCase()) || vs.find(v => v.lang.toLowerCase().startsWith(lang));
    if (match) u.voice = match; // Set voice AFTER lang so browser/Android keeps selection
    window.speechSynthesis.speak(u);
  }

  async function play({ topicId, lang = "en", voice = "prof_female", rate = 0.98, loop = false, fallbackText = "" }) {
    stop();
    const idx = await loadIndex();
    const url = idx?.[topicId]?.[lang]?.[voice];
    if (url) {
      audio.src = await resolveCachedUrl(url);
      audio.playbackRate = rate;
      audio.loop = !!loop;
      await audio.play();
      return { engine: "indic-neural-mp3", url };
    }
    if (fallbackText) speakFallback(fallbackText, lang, rate);
    return { engine: "device-fallback" };
  }

  function stop() {
    audio.pause();
    audio.currentTime = 0;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function setSpeed(rate) { audio.playbackRate = Number(rate) || 0.98; }
  function setLoop(flag) { audio.loop = !!flag; }
  function setSleepTimer(minutes) {
    clearTimeout(sleepId);
    if (minutes > 0) sleepId = setTimeout(stop, minutes * 60 * 1000);
  }

  return { VOICES, play, pause: () => audio.pause(), resume: () => audio.play(), stop, setSpeed, setLoop, setSleepTimer, audio };
})();