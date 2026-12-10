"""
Extract all 7 NyayaSaral study features into a compact offline JSON file:
  www/nyayasaral_extras.json

Modules extracted from https://nyayasaral.com:
  1. mcqs            - Subject/topic MCQ practice sets (questions, options, ans, exp)
  2. caseLaws        - Landmark case law summaries (title, subject, citation, facts, issues, held, ratio)
  3. qa              - Exam-style Questions & Answers (Part A / Part B model answers)
  4. importantQs     - Unit-wise Important Exam Questions
  5. previousPapers  - Osmania University Previous Year Question Papers
  6. legalMaxims     - Legal Maxims & Latin Terms (category, maxim, meaning)
  7. glossary        - Bilingual (EN/TE) Legal Glossary
"""

import argparse
import concurrent.futures
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_URL = "https://nyayasaral.com"
OUT_PATH = Path("www/nyayasaral_extras.json")

SESSION = requests.Session()
SESSION.headers.update({
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LawStudyes-Sync/3.2.8",
    "Accept-Language": "en-IN,en;q=0.9,te;q=0.8",
})
_retry = Retry(total=3, backoff_factor=0.6, status_forcelist=(429, 500, 502, 503, 504))
_adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16, max_retries=_retry)
SESSION.mount("https://", _adapter)
SESSION.mount("http://", _adapter)


def clean_ws(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def fetch_soup(url: str, timeout: int = 22):
    try:
        r = SESSION.get(url, timeout=timeout)
        if r.status_code != 200:
            return None
        r.encoding = r.apparent_encoding or "utf-8"
        return BeautifulSoup(r.text, "html.parser")
    except Exception:
        return None


def main_node(soup: BeautifulSoup):
    if not soup:
        return None
    return soup.find("main") or soup.find("article") or soup.body or soup


def extract_breadcrumb_meta(soup: BeautifulSoup, url: str) -> dict:
    subject = ""
    unit = ""
    nav = soup.find("nav", attrs={"aria-label": re.compile(r"bread", re.I)}) or soup.find(class_=re.compile(r"bread", re.I))
    crumbs = []
    if nav:
        for el in nav.find_all(["a", "span", "li"]):
            t = clean_ws(el.get_text(" ", strip=True))
            if t and t not in crumbs and t not in ("Home", "›", "/", "3-Year LL.B.", "MCQs", "Case Laws", "Glossary", "Q&A"):
                crumbs.append(t)
    for c in crumbs:
        if re.match(r"^Unit\s*\d+", c, re.I):
            unit = c
        elif not subject and not re.search(r"MCQs|Important Questions|Previous", c, re.I):
            subject = c

    path_parts = [p for p in urlparse(url).path.strip("/").split("/") if p]
    if not subject and len(path_parts) >= 2 and path_parts[0] == "subjects":
        subject = path_parts[1].replace("-", " ").title()
    return {"subject": subject or "General Law", "unit": unit}


def collect_links(soup: BeautifulSoup, base_url: str, pattern: str) -> list:
    node = main_node(soup)
    if not node:
        return []
    rx = re.compile(pattern, re.I)
    seen = set()
    out = []
    for a in node.find_all("a", href=True):
        full = urljoin(base_url, a["href"]).split("#")[0].split("?")[0]
        pr = urlparse(full)
        if pr.netloc != "nyayasaral.com":
            continue
        if rx.search(pr.path) and full not in seen:
            seen.add(full)
            out.append((full, clean_ws(a.get_text(" ", strip=True))))
    return out


# 1. MCQs (/mcqs/ -> /subjects/<subj>/<topic>-mcqs/)
def parse_mcq_page(url: str) -> dict | None:
    soup = fetch_soup(url)
    if not soup:
        return None
    m = main_node(soup)
    h1 = m.find("h1")
    title = clean_ws(h1.get_text(" ", strip=True)) if h1 else url.rstrip("/").split("/")[-1].replace("-", " ").title()
    meta = extract_breadcrumb_meta(soup, url)

    questions = []
    for sc in soup.find_all("script"):
        raw = sc.string or ""
        if not raw or ("question" not in raw.lower() and "options" not in raw.lower()):
            continue
        if (sc.get("type") or "").lower().endswith("json"):
            try:
                data = json.loads(raw)
                arr = data if isinstance(data, list) else data.get("questions", []) if isinstance(data, dict) else []
                for item in arr:
                    if isinstance(item, dict) and item.get("question") and item.get("options"):
                        opts = [clean_ws(o) for o in item["options"]]
                        ans = item.get("correctIndex", item.get("answer", item.get("correct", 0)))
                        if isinstance(ans, str):
                            ans = next((i for i, o in enumerate(opts) if o.lower() == ans.lower()), 0)
                        questions.append({
                            "q": clean_ws(item["question"]),
                            "options": opts,
                            "ans": int(ans) if isinstance(ans, int) and 0 <= ans < len(opts) else 0,
                            "exp": clean_ws(item.get("explanation", "")),
                        })
                if questions:
                    break
            except Exception:
                pass

    if not questions:
        start_h = None
        for h in m.find_all(["h2", "h3", "h4"]):
            if re.search(r"all questions|answers and explanations", h.get_text(" ", strip=True), re.I):
                start_h = h
                break

        q_blocks = []
        if start_h:
            for sib in start_h.find_next_siblings():
                if sib.name in ("ol", "ul"):
                    q_blocks.extend(sib.find_all("li", recursive=False))
                elif sib.name in ("div", "section", "article"):
                    inner = sib.find_all(["article", "div"], recursive=False)
                    if inner and any(x.find(["ul", "ol"]) for x in inner):
                        q_blocks.extend(inner)
                    elif sib.find(["ul", "ol"]):
                        q_blocks.append(sib)
        if not q_blocks:
            for ul in m.find_all(["ul", "ol"]):
                lis = ul.find_all("li", recursive=False)
                if 2 <= len(lis) <= 6 and any(
                    "correct answer" in li.get_text(" ", strip=True).lower()
                    or "correct" in " ".join(li.get("class", [])).lower()
                    for li in lis
                ):
                    if ul.parent and ul.parent not in q_blocks:
                        q_blocks.append(ul.parent)

        seen_q = set()
        for blk in q_blocks:
            opt_list = blk.find(["ul", "ol"])
            if not opt_list:
                continue
            lis = opt_list.find_all("li", recursive=False)
            if len(lis) < 2 or len(lis) > 6:
                continue
            opts = []
            ans_idx = 0
            for idx, li in enumerate(lis):
                txt = clean_ws(li.get_text(" ", strip=True))
                cls = " ".join(li.get("class", [])).lower()
                is_corr = bool(
                    re.search(r"\(correct answer\)", txt, re.I)
                    or "correct" in cls
                    or li.get("data-correct") in ("true", "1")
                )
                txt = re.sub(r"\s*\(correct answer\)\s*", "", txt, flags=re.I).strip()
                txt = re.sub(r"^[A-D][\.\)]\s*", "", txt).strip()
                if is_corr:
                    ans_idx = idx
                opts.append(txt)

            q_text = ""
            prev = opt_list.find_previous_sibling(["p", "h3", "h4", "strong", "div"])
            if prev and prev.parent == opt_list.parent:
                q_text = clean_ws(prev.get_text(" ", strip=True))
            if not q_text:
                parts = []
                for child in blk.children:
                    if child == opt_list:
                        break
                    t = clean_ws(child.get_text(" ", strip=True) if hasattr(child, "get_text") else str(child))
                    if t:
                        parts.append(t)
                q_text = clean_ws(" ".join(parts))
            q_text = re.sub(r"^\d+[\.\)]\s*", "", q_text).strip()

            exp_parts = [clean_ws(sib.get_text(" ", strip=True)) for sib in opt_list.find_next_siblings()]
            exp = re.sub(r"^Explanation\.?\s*:?\s*", "", clean_ws(" ".join(p for p in exp_parts if p)), flags=re.I).strip()

            if q_text and opts and q_text not in seen_q:
                seen_q.add(q_text)
                questions.append({"q": q_text, "options": opts, "ans": ans_idx, "exp": exp})

    if not questions:
        return None

    slug = urlparse(url).path.strip("/").replace("/", "-")
    return {
        "id": slug,
        "title": re.sub(r"\s*[—–-]\s*MCQs?$", "", title, flags=re.I).strip(),
        "subject": meta["subject"],
        "unit": meta["unit"],
        "url": url,
        "questions": questions,
    }


def scrape_mcqs(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/mcqs/")
    links = collect_links(soup, f"{BASE_URL}/mcqs/", r"/subjects/[^/]+/[^/]+-mcqs?/?$\vert{}/mcqs/[^/]+/?$")
    if limit > 0:
        links = links[:limit]
    print(f"[MCQs] Found {len(links)} MCQ set pages...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(lambda x: parse_mcq_page(x[0]), links):
            if res:
                results.append(res)
    print(f"[MCQs] Extracted {len(results)} sets ({sum(len(s['questions']) for s in results)} questions).")
    return results


# 2. Case Laws (/case-laws/ -> /case-law/<slug>/)
def parse_case_law_page(url: str) -> dict | None:
    soup = fetch_soup(url)
    if not soup:
        return None
    m = main_node(soup)
    h1 = m.find("h1")
    title = clean_ws(h1.get_text(" ", strip=True)) if h1 else url.rstrip("/").split("/")[-1].replace("-", " ").title()
    meta = extract_breadcrumb_meta(soup, url)

    sections = {"summary": []}
    cur_key = "summary"
    for el in m.find_all(["h2", "h3", "p", "li"]):
        if el.name in ("h2", "h3"):
            ht = clean_ws(el.get_text(" ", strip=True)).lower()
            if "fact" in ht:
                cur_key = "facts"
            elif "issue" in ht:
                cur_key = "issues"
            elif any(w in ht for w in ("held", "judgment", "judgement", "decision")):
                cur_key = "held"
            elif any(w in ht for w in ("ratio", "principle", "reasoning", "takeaway")):
                cur_key = "ratio"
            elif any(w in ht for w in ("related", "source")):
                cur_key = "_skip"
            else:
                cur_key = "summary"
            sections.setdefault(cur_key, [])
        elif cur_key != "_skip":
            t = clean_ws(el.get_text(" ", strip=True))
            if t and len(t) > 15 and not re.match(r"^(Save|Share|Print|Related|Home)", t, re.I):
                sections.setdefault(cur_key, []).append(t)

    full_text = clean_ws(m.get_text(" ", strip=True))
    cit_m = re.search(r"\b(?:AIR\s+\d{4}\s+[A-Za-z]+\s+\d+|\(\d{4}\)\s*\d*\s*SCC\s+\d+|\d{4}\s+\d+\s+SCC\s+\d+|\[\d{4}\]\s*[A-Z]{1,4}\s+\d+)\b", full_text)
    yr_m = re.search(r"\b(1[89]\d{2}|20[0-2]\d)\b", full_text)

    subj = meta["subject"]
    if subj == "General Law":
        for a in m.find_all("a", href=re.compile(r"/subjects/[^/]+/?$")):
            st = clean_ws(a.get_text(" ", strip=True))
            if st and len(st) < 60:
                subj = st
                break

    return {
        "id": urlparse(url).path.strip("/").split("/")[-1],
        "title": title,
        "subject": subj,
        "citation": cit_m.group(0) if cit_m else "",
        "year": yr_m.group(0) if yr_m else "",
        "summary": " ".join(sections.get("summary", [])[:2])[:500],
        "facts": " ".join(sections.get("facts", [])[:4])[:900],
        "issues": " ".join(sections.get("issues", [])[:3])[:500],
        "held": " ".join(sections.get("held", [])[:4])[:900],
        "ratio": " ".join(sections.get("ratio", [])[:3])[:700],
        "url": url,
    }


def scrape_case_laws(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/case-laws/")
    links = collect_links(soup, f"{BASE_URL}/case-laws/", r"/case-law/[^/]+/?$|/case-laws/[^/]+/?$")
    if limit > 0:
        links = links[:limit]
    print(f"[Case Laws] Found {len(links)} case law pages...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(lambda x: parse_case_law_page(x[0]), links):
            if res and (res["facts"] or res["held"] or res["summary"]):
                results.append(res)
    print(f"[Case Laws] Extracted {len(results)} landmark cases.")
    return results


# 3. Questions & Answers (/questions-answers/ -> subject/unit Q&A pages)
def parse_qa_page(url: str, fallback_subject: str) -> list:
    soup = fetch_soup(url)
    if not soup:
        return []
    m = main_node(soup)
    h1 = m.find("h1")
    subj = re.sub(
        r"\s*[—–-]\s*(Q&A|Questions?\s*&\s*Answers?).*$",
        "",
        clean_ws(h1.get_text(" ", strip=True)) if h1 else fallback_subject,
        flags=re.I,
    ).strip() or fallback_subject
    items = []
    seen = set()

    for det in m.find_all("details"):
        sm = det.find("summary")
        if not sm:
            continue
        q = clean_ws(sm.get_text(" ", strip=True))
        ans_parts = [clean_ws(el.get_text(" ", strip=True)) for el in det.find_all(["p", "li"]) if el != sm]
        a = clean_ws(" ".join(ans_parts)) or clean_ws(det.get_text(" ", strip=True).replace(q, "", 1))
        if q and a and q not in seen:
            seen.add(q)
            part = "Part B (Long)" if len(a) > 380 else "Part A (Short)"
            items.append({"subject": subj, "part": part, "q": q, "a": a[:1600], "url": url})

    if not items:
        cur_part = "Part A (Short)"
        cur_q = ""
        cur_a = []
        for el in m.find_all(["h2", "h3", "h4", "p", "li"]):
            txt = clean_ws(el.get_text(" ", strip=True))
            if not txt:
                continue
            if el.name == "h2":
                if re.search(r"part\s*b|long|essay", txt, re.I):
                    cur_part = "Part B (Long)"
                elif re.search(r"part\s*a|short", txt, re.I):
                    cur_part = "Part A (Short)"
            elif el.name in ("h3", "h4") or (el.name == "p" and re.match(r"^Q\d+[\.\):]", txt, re.I)):
                if cur_q and cur_a and cur_q not in seen:
                    seen.add(cur_q)
                    items.append({"subject": subj, "part": cur_part, "q": cur_q, "a": clean_ws(" ".join(cur_a))[:1600], "url": url})
                cur_q = re.sub(r"^Q?\d+[\.\):]\s*", "", txt).strip()
                cur_a = []
            elif cur_q and el.name in ("p", "li") and len(txt) > 10:
                cur_a.append(txt)
        if cur_q and cur_a and cur_q not in seen:
            items.append({"subject": subj, "part": cur_part, "q": cur_q, "a": clean_ws(" ".join(cur_a))[:1600], "url": url})
    return items


def scrape_qa(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/questions-answers/")
    level1 = collect_links(soup, f"{BASE_URL}/questions-answers/", r"/questions-answers/[^/]+|/subjects/[^/]+/.*(qa|question-answer)")
    expanded = []
    seen = set()
    for u, lbl in (level1[:limit] if limit > 0 else level1):
        s = fetch_soup(u)
        sub = collect_links(s, u, r"/questions-answers/[^/]+/[^/]+|/subjects/[^/]+/.*(qa|question-answer)") if s else []
        targets = sub if sub else [(u, lbl)]
        for tu, tl in targets:
            if tu not in seen:
                seen.add(tu)
                expanded.append((tu, tl or lbl))
    if limit > 0:
        expanded = expanded[:limit]
    print(f"[Q&A] Found {len(expanded)} Q&A pages...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(parse_qa_page, u, lbl) for u, lbl in expanded]
        for fut in concurrent.futures.as_completed(futs):
            results.extend(fut.result() or [])
    print(f"[Q&A] Extracted {len(results)} model Q&As.")
    return results


# 4. Important Questions (/important-questions/ -> /subjects/.../important-questions-unit*)
def parse_imp_q_page(url: str) -> dict | None:
    soup = fetch_soup(url)
    if not soup:
        return None
    m = main_node(soup)
    h1 = m.find("h1")
    title = clean_ws(h1.get_text(" ", strip=True)) if h1 else url.rstrip("/").split("/")[-1].replace("-", " ").title()
    meta = extract_breadcrumb_meta(soup, url)

    qs = []
    seen = set()
    cur_section = "Important Exam Questions"
    for el in m.find_all(["h2", "h3", "li"]):
        txt = clean_ws(el.get_text(" ", strip=True))
        if not txt:
            continue
        if el.name in ("h2", "h3"):
            if not re.search(r"related|how to use|about", txt, re.I):
                cur_section = txt
        elif el.name == "li" and len(txt) > 20 and txt not in seen:
            if not re.match(r"^(Home|3-Year|Notes|Case Laws|MCQs|Save|Share|Print)", txt, re.I):
                seen.add(txt)
                qs.append({"group": cur_section, "q": txt})
    if not qs:
        return None
    return {
        "id": urlparse(url).path.strip("/").replace("/", "-"),
        "title": title,
        "subject": meta["subject"],
        "unit": meta["unit"],
        "url": url,
        "questions": qs[:60],
    }


def scrape_important_qs(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/important-questions/")
    links = collect_links(soup, f"{BASE_URL}/important-questions/", r"important-question")
    if limit > 0:
        links = links[:limit]
    print(f"[Important Qs] Found {len(links)} important question pages...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(lambda x: parse_imp_q_page(x[0]), links):
            if res:
                results.append(res)
    print(f"[Important Qs] Extracted {len(results)} sets ({sum(len(x['questions']) for x in results)} questions).")
    return results


# 5. Previous Papers (/previous-papers/ -> year/subject -> papers)
def parse_paper_page(url: str, fallback_title: str) -> dict | None:
    soup = fetch_soup(url)
    if not soup:
        return None
    m = main_node(soup)
    h1 = m.find("h1")
    title = clean_ws(h1.get_text(" ", strip=True)) if h1 else fallback_title
    meta = extract_breadcrumb_meta(soup, url)

    lines = []
    for el in m.find_all(["h2", "h3", "p", "li"]):
        t = clean_ws(el.get_text(" ", strip=True))
        if t and len(t) > 12 and not re.match(r"^(Home|Save|Share|Print|About|Contact|Privacy|Disclaimer)", t, re.I):
            if t not in lines:
                lines.append(t)
    if len(lines) < 3:
        return None
    yr_m = re.search(r"\b(20[12]\d|19\d{2})\b", title + " " + url)
    return {
        "id": urlparse(url).path.strip("/").replace("/", "-"),
        "title": title,
        "subject": meta["subject"],
        "year": yr_m.group(0) if yr_m else "",
        "url": url,
        "lines": lines[:80],
    }


def scrape_previous_papers(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/previous-papers/")
    level1 = collect_links(soup, f"{BASE_URL}/previous-papers/", r"/previous-papers/[^/]+")

    def expand_links(items, depth_pattern):
        out, seen = [], set()
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            def _one(it):
                u, lbl = it
                s = fetch_soup(u)
                sub = collect_links(s, u, depth_pattern) if s else []
                return sub if sub else [(u, lbl)]
            for batch in ex.map(_one, items):
                for u, lbl in batch:
                    if u not in seen:
                        seen.add(u)
                        out.append((u, lbl))
        return out

    l2 = expand_links(level1[:limit] if limit > 0 else level1, r"/previous-papers/[^/]+/[^/]+")
    l3 = expand_links(l2[:limit] if limit > 0 else l2, r"/previous-papers/[^/]+/[^/]+/[^/]+")
    if limit > 0:
        l3 = l3[:limit]
    print(f"[Previous Papers] Found {len(l3)} paper pages...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(parse_paper_page, u, lbl) for u, lbl in l3]
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            if res:
                results.append(res)
    print(f"[Previous Papers] Extracted {len(results)} question papers.")
    return results


# 6. Legal Maxims (/legal-maxims/)
def scrape_legal_maxims(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/legal-maxims/")
    if not soup:
        return []
    m = main_node(soup)
    maxims = []
    seen = set()

    for item in m.find_all(["li", "article", "tr"]):
        a = item.find("a", href=True)
        strong = item.find(["strong", "h3", "h4", "b"])
        txt = clean_ws(item.get_text(" | ", strip=True))
        parts = [p.strip() for p in txt.split("|") if p.strip()]
        if 2 <= len(parts) <= 5 and len(txt) < 260:
            if len(parts) >= 3 and len(parts[0]) <= 22:
                cat, term, meaning = parts[0], parts[1], " — ".join(parts[2:])
            elif strong:
                term = clean_ws(strong.get_text(" ", strip=True))
                meaning = clean_ws(txt.replace(term, "", 1)).strip("| ")
                cat = "General"
            else:
                continue
            if term and meaning and len(term) > 3 and term.lower() not in seen:
                if not re.match(r"^(Home|Syllabus|Notes|Case Laws|MCQs|About|Contact)", term, re.I):
                    seen.add(term.lower())
                    href = urljoin(BASE_URL, a["href"]) if a and a.get("href") else f"{BASE_URL}/legal-maxims/"
                    maxims.append({"category": cat, "maxim": term, "meaning": meaning, "url": href})

    if limit > 0:
        maxims = maxims[:limit * 5]
    print(f"[Legal Maxims] Extracted {len(maxims)} legal maxims.")
    return maxims


# 7. Glossary (/glossary/ -> detail pages + inline fallback)
def parse_glossary_detail(url: str, fallback_label: str) -> dict | None:
    soup = fetch_soup(url)
    if not soup:
        return None
    m = main_node(soup)
    h1 = m.find("h1")
    raw_title = clean_ws(h1.get_text(" ", strip=True)) if h1 else fallback_label
    parts = re.split(r"\s*[—–]\s*", raw_title, maxsplit=1)
    term_en = parts[0].strip()
    term_te = parts[1].strip() if len(parts) > 1 else ""
    meta = extract_breadcrumb_meta(soup, url)

    paras = []
    for p in m.find_all("p"):
        t = clean_ws(p.get_text(" ", strip=True))
        if t and len(t) > 20 and not re.match(r"^(Home|Save|Share|Print|Related|About)", t, re.I):
            paras.append(t)
    definition = paras[0][:500] if paras else ""
    example = paras[1][:400] if len(paras) > 1 else ""
    if not term_en or not definition:
        return None
    return {
        "term": term_en,
        "te": term_te,
        "subject": meta["subject"],
        "def": definition,
        "example": example,
        "url": url,
    }


def scrape_glossary(limit: int, workers: int) -> list:
    soup = fetch_soup(f"{BASE_URL}/glossary/")
    if not soup:
        return []
    links = collect_links(soup, f"{BASE_URL}/glossary/", r"/glossary/[^/]+/?$")
    if limit > 0:
        links = links[:limit * 3]
    print(f"[Glossary] Found {len(links)} glossary term pages...")
    results = []
    if links:
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            futs = [ex.submit(parse_glossary_detail, u, lbl) for u, lbl in links]
            for fut in concurrent.futures.as_completed(futs):
                res = fut.result()
                if res:
                    results.append(res)
    else:
        m = main_node(soup)
        seen = set()
        for dt in m.find_all("dt"):
            dd = dt.find_next_sibling("dd")
            t = clean_ws(dt.get_text(" ", strip=True))
            d = clean_ws(dd.get_text(" ", strip=True)) if dd else ""
            if t and d and t.lower() not in seen:
                seen.add(t.lower())
                results.append({"term": t, "te": "", "subject": "General Law", "def": d[:500], "example": "", "url": f"{BASE_URL}/glossary/"})
    results.sort(key=lambda x: x["term"].lower())
    print(f"[Glossary] Extracted {len(results)} legal terms.")
    return results


def main():
    ap = argparse.ArgumentParser(description="Scrape all 7 NyayaSaral study features into www/nyayasaral_extras.json")
    ap.add_argument("--out", default=str(OUT_PATH), help="Output JSON path")
    ap.add_argument("--workers", type=int, default=10, help="Concurrent HTTP threads")
    ap.add_argument("--limit", type=int, default=0, help="Limit pages per section (0 = full crawl)")
    args = ap.parse_args()

    t0 = time.time()
    data = {
        "meta": {
            "source": BASE_URL,
            "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "version": "1.0",
        },
        "mcqs": scrape_mcqs(args.limit, args.workers),
        "caseLaws": scrape_case_laws(args.limit, args.workers),
        "qa": scrape_qa(args.limit, args.workers),
        "importantQs": scrape_important_qs(args.limit, args.workers),
        "previousPapers": scrape_previous_papers(args.limit, args.workers),
        "legalMaxims": scrape_legal_maxims(args.limit, args.workers),
        "glossary": scrape_glossary(args.limit, args.workers),
    }

    out_p = Path(args.out)
    out_p.parent.mkdir(parents=True, exist_ok=True)
    out_p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = out_p.stat().st_size / (1024 * 1024)
    print("\n=== NYAYASARAL EXTRAS SYNC SUMMARY ===")
    print(f"  MCQ Sets:         {len(data['mcqs'])} ({sum(len(s['questions']) for s in data['mcqs'])} questions)")
    print(f"  Case Laws:        {len(data['caseLaws'])}")
    print(f"  Model Q&As:       {len(data['qa'])}")
    print(f"  Important Q Sets: {len(data['importantQs'])}")
    print(f"  Previous Papers:  {len(data['previousPapers'])}")
    print(f"  Legal Maxims:     {len(data['legalMaxims'])}")
    print(f"  Glossary Terms:   {len(data['glossary'])}")
    print(f"  Saved to:         {out_p} ({size_mb:.2f} MB) in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()