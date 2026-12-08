#!/usr/bin/env python3
"""BornoMotion v2: pasted/imported JSON -> varied camera, transition, colour, picture, SFX (needs apply-captions-beats-sfx.py first).
Usage:  python3 scripts/apply-captions-beats-sfx.py [--dry-run]   (run from repo root)
Safe: backs up every touched file to .import-backup/, idempotent (re-run = no-op),
uses `patch` with a dry run first, never deletes anything."""
import sys, os, json, zlib, base64, subprocess, shutil, tempfile
DRY = "--dry-run" in sys.argv
P = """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"""
pay = json.loads(zlib.decompress(base64.b64decode("".join(P.split()))).decode())
root = os.getcwd()
if not os.path.exists("package.json") or not os.path.isdir("src"):
    sys.exit("ERROR: run from the repo root (package.json + src/ expected)")
bk = os.path.join(root, ".import-backup"); warn = []; done = []
def backup(rel):
    if DRY: return
    d = os.path.join(bk, os.path.dirname(rel)); os.makedirs(d, exist_ok=True)
    if os.path.exists(rel) and not os.path.exists(os.path.join(bk, rel)): shutil.copy2(rel, os.path.join(bk, rel))
def run(args, inp):
    return subprocess.run(args, input=inp, capture_output=True, text=True)
for rel, text in pay["new"].items():
    if os.path.exists(rel):
        if open(rel, encoding="utf-8").read() == text: done.append(f"= {rel} (already there)"); continue
        warn.append(f"{rel} exists with different content - kept yours, new copy saved as {rel}.new" )
        if not DRY: open(rel + ".new", "w", encoding="utf-8").write(text)
        continue
    done.append(f"+ {rel}")
    if not DRY:
        os.makedirs(os.path.dirname(rel) or ".", exist_ok=True); open(rel, "w", encoding="utf-8").write(text)
for rel, diff in pay["patch"].items():
    if not os.path.exists(rel): warn.append(f"MISSING {rel} - skipped"); continue
    if run(["patch", "-p1", "-R", "--dry-run", "-s", rel], diff).returncode == 0:
        done.append(f"= {rel} (already patched)"); continue
    chk = run(["patch", "-p1", "--dry-run", "-s", rel], diff)
    if chk.returncode != 0:
        warn.append(f"CONFLICT {rel}: your file differs from the ZIP it was made for. NOT touched. Details: {chk.stdout.strip()[:300]}"); continue
    backup(rel)
    if not DRY: run(["patch", "-p1", "-s", rel], diff)
    done.append(f"~ {rel}")

# --- call sites: anchored replace, tolerant of other changes in the same files ---
import re as _re
SITES = {"server/codeEngine.ts": "../src/utils/importEnrich.ts", "server.ts": "./src/utils/importEnrich.ts",
         "src/components/CreateView.tsx": "../utils/importEnrich", "src/components/EditorWorkspace.tsx": "../utils/importEnrich"}
for rel, imp in SITES.items():
    if not os.path.exists(rel): warn.append(f"MISSING {rel} - skipped"); continue
    t = open(rel, encoding="utf-8").read()
    if "normalizeAndEnrichProject" in t: done.append(f"= {rel} (already wired)"); continue
    calls = len(_re.findall(r"normalizeImportedBornoSceneProject\(", t))
    if calls == 0: warn.append(f"{rel}: no normalizeImportedBornoSceneProject( call found - not wired (repo changed?)"); continue
    n = _re.sub(r"normalizeImportedBornoSceneProject\(", "normalizeAndEnrichProject(", t)
    if len(_re.findall(r"normalizeImportedBornoSceneProject\b", n)) == 1:   # only the import line is left -> drop it
        n = _re.sub(r"^[ \t]*normalizeImportedBornoSceneProject,\n", "", n, count=1, flags=_re.M)
    m = _re.search(r"^import .*$", n, _re.M)
    n = n[:m.start()] + f"import {{ normalizeAndEnrichProject }} from '{imp}';\n" + n[m.start():]
    backup(rel)
    if not DRY: open(rel, "w", encoding="utf-8").write(n)
    done.append(f"~ {rel} ({calls} call(s) wired)")
print("\n".join(done))
for w in warn: print("WARN:", w)
print("\n" + ("DRY RUN - nothing written." if DRY else "Done. Backups: .import-backup/"))
if warn: print("Some files were skipped - read the WARN lines above before committing.")
