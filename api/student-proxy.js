const TARGET = "https://script.google.com/macros/s/AKfycby_IsKA5aN_1YI6lYxGe82xmwfYhmTWs0ekzru0C4VPjdohd2UAvQPTvyDF3L7uxhVs/exec";

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const opts = { method: req.method, redirect: "follow" };
    if (req.method === "POST") {
      opts.headers = { "Content-Type": "text/plain;charset=utf-8" };
      opts.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    }
    const r = await fetch(TARGET + qs, opts);
    const txt = await r.text();
    res.setHeader("Content-Type", r.headers.get("content-type") || "application/json");
    return res.status(r.status).send(txt);
  } catch (e) {
    return res.status(502).json({ ok: false, error: String(e) });
  }
};