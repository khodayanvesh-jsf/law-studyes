import argparse, asyncio, json, os, re
from pathlib import Path
import edge_tts

VOICES = {
    ("en", "prof_female"): "en-IN-NeerjaNeural",
    ("en", "prof_male"):   "en-IN-PrabhatNeural",
    ("te", "prof_female"): "te-IN-ShrutiNeural",
    ("te", "prof_male"):   "te-IN-MohanNeural",
    ("hi", "prof_female"): "hi-IN-SwaraNeural",
    ("hi", "prof_male"):   "hi-IN-MadhurNeural",
}
RELEASE_BASE = "https://github.com/khodayanvesh-jsf/law-studyes/releases/download/audio-v1"

def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60] or "topic"

def clean_text(raw):
    t = re.sub(r"<[^>]+>", " ", str(raw or ""))
    t = re.sub(r"[#*`>|_\[\]]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()

def extract_topics(node, lang, out):
    if isinstance(node, list):
        for item in node:
            extract_topics(item, lang, out)
    elif isinstance(node, dict):
        title = node.get("title") or node.get("name") or node.get("topic")
        keys = [f"html_{lang}", f"content_{lang}", f"text_{lang}", lang, "html", "content_html", "content", "markdown", "body", "text", "notes", "en"]
        body = next((node[k] for k in keys if isinstance(node.get(k), str) and len(node[k]) > 80), None)
        if not body:
            strs = [v for k, v in node.items() if isinstance(v, str) and len(v) > 120 and k not in ("url","link","href","id","slug","title")]
            body = max(strs, key=len) if strs else None
        if title and body:
            tid = str(node.get("id") or node.get("slug") or slugify(title))
            out.append((tid, str(title), clean_text(body)))
        for v in node.values():
            if isinstance(v, (list, dict)):
                extract_topics(v, lang, out)

def make_lecture_script(title, text, lang):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    snippet = text[:2200]
    if api_key:
        import requests
        lang_name = {"en": "Indian English", "te": "Telugu", "hi": "Hindi"}.get(lang, "Indian English")
        prompt = (
            f"Turn these LL.B. notes on '{title}' into a 90-second spoken Professor study lecture in {lang_name}. "
            "Use natural classroom phrasing, explain the core legal rule simply, highlight 1 landmark case or section, "
            "and end with a 1-sentence exam memory tip. Plain spoken text only, no bullets or markdown.\n\n" + snippet
        )
        r = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}",
            json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=45
        )
        if r.ok:
            return r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    return f"Welcome to today's Law Studyes lecture on {title}. Let us understand the key exam points clearly. {snippet[:1400]} Revise these core principles and landmark cases before your exam."

async def synth_all(topics, lang, voice_key, rate):
    voice = VOICES[(lang, voice_key)]
    out_dir = Path("audio_releases")
    out_dir.mkdir(exist_ok=True)
    idx_path = Path("www/audio-index.json")
    index = json.loads(idx_path.read_text(encoding="utf-8")) if idx_path.exists() else {}

    for tid, title, body in topics:
        fname = f"{tid}_{lang}_{voice_key}.mp3"
        out_file = out_dir / fname
        if not out_file.exists() or out_file.stat().st_size < 1000:
            script = make_lecture_script(title, body, lang)
            await edge_tts.Communicate(script, voice=voice, rate=rate).save(str(out_file))
            print(f"Saved audio_releases/{fname} ({voice})")
        else:
            print(f"Skipped existing audio_releases/{fname}")
        index.setdefault(tid, {}).setdefault(lang, {})[voice_key] = f"{RELEASE_BASE}/{fname}"
        idx_path.write_text(json.dumps(index, indent=2), encoding="utf-8")

    idx_path.write_text(json.dumps(index, indent=2), encoding="utf-8")
    print("Updated www/audio-index.json")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="en", choices=["en", "te", "hi"])
    ap.add_argument("--voice", default="prof_female", choices=["prof_female", "prof_male"])
    ap.add_argument("--rate", default="-2%")
    ap.add_argument("--limit", type=int, default=2)
    args = ap.parse_args()

    db = json.load(open("www/nyayasaral_db.json", encoding="utf-8"))
    topics = []
    extract_topics(db, args.lang, topics)
    topics = topics[:args.limit]
    print(f"Generating {len(topics)} lectures ({args.lang} / {args.voice})...")
    asyncio.run(synth_all(topics, args.lang, args.voice, args.rate))

if __name__ == "__main__":
    main()