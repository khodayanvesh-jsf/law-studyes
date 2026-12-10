const PRIMARY = "https://script.google.com/macros/s/AKfycbzu-FFk-THjB-hDmtFRTlXswpCnIDhUW_ENA6nze4hL8gGshxWQLw3VdLTsUEJXxOg8/exec";
const FALLBACK = "https://script.google.com/macros/s/AKfycby_IsKA5aN_1YI6lYxGe82xmwfYhmTWs0ekzru0C4VPjdohd2UAvQPTvyDF3L7uxhVs/exec";
const cache = new Map();
const TTL_MS = 10 * 60 * 1000;

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const isGet = req.method === "GET";
  if (isGet && cache.has(qs)) {
    const hit = cache.get(qs);
    if (Date.now() - hit.t < TTL_MS) {
      res.setHeader("Content-Type", "application/json");
      return res.status(200).send(hit.body);
    }
    cache.delete(qs);
  }

  try {
    const opts = { method: req.method, redirect: "follow" };
    if (req.method === "POST") {
      opts.headers = { "Content-Type": "text/plain;charset=utf-8" };
      opts.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    }
    let r = await fetch(PRIMARY + qs, opts);
    let txt = await r.text();
    if (isGet && (!r.ok || txt.includes('"found":false') || txt.includes('"ok":false'))) {
      const r2 = await fetch(FALLBACK + qs, opts);
      const txt2 = await r2.text();
      if (r2.ok && (txt2.includes('"ok":true') || txt2.includes('"found":true'))) { r = r2; txt = txt2; }
    }
    if (isGet && r.ok && (txt.includes('"ok":true') || txt.includes('"found":true'))) {
      cache.set(qs, { t: Date.now(), body: txt });
    }
    res.setHeader("Content-Type", r.headers.get("content-type") || "application/json");
    return res.status(r.status).send(txt);
  } catch (e) {
    return res.status(502).json({ ok: false, error: String(e) });
  }
};