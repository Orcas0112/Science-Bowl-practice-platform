#!/usr/bin/env python3
"""Build data/question-bank from the classified DOE PDFs. The PDFs are never modified.
Usage: python3 scripts/question-import/import.py
Question text is OCR of the printed crop (the crop is kept as the authoritative original);
answers, explanations and taxonomy come from the answer book's text layer."""
import csv, glob, json, os, re, shutil, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor

SRC = "attached_assets"
QPDF = f"{SRC}/06_Earth_and_Space_Science_Questions_Classified.pdf"
APDF = f"{SRC}/06_Earth_and_Space_Science_Answers_Classified.pdf"
OUT = "artifacts/api-server/data"
ID = r"S(\d+)-R(\d+)-(TU|B)(\d+)"
HEAD = re.compile(rf"^\s*({ID}) · (Toss-up|Bonus) · (Short Answer|Multiple Choice) · Set")
FIELDS = ["Classification", "Knowledge points", "Official DOE answer", "Validated answer",
          "Explanation", "Note", "Status", "Answer match", "Validation", "Source"]

def text(pdf):
    return subprocess.check_output(["pdftotext", "-layout", pdf, "-"], text=True)

def parse_answers():
    out, cur, field = {}, None, None
    for line in text(APDF).split("\n"):
        m = HEAD.match(line)
        if m:
            cur = out[m.group(1)] = {}
            field = None
            continue
        if cur is None:
            continue
        s = line.strip().lstrip("\f")
        name = next((f for f in FIELDS if re.match(rf"^\f?{f}(\s{{2,}}|$)", line)), None)
        if name:
            field = name
            cur[field] = line[len(name):].strip()
        elif field and line.startswith("     ") and s and not re.fullmatch(r"\d+", s):
            cur[field] += " " + s
        elif field == "Source":
            field = None
    return out

def parse_headers():
    return [(m.group(1), m.group(6), m.group(7)) for m in map(HEAD.match, text(QPDF).split("\n")) if m]

def ocr(path):
    return subprocess.check_output(["tesseract", path, "-", "--psm", "4"], text=True,
                                   stderr=subprocess.DEVNULL, env={**os.environ, "OMP_THREAD_LIMIT": "1"})

def split_question(raw, fmt):
    body = raw.strip()
    m = re.search(r"(Multiple\s*Choice|Short\s*Answer)", body[:120], re.I)
    prefix_ok = bool(m)
    if m:
        body = body[m.end():].strip()
    choices = {}
    if fmt == "Multiple Choice":
        parts = re.split(r"(?m)^\s*([WXYZ])\s?\)\s*", body)
        if len(parts) == 9 and parts[1::2] == list("WXYZ"):
            body = parts[0]
            choices = {k: " ".join(v.split()) for k, v in zip(parts[1::2], parts[2::2])}
    return " ".join(body.split()), choices, prefix_ok

def main():
    headers, answers = parse_headers(), parse_answers()
    tmp = tempfile.mkdtemp()
    subprocess.check_call(["pdfimages", "-png", QPDF, f"{tmp}/q"])
    images = sorted(glob.glob(f"{tmp}/q-*.png"), key=lambda p: int(re.findall(r"(\d+)\.png$", p)[0]))
    assert len(images) == len(headers), (len(images), len(headers))
    with ThreadPoolExecutor(4) as ex:
        texts = list(ex.map(ocr, images))
    shutil.rmtree(f"{OUT}/images", ignore_errors=True)
    os.makedirs(f"{OUT}/images")
    bank, issues, seen = [], [], set()
    for (qid, kind, fmt), img, raw in zip(headers, images, texts):
        if qid in seen:
            issues.append([qid, "duplicate id (skipped)"]); continue
        seen.add(qid)
        a = answers.get(qid, {})
        stem, choices, prefix_ok = split_question(raw, fmt)
        s, r, _, n = re.match(ID, qid).groups()
        cls = [c.strip() for c in a.get("Classification", "").split("·")]
        official = a.get("Official DOE answer", "")
        if not official: issues.append([qid, "missing official answer"])
        if len(cls) < 3: issues.append([qid, "missing classification"])
        if not stem: issues.append([qid, "empty OCR text"])
        if not prefix_ok: issues.append([qid, "OCR did not find the question-type label"])
        if fmt == "Multiple Choice" and len(choices) != 4: issues.append([qid, "could not split W/X/Y/Z choices"])
        shutil.copy(img, f"{OUT}/images/{qid}.png")
        bank.append({
            "id": qid, "subject": "Earth and Space Science", "level": "Middle School",
            "topic": cls[1] if len(cls) > 1 else "", "subtopic": cls[0],
            "set": int(s), "round": int(r), "number": int(n),
            "kind": "tossup" if kind == "Toss-up" else "bonus",
            "format": "mc" if fmt == "Multiple Choice" else "short",
            "text": stem, "choices": choices, "answer": official,
            "validatedAnswer": a.get("Validated answer"), "explanation": a.get("Explanation", ""),
            "note": a.get("Note"), "status": a.get("Status", ""), "source": a.get("Source", ""),
        })
    ids = {q["id"] for q in bank}
    for q in bank:
        pid = f"S{q['set']}-R{q['round']:02d}-{'B' if q['kind']=='tossup' else 'TU'}{q['number']:02d}"
        q["pairId"] = pid if pid in ids else None
        if not q["pairId"]: issues.append([q["id"], "no paired question in this book"])
    bank.sort(key=lambda q: (q["set"], q["round"], q["number"], q["kind"] != "tossup"))
    json.dump(bank, open(f"{OUT}/questions.json", "w"), indent=1, ensure_ascii=False)
    with open(f"{OUT}/import-report.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["id", "issue"]); w.writerows(issues)
    from collections import Counter
    print(len(bank), Counter(q["kind"] for q in bank), Counter(i for _, i in issues))

main()
