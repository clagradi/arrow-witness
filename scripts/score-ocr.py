"""Score already saved OCR output; this script never invokes recognition."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path.cwd()
args = argparse.ArgumentParser(description="Score offline OCR output without sending any photo.")
args.add_argument("--fresh", action="store_true", help="Score new local recognition instead of checking saved results")
options = args.parse_args()
OUT = ROOT / ("test-results/ocr" if options.fresh else "docs/ocr")
source = (ROOT / "src/photos.js").read_text()
cases = re.findall(r"item\('([^']+)', '([^']+)', '([^']+)', \[([^\]]*)\]", source)
assert len(cases) == 12

def normalize(text):
    text = unicodedata.normalize("NFKC", text).lower()
    return " ".join("".join(c if c.isalnum() else " " for c in text).split())

def matches(target, text):
    return f" {normalize(target)} " in f" {normalize(text)} "

def is_arrow(character):
    name = unicodedata.name(character, "")
    return "ARROW" in name and any(d in name for d in ("LEFT", "RIGHT", "UP", "DOWN", "NORTH", "SOUTH", "EAST", "WEST"))

photos = {}
for photo in sorted({photo for _, photo, _, _ in cases}):
    data = json.loads((OUT / f"{photo}.json").read_text())
    assert data["requestCount"] == 1
    assert hashlib.sha256((ROOT / data["file"]).read_bytes()).hexdigest() == data["sha256"]
    photos[photo] = data
rows = []
for case, photo, target, expected in cases:
    lines = [line["text"] for line in photos[photo]["lines"]]
    rows.append({
        "case": case, "photo": photo, "target": target,
        "normalizedTarget": normalize(target),
        "labelPresent": bool(expected.strip()),
        "singleLineMatch": any(matches(target, line) for line in lines),
        "concatenatedLinesMatch": matches(target, " ".join(lines)),
        "matchingLineIndicesZeroBased": [i for i, line in enumerate(lines) if matches(target, line)],
    })
assert sum(row["labelPresent"] for row in rows) == 10
summary = {}
for key in ("singleLineMatch", "concatenatedLinesMatch"):
    summary[key] = {
        "presentLabelsMatched": sum(row[key] for row in rows if row["labelPresent"]),
        "presentLabelsTotal": 10,
        "absentLabelsMatchedFalsePositives": sum(row[key] for row in rows if not row["labelPresent"]),
        "absentLabelsTotal": 2,
        "absentLabelsRejected": sum(not row[key] for row in rows if not row["labelPresent"]),
    }
arrow_rows = []
for photo, data in photos.items():
    for i, line in enumerate(data["lines"]):
        glyphs = sorted({c for c in line["text"] if is_arrow(c)})
        if glyphs:
            arrow_rows.append({"photo": photo, "lineIndexZeroBased": i, "text": line["text"], "glyphs": glyphs})
result = {
    "normalization": "NFKC; lowercase; non-alphanumeric runs to single spaces; trim; whole-word contiguous target match",
    "unicodeVersion": unicodedata.unidata_version,
    "summary": summary,
    "recognizedLineCount": sum(len(data["lines"]) for data in photos.values()),
    "linesContainingExplicitDirectionalArrowGlyph": len(arrow_rows),
    "arrowLines": arrow_rows,
    "cases": rows,
}
if options.fresh:
    with (OUT / "scores.json").open("x", encoding="utf-8") as stream:
        json.dump(result, stream, indent=2, ensure_ascii=False)
        stream.write("\n")
else:
    recorded = json.loads((OUT / "scores.json").read_text())
    # The host Unicode database can differ. The exact matches must still agree.
    for key in result:
        if key != "unicodeVersion" and recorded[key] != result[key]:
            raise SystemExit(f"Saved OCR verification failed for {key}")
print(json.dumps({key: value for key, value in result.items() if key not in ("cases", "arrowLines")}, indent=2))
