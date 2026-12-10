(() => {
  if (window.LawStudyesOfflineVault) return;
  const DB_NAME = "LawStudyesOfflineClassesV1";
  const STORE = "audio_classes";

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
        if (!db.objectStoreNames.contains("qa_sheets")) db.createObjectStore("qa_sheets", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveClass(rec) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({
        subject: "General Law",
        unit: "Unit 1",
        resumeSec: 0,
        completed: false,
        bookmarks: [],
        ...rec,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function updateProgress(id, patch) {
    const cur = await getClass(id);
    if (!cur) return false;
    return saveClass({ ...cur, ...patch });
  }

  async function getClass(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function listClasses() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteClass(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  let auroraEl = null, auroraAudio = null, auroraUrl = null, animId = null, lastSaveTs = 0;

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function closeAuroraPlayer() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (auroraAudio) { try { auroraAudio.pause(); } catch {} auroraAudio = null; }
    if (auroraUrl) { try { URL.revokeObjectURL(auroraUrl); } catch {} auroraUrl = null; }
    if (auroraEl) { auroraEl.remove(); auroraEl = null; }
  }

  function openAuroraPlayer(rec, onUpdated) {
    closeAuroraPlayer();
    if (window.IndicLecturePlayer) window.IndicLecturePlayer.stop();

    const bookmarks = Array.isArray(rec.bookmarks) ? [...rec.bookmarks] : [];
    auroraUrl = URL.createObjectURL(rec.audioBlob);
    auroraAudio = new Audio(auroraUrl);
    auroraAudio.preload = "auto";

    const cleanSub = [rec.subject || "Law Studyes", rec.unit || "Unit 1", (rec.lang || "EN").toUpperCase()].join(" \u00B7 ");

    auroraEl = document.createElement("div");
    auroraEl.id = "lsAuroraPlayer";
    auroraEl.style.cssText = "position:fixed;inset:0;z-index:99999;background:#05060A;color:#F5F7FA;display:flex;flex-direction:column;font-family:system-ui,-apple-system,sans-serif;";
    auroraEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid rgba(255,255,255,0.08);">
        <button id="lsAuBack" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;padding:4px 8px;">\u2190</button>
        <div style="flex:1;min-width:0;padding:0 10px;">
          <div id="lsAuTitle" style="font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
          <div id="lsAuSub" style="font-size:11.5px;color:#9CA3AF;margin-top:2px;"></div>
        </div>
        <button id="lsAuScriptBtn" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:11.5px;font-weight:600;padding:6px 11px;border-radius:999px;cursor:pointer;">Notes</button>
      </div>

      <div style="flex:1;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;">
        <canvas id="lsAuCanvas" style="width:100%;height:260px;display:block;"></canvas>
        <div id="lsAuBmBar" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:0 16px;max-width:520px;"></div>
        <div id="lsAuScriptBox" style="display:none;position:absolute;inset:14px;background:rgba(12,14,22,0.96);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:16px;overflow-y:auto;font-size:13.5px;line-height:1.65;color:#E5E7EB;white-space:pre-wrap;"></div>
      </div>

      <div style="padding:14px 22px 28px;">
        <div style="display:flex;justify-content:center;gap:14px;align-items:center;margin-bottom:18px;">
          <button id="lsAuSpeed" style="background:none;border:1px solid rgba(255,255,255,0.22);color:#fff;font-size:12.5px;font-weight:700;padding:5px 12px;border-radius:999px;cursor:pointer;">1X</button>
          <button id="lsAuBmBtn" style="background:rgba(129,140,248,0.18);border:1px solid rgba(129,140,248,0.45);color:#C7D2FE;font-size:11.5px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer;">+ Bookmark Point</button>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
          <span id="lsAuCur" style="font-size:12px;color:#9CA3AF;min-width:36px;">0:00</span>
          <input id="lsAuSeek" type="range" min="0" max="100" value="0" style="flex:1;accent-color:#818CF8;cursor:pointer;" />
          <span id="lsAuDur" style="font-size:12px;color:#9CA3AF;min-width:36px;text-align:right;">0:00</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:center;gap:34px;">
          <button id="lsAuBack10" style="width:46px;height:46px;border-radius:50%;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#fff;font-size:12px;font-weight:700;cursor:pointer;">-10s</button>
          <button id="lsAuPlay" style="width:68px;height:68px;border-radius:50%;border:none;background:linear-gradient(135deg,#6366F1,#A855F7);color:#fff;font-size:24px;font-weight:700;cursor:pointer;box-shadow:0 0 28px rgba(129,140,248,0.45);">\u25B6</button>
          <button id="lsAuFwd10" style="width:46px;height:46px;border-radius:50%;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#fff;font-size:12px;font-weight:700;cursor:pointer;">+10s</button>
        </div>
      </div>
    `;
    document.body.appendChild(auroraEl);

    auroraEl.querySelector("#lsAuTitle").textContent = rec.title;
    auroraEl.querySelector("#lsAuSub").textContent = cleanSub;

    const canvas = auroraEl.querySelector("#lsAuCanvas");
    const ctx = canvas.getContext("2d");
    const playBtn = auroraEl.querySelector("#lsAuPlay");
    const seekEl = auroraEl.querySelector("#lsAuSeek");
    const curEl = auroraEl.querySelector("#lsAuCur");
    const durEl = auroraEl.querySelector("#lsAuDur");
    const speedBtn = auroraEl.querySelector("#lsAuSpeed");
    const scriptBox = auroraEl.querySelector("#lsAuScriptBox");
    const bmBar = auroraEl.querySelector("#lsAuBmBar");
    scriptBox.textContent = rec.script || "";

    function renderBookmarks() {
      bmBar.innerHTML = "";
      bookmarks.forEach((sec) => {
        const chip = document.createElement("button");
        chip.textContent = "\u2605 " + fmtTime(sec);
        chip.style.cssText = "background:rgba(99,102,241,0.22);border:1px solid rgba(165,180,252,0.4);color:#E0E7FF;font-size:11px;padding:3px 9px;border-radius:999px;cursor:pointer;";
        chip.onclick = () => { if (auroraAudio) { auroraAudio.currentTime = sec; auroraAudio.play().catch(() => {}); } };
        bmBar.appendChild(chip);
      });
    }
    renderBookmarks();

    let phase = 0;
    function drawWave() {
      const w = canvas.width = canvas.clientWidth || 360;
      const h = canvas.height = canvas.clientHeight || 260;
      ctx.clearRect(0, 0, w, h);
      const active = auroraAudio && !auroraAudio.paused;
      phase += active ? 0.055 : 0.012;
      const ampBase = active ? 46 : 8;
      const waves = [
        { color: "rgba(96,165,250,0.65)", freq: 0.014, mul: 1.0, off: 0 },
        { color: "rgba(167,139,250,0.55)", freq: 0.019, mul: 0.78, off: 1.6 },
        { color: "rgba(232,121,249,0.45)", freq: 0.025, mul: 0.55, off: 3.1 }
      ];
      waves.forEach(wv => {
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        for (let x = 0; x <= w; x += 4) {
          const env = Math.sin((x / w) * Math.PI);
          const y = h / 2 + Math.sin(x * wv.freq + phase + wv.off) * ampBase * wv.mul * env * (0.65 + 0.35 * Math.sin(phase * 1.7 + x * 0.008));
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, h / 2 - 50, 0, h / 2 + 80);
        grad.addColorStop(0, wv.color);
        grad.addColorStop(1, "rgba(5,6,10,0)");
        ctx.fillStyle = grad;
        ctx.fill();
      });
      animId = requestAnimationFrame(drawWave);
    }
    drawWave();

    auroraAudio.onloadedmetadata = () => {
      durEl.textContent = fmtTime(auroraAudio.duration);
      if (rec.resumeSec && rec.resumeSec > 3 && rec.resumeSec < (auroraAudio.duration - 5)) {
        auroraAudio.currentTime = rec.resumeSec;
      }
    };
    auroraAudio.ontimeupdate = () => {
      curEl.textContent = fmtTime(auroraAudio.currentTime);
      if (auroraAudio.duration) seekEl.value = String((auroraAudio.currentTime / auroraAudio.duration) * 100);
      const now = Date.now();
      if (now - lastSaveTs > 3500 && auroraAudio.duration) {
        lastSaveTs = now;
        const done = (auroraAudio.currentTime / auroraAudio.duration) >= 0.85;
        updateProgress(rec.id, { resumeSec: Math.floor(auroraAudio.currentTime), completed: rec.completed || done }).catch(() => {});
      }
    };
    auroraAudio.onplay = () => { playBtn.textContent = "\u23F8"; };
    auroraAudio.onpause = () => {
      playBtn.textContent = "\u25B6";
      if (auroraAudio) updateProgress(rec.id, { resumeSec: Math.floor(auroraAudio.currentTime) }).catch(() => {});
    };
    auroraAudio.onended = () => {
      playBtn.textContent = "\u25B6";
      updateProgress(rec.id, { resumeSec: 0, completed: true }).then(() => { if (onUpdated) onUpdated(); }).catch(() => {});
    };

    playBtn.onclick = () => { if (auroraAudio.paused) auroraAudio.play(); else auroraAudio.pause(); };
    seekEl.oninput = () => { if (auroraAudio.duration) auroraAudio.currentTime = (Number(seekEl.value) / 100) * auroraAudio.duration; };
    auroraEl.querySelector("#lsAuBack10").onclick = () => { auroraAudio.currentTime = Math.max(0, auroraAudio.currentTime - 10); };
    auroraEl.querySelector("#lsAuFwd10").onclick = () => { auroraAudio.currentTime = Math.min(auroraAudio.duration || 9999, auroraAudio.currentTime + 10); };
    const spds = [1, 1.25, 1.5, 2, 0.75];
    let si = 0;
    speedBtn.onclick = () => { si = (si + 1) % spds.length; auroraAudio.playbackRate = spds[si]; speedBtn.textContent = spds[si] + "X"; };
    auroraEl.querySelector("#lsAuScriptBtn").onclick = () => { scriptBox.style.display = scriptBox.style.display === "none" ? "block" : "none"; };
    auroraEl.querySelector("#lsAuBmBtn").onclick = () => {
      const sec = Math.floor(auroraAudio.currentTime || 0);
      if (!bookmarks.includes(sec)) {
        bookmarks.push(sec);
        bookmarks.sort((a, b) => a - b);
        renderBookmarks();
        updateProgress(rec.id, { bookmarks }).catch(() => {});
      }
    };
    auroraEl.querySelector("#lsAuBack").onclick = () => {
      if (auroraAudio) updateProgress(rec.id, { resumeSec: Math.floor(auroraAudio.currentTime || 0) }).then(() => { if (onUpdated) onUpdated(); }).catch(() => {});
      closeAuroraPlayer();
    };

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: rec.title, artist: rec.subject || "Law Studyes", album: rec.unit || "LL.B. Audio Class" });
        navigator.mediaSession.setActionHandler("play", () => auroraAudio && auroraAudio.play());
        navigator.mediaSession.setActionHandler("pause", () => auroraAudio && auroraAudio.pause());
        navigator.mediaSession.setActionHandler("seekbackward", () => { if (auroraAudio) auroraAudio.currentTime = Math.max(0, auroraAudio.currentTime - 10); });
        navigator.mediaSession.setActionHandler("seekforward", () => { if (auroraAudio) auroraAudio.currentTime = Math.min(auroraAudio.duration || 9999, auroraAudio.currentTime + 10); });
      } catch {}
    }

    auroraAudio.play().catch(() => {});
  }


  async function saveQA(rec) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("qa_sheets", "readwrite");
      tx.objectStore("qa_sheets").put({ ...rec, updatedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function listQA() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("qa_sheets", "readonly");
      const req = tx.objectStore("qa_sheets").getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteQA(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("qa_sheets", "readwrite");
      tx.objectStore("qa_sheets").delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function buildA4Html(rec) {
    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const dt = new Date(rec.updatedAt || Date.now()).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(rec.title)}</title><style>
@page { size: A4; margin: 18mm; }
body { font-family: Georgia, "Noto Sans Telugu", "Noto Sans Devanagari", serif; color: #1F1B18; line-height: 1.65; max-width: 780px; margin: 0 auto; padding: 20px; }
.hdr { border-bottom: 2px solid #7B1E2B; padding-bottom: 10px; margin-bottom: 16px; }
.brand { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #7B1E2B; font-weight: 700; }
h1 { font-size: 20px; margin: 4px 0; color: #1F1B18; }
.meta { font-size: 12px; color: #5F554E; }
.qbox { background: #FBF7F2; border-left: 4px solid #7B1E2B; padding: 10px 14px; margin: 14px 0; font-size: 13.5px; }
.ans { white-space: pre-wrap; font-size: 14px; }
.ftr { margin-top: 24px; padding-top: 8px; border-top: 1px solid #E5D5C5; font-size: 11px; color: #78716C; text-align: center; }
</style></head><body>
<div class="hdr"><div class="brand">Law Studyes \u00B7 3-Year LL.B. Professor Q&amp;A Sheet (A4)</div><h1>${esc(rec.title)}</h1><div class="meta">${esc(rec.subject || "Law Studyes")} \u00B7 ${esc(rec.unit || "Unit 1")} \u00B7 ${esc((rec.lang || "EN").toUpperCase())} \u00B7 ${dt}</div></div>
${rec.question ? `<div class="qbox"><strong>Question(s):</strong><br>${esc(rec.question)}</div>` : ""}
<div class="ans">${esc(rec.answer)}</div>
<div class="ftr">Generated with Law Studyes AI Professor \u00B7 Ready for A4 Print &amp; Exam Revision</div>
</body></html>`;
  }

  async function exportQASheet(rec, action = "print") {
    const html = buildA4Html(rec);
    const safeName = (rec.title || "LawStudyes-QA").replace(/[^a-z0-9]+/gi, "_").slice(0, 48) + ".html";
    // Native Android Capacitor Filesystem + Share fallback (prevents WebView "Save cancelled")
    const cap = window.Capacitor && window.Capacitor.Plugins;
    if (cap && cap.Filesystem && cap.Share) {
      try {
        const res = await cap.Filesystem.writeFile({ path: safeName, data: html, directory: "CACHE", encoding: "utf8" });
        await cap.Share.share({ title: rec.title, text: "Law Studyes A4 Q&A Sheet", url: res.uri, dialogTitle: "Save or Print A4 Q&A Sheet" });
        return true;
      } catch {}
    }
    if (action === "download") {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(u); }, 800);
      return true;
    }
    const w = window.open("", "_blank");
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 350);
      return true;
    }
    return exportQASheet(rec, "download");
  }

  window.LawStudyesOfflineVault = { saveClass, updateProgress, getClass, listClasses, deleteClass, openAuroraPlayer, closeAuroraPlayer, saveQA, listQA, deleteQA, exportQASheet };
})();
