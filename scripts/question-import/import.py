#!/usr/bin/env python3
"""Build data/question-bank from the classified DOE PDFs in attached_assets/bank. The PDFs are never modified.
Usage: python3 scripts/question-import/import.py
Question text is OCR of the printed crop (the crop is kept as the authoritative original);
answers, explanations and taxonomy come from the answer book's text layer."""
import csv, glob, json, os, re, shutil, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor

SRC = "attached_assets/bank"
BOOKS = [("Mathematics", "01_Mathematics"), ("Physics", "02_Physics"), ("Chemistry", "03_Chemistry"),
         ("Biology and Life Science", "04_Biology"), ("Energy", "05_Energy"), ("Earth and Space Science", "06_Earth_Space")]
OUT = "artifacts/api-server/data"
ID = r"S(\d+)-R(\d+)-(TU|B)(\d+)"
HEAD = re.compile(rf"^\s*({ID}) · (Toss-up|Bonus) · (Short Answer|Multiple Choice) · Set")
FIELDS = ["Classification", "Knowledge points", "Official DOE answer", "Validated answer",
          "Explanation", "Note", "Status", "Answer match", "Validation", "Source"]

def text(pdf):
    return subprocess.check_output(["pdftotext", "-layout", pdf, "-"], text=True)

def parse_answers(pdf):
    out, cur, field = {}, None, None
    for line in text(pdf).split("\n"):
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

def parse_headers(pdf):
    return [(m.group(1), m.group(6), m.group(7)) for m in map(HEAD.match, text(pdf).split("\n")) if m]

def ocr(path):
    """Returns (text, mean word confidence)."""
    tsv = subprocess.check_output(["tesseract", path, "-", "--psm", "4", "tsv"], text=True,
                                  stderr=subprocess.DEVNULL, env={**os.environ, "OMP_THREAD_LIMIT": "1"})
    lines, conf = {}, []
    for r in tsv.split("\n")[1:]:
        c = r.split("\t")
        if len(c) == 12 and c[0] == "5" and c[11].strip():
            lines.setdefault(tuple(c[1:5]), []).append(c[11])
            conf.append(float(c[10]))
    return "\n".join(" ".join(v) for v in lines.values()), (sum(conf) / len(conf) if conf else 0)

def cautions():
    """IDs listed in QUESTION_CAUTION_LIST.pdf."""
    t = subprocess.check_output(["pdftotext", "-layout", f"{SRC}/QUESTION_CAUTION_LIST.pdf", "-"], text=True)
    return set(re.findall(ID.replace("(", "(?:"), t.replace("\u2011", "-")))

# Top-priority items the caution list says to skip for scoring.
SKIP = {"S13-R16-TU03", "S13-R17-B09", "S11-R01-B01"}

def main():
    bank, issues, seen = [], [], set()
    caution = cautions()
    shutil.rmtree(f"{OUT}/images", ignore_errors=True)
    os.makedirs(f"{OUT}/images")
    for subject, folder in BOOKS:
        qpdf = glob.glob(f"{SRC}/{folder}/*Questions*.pdf")[0]
        apdf = glob.glob(f"{SRC}/{folder}/*Answers*.pdf")[0]
        headers, answers = parse_headers(qpdf), parse_answers(apdf)
        tmp = tempfile.mkdtemp()
        subprocess.check_call(["pdfimages", "-png", qpdf, f"{tmp}/q"])
        images = sorted(glob.glob(f"{tmp}/q-*.png"), key=lambda p: int(re.findall(r"(\d+)\.png$", p)[0]))
        assert len(images) == len(headers), (subject, len(images), len(headers))
        with ThreadPoolExecutor(4) as ex:
            texts = list(ex.map(ocr, images))
        for (qid, kind, fmt), img, (raw, conf) in zip(headers, images, texts):
            if qid in seen:
                issues.append([qid, "duplicate id (skipped)"]); continue
            seen.add(qid)
            a = answers.get(qid, {})
            body = raw.strip()
            m = re.search(r"(Multiple\s*Choice|Short\s*Answer)", body[:120], re.I)
            if m: body = body[m.end():].strip()
            else: issues.append([qid, "OCR did not find the question-type label"])
            s, r, _, n = re.match(ID, qid).groups()
            cls = [c.strip() for c in a.get("Classification", "").split("\u00b7")]
            official = a.get("Official DOE answer", "")
            if not official: issues.append([qid, "missing official answer"])
            if len(cls) < 3: issues.append([qid, "missing classification"])
            if not body: issues.append([qid, "empty OCR text"])
            if conf < 85: issues.append([qid, "low OCR confidence (voice reading may be wrong)"])
            shutil.copy(img, f"{OUT}/images/{qid}.png")
            bank.append({
                "id": qid, "subject": subject, "level": "Middle School",
                "topic": cls[1] if len(cls) > 2 else "", "subtopic": cls[0],
                "set": int(s), "round": int(r), "number": int(n),
                "kind": "tossup" if kind == "Toss-up" else "bonus",
                "format": "mc" if fmt == "Multiple Choice" else "short",
                "speech": body, "ocrConfidence": round(conf), "caution": qid in caution, "skipScoring": qid in SKIP,
                "answer": official, "validatedAnswer": a.get("Validated answer"),
                "explanation": a.get("Explanation", ""), "note": a.get("Note"),
                "status": a.get("Status", ""), "source": a.get("Source", ""),
            })
    ids = {q["id"] for q in bank}
    for q in bank:
        pid = f"S{q['set']}-R{q['round']:02d}-{'B' if q['kind']=='tossup' else 'TU'}{q['number']:02d}"
        q["pairId"] = pid if pid in ids else None
        if not q["pairId"]: issues.append([q["id"], "no paired question"])
    bank.sort(key=lambda q: (q["set"], q["round"], q["number"], q["kind"] != "tossup"))
    json.dump(bank, open(f"{OUT}/questions.json", "w"), indent=1, ensure_ascii=False)
    with open(f"{OUT}/import-report.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["id", "issue"]); w.writerows(issues)
    from collections import Counter
    print(len(bank), Counter(q["subject"] for q in bank), Counter(q["kind"] for q in bank), Counter(i for _, i in issues), sum(q["caution"] for q in bank))

main()
