#!/usr/bin/env python3
"""scripts/install-studio-ui.py — installs the Google AI Studio "Create Studio" UI on top of the CURRENT repo
without overwriting later work (per-line scenes, quality gate, screen-text dedup, caption engine).

Run from the repo root, on a NEW branch:
    python3 scripts/install-studio-ui.py incoming/studio-ui
where incoming/studio-ui contains the 10 files from the ZIP at their original paths
(src/App.tsx, server.ts, server/orchestrator.ts, ...). Idempotent: running twice changes nothing.
Needs: git, python3. Prints OK / SKIP / WARN per step; exit code 1 if any WARN."""
import os, re, subprocess, sys, tempfile

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
DRY = '--dry-run' in sys.argv          # show what WOULD change, write nothing
SRC = os.path.abspath(ARGS[0] if ARGS else 'incoming/studio-ui')
ROOT = os.getcwd()
BACKUP = os.path.join(ROOT, '.studio-backup')   # copies of every file this script changes (extension-safe: git-ignored below)
warns = 0

def p(rel, base=None): return os.path.join(base or ROOT, rel)
def rd(path):
    with open(path, encoding='utf-8') as f: return f.read()
def wr(path, s):
    if DRY: print('     (dry-run) would write ' + os.path.relpath(path, ROOT)); return
    if os.path.exists(path) and path.startswith(ROOT) and not path.startswith(BACKUP):
        rel = os.path.relpath(path, ROOT); bk = os.path.join(BACKUP, rel)
        if not os.path.exists(bk) and not rel.startswith('..'):
            os.makedirs(os.path.dirname(bk), exist_ok=True)
            with open(path, 'rb') as a, open(bk, 'wb') as b: b.write(a.read())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f: f.write(s)
def ok(m): print('OK   ' + m)
def skip(m): print('SKIP ' + m)
def warn(m):
    global warns; warns += 1; print('WARN ' + m)

# the exact commits the Studio files were built on (found by diffing against git history)
BASES = {
    'server/orchestrator.ts': '0bd0bf1',
    'src/App.tsx': '91511a2',
    'src/main.tsx': '91511a2',
    'vite.config.ts': '7e6354a',
}

def git_show(commit, rel):
    r = subprocess.run(['git', 'show', f'{commit}:{rel}'], capture_output=True, text=True, encoding='utf-8')
    return r.stdout if r.returncode == 0 else None

def merge3(rel, base_commit):
    """3-way merge: ours=current repo file, base=file at base_commit, theirs=Studio file. Returns (text, conflicts)."""
    theirs = p(rel, SRC); ours = p(rel)
    if not os.path.exists(theirs): warn(f'{rel}: not found in {SRC}'); return None, -1
    base = git_show(base_commit, rel)
    if base is None: warn(f'{rel}: base commit {base_commit} not in this clone (run: git fetch --unshallow)'); return None, -1
    with tempfile.TemporaryDirectory() as td:
        b = os.path.join(td, 'base'); wr(b, base)
        r = subprocess.run(['git', 'merge-file', '-p', '-L', 'repo', '-L', 'base', '-L', 'studio', ours, b, theirs], capture_output=True, text=True, encoding='utf-8')
    if r.returncode < 0 or r.returncode > 127: warn(f'{rel}: git merge-file failed'); return None, -1
    return r.stdout, r.returncode

def resolve_conflicts(text, rule):
    """rule(ours, theirs) -> replacement text for each <<<<<<< repo ... ======= ... >>>>>>> studio block."""
    pat = re.compile(r'<<<<<<< repo\n(.*?)=======\n(.*?)>>>>>>> studio\n', re.S)
    return pat.sub(lambda m: rule(m.group(1), m.group(2)), text)

# ---------------------------------------------------------------- 0. preflight (refuse to run on a dirty or wrong tree)
if subprocess.run(['git', 'rev-parse', '--is-inside-work-tree'], capture_output=True, text=True).returncode != 0:
    sys.exit('STOP: run this from the repo root (a git repository).')
branch = subprocess.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], capture_output=True, text=True).stdout.strip()
if branch in ('main', 'master'): sys.exit('STOP: you are on "%s". Create a branch first: git checkout -b feature/studio-ui' % branch)
dirty = [l for l in subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True).stdout.splitlines()
         if not re.match(r'^\?\? (incoming/|scripts/install-studio-ui\.py|\.studio-backup/)', l)]
if dirty and not DRY and not os.path.isdir(BACKUP): sys.exit('STOP: uncommitted changes exist - commit or stash them first:\n  ' + '\n  '.join(dirty[:8]))
for need in ['server/qualityGate.ts', 'server/sceneArtist.ts', 'server/screenText.ts', 'src/utils/captionEngine.ts']:
    if not os.path.exists(p(need)): sys.exit('STOP: %s missing - this is not the expected main (4702850 or later).' % need)
if not os.path.isdir(SRC): sys.exit('STOP: Studio folder not found: ' + SRC)
KEEP = {f: rd(p(f)) .count(k) for f, k in [('server/orchestrator.ts', 'paintScenes'), ('server/orchestrator.ts', 'uniquifyScreenText'), ('server/orchestrator.ts', 'scoreScenes'), ('server.ts', '/api/agent/step'), ('server.ts', 'startAppReleaseFirestoreSync')]} if False else None

# ---------------------------------------------------------------- 1. brand-new files
for rel in ['src/components/CreateStudioChat.tsx', 'src/components/CreateStudioSettings.tsx',
            'src/components/LiveVideoPreviewPlayer.tsx', 'tests/studio-intent.test.ts']:
    s = p(rel, SRC)
    if not os.path.exists(s): warn(f'{rel}: missing in {SRC}'); continue
    if os.path.exists(p(rel)) and rd(p(rel)) == rd(s): skip(f'{rel} already installed'); continue
    wr(p(rel), rd(s)); ok(f'{rel} added')

# ---------------------------------------------------------------- 2. App.tsx, main.tsx, vite.config.ts (3-way merge)
for rel in ['src/App.tsx', 'src/main.tsx', 'vite.config.ts']:
    text, c = merge3(rel, BASES[rel])
    if text is None: continue
    if c > 0: warn(f'{rel}: {c} conflict(s) - merge by hand (see docs)'); continue
    if text == rd(p(rel)): skip(f'{rel} already merged'); continue
    wr(p(rel), text); ok(f'{rel} merged (no conflicts)')

# ---------------------------------------------------------------- 3. server/orchestrator.ts (3-way, 2 known conflicts)
rel = 'server/orchestrator.ts'
if os.path.exists(p(rel)) and 'export async function runConversationalStudioTurn' in rd(p(rel)):
    skip(f'{rel} already merged'); text = None
else:
    text, c = merge3(rel, BASES[rel])
if text is not None:
    def rule(ours, theirs):
        if "from './storage.ts'" in ours and "from './defaults.ts'" in theirs:      # import block
            return ours.replace("import { getNarrationCredentialsState, loadStore } from './storage.ts';",
                                "import { BUILTIN_TEMPLATES } from './defaults.ts';\nimport { getNarrationCredentialsState, loadStore, saveStore } from './storage.ts';")
        if 'onProgress' in theirs and "stage: 'visuals'" in theirs:                   # progress event after all visual work
            return ours + theirs
        raise SystemExit('UNKNOWN CONFLICT in orchestrator.ts - stop and merge by hand')
    try:
        text = resolve_conflicts(text, rule)
    except SystemExit as e:
        warn(str(e)); text = None
if text is not None:
    if '<<<<<<<' in text or '>>>>>>>' in text: warn(f'{rel}: conflict markers left')
    else:
        # keep the quality score on the project saved by the server-side "create" path
        a = "    scenes: plan.proposedScenes,\n    files: [],\n    checkpoints: ["
        if a in text and 'qualityReport: plan.qualityReport' not in text:
            text = text.replace(a, "    scenes: plan.proposedScenes,\n    files: [],\n    qualityReport: plan.qualityReport,\n    checkpoints: [", 1); ok('buildProjectFromTaskPlan keeps qualityReport')
        elif 'qualityReport: plan.qualityReport' not in text: warn('buildProjectFromTaskPlan: anchor not found - add "qualityReport: plan.qualityReport," by hand')
        if text == rd(p(rel)): skip(f'{rel} already merged')
        else: wr(p(rel), text); ok(f'{rel} merged (Studio progress events + intent classifier + conversational turn)')
        for need in ['export async function runConversationalStudioTurn', 'export function classifyStudioTurnIntent', 'export function buildProjectFromTaskPlan', 'assignSceneVisuals', 'uniquifyScreenText', 'paintScenes', 'scoreScenes']:
            if need not in rd(p(rel)): warn(f'{rel}: expected "{need}" missing after merge')

# ---------------------------------------------------------------- 4. server.ts (splice two routes, add import)
rel = 'server.ts'; cur = rd(p(rel)); zs = rd(p(rel, SRC)) if os.path.exists(p(rel, SRC)) else None
if zs is None: warn('server.ts missing in Studio folder')
elif '/api/agent/studio-stream' in cur: skip('server.ts already has studio-stream')
else:
    start = zs.find('  // In-memory job store for studio-stream')
    end = zs.find("  app.post('/api/agent/edit'")
    anchor = "  app.post('/api/agent/edit'"
    if start < 0 or end < 0 or end < start or cur.count(anchor) != 1: warn('server.ts: anchors not found - splice by hand')
    else:
        block = zs[start:end]
        cur = cur.replace(anchor, block + anchor, 1)
        if 'runConversationalStudioTurn,' not in cur:
            if '  runTargetedProjectEdit,\n' in cur: cur = cur.replace('  runTargetedProjectEdit,\n', '  runTargetedProjectEdit,\n  runConversationalStudioTurn,\n', 1)
            else: warn('server.ts: add "runConversationalStudioTurn," to the ./server/orchestrator.ts import by hand')
        wr(p(rel), cur); ok('server.ts: /api/agent/studio-stream + /api/agent/studio-job added')

# ---------------------------------------------------------------- 5. CreateView.tsx (replace UI, keep quality score on saved plan)
rel = 'src/components/CreateView.tsx'
z = p(rel, SRC)
if not os.path.exists(z): warn('CreateView.tsx missing in Studio folder')
else:
    t = rd(z)
    a = "          scenes: plan.proposedScenes,\n          files: [],\n        }),"
    if 'qualityReport: plan.qualityReport' not in t:
        if a in t: t = t.replace(a, "          scenes: plan.proposedScenes,\n          qualityReport: plan.qualityReport,\n          files: [],\n        }),", 1); ok('CreateView: plan-accept save keeps qualityReport')
        else: warn('CreateView: anchor for qualityReport not found - add "qualityReport: plan.qualityReport," in the /api/projects POST body of handleAcceptPlan')
    if os.path.exists(p(rel)) and rd(p(rel)) == t: skip('CreateView.tsx already installed')
    else: wr(p(rel), t); ok('CreateView.tsx replaced by Studio version')


# ---------------------------------------------------------------- 7. intent-classifier hardening (a plain topic must make a VIDEO, not a chat reply)
rel = 'server/orchestrator.ts'
if os.path.exists(p(rel)):
    t = rd(p(rel)); changed = False
    if 'BORNO_INTENT_FIX' in t:
        skip('intent classifier already hardened')
    else:
        old_short = "  if (!explicitCreateCue && trimmed.split(/\\s+/).length <= 3 && !/(video|ভিডিও|রিল|reel|short|গল্প|story)/i.test(lower)) {\n    return 'chat';\n  }"
        new_short = ("  // BORNO_INTENT_FIX: only real greetings/thanks stay chat; any other short topic (e.g. \"কফির উপকারিতা\") makes a video.\n"
                     "  if (!explicitCreateCue && trimmed.split(/\\s+/).length <= 3 && /^(হ্যালো|হাই|সালাম|আসসালামু|ধন্যবাদ|শুভ|ওকে|ঠিক আছে|hello|hi|hey|thanks|thank you|ok|okay|good)(?:\\s|$|[!.,।?])/i.test(lower)) {\n    return 'chat';\n  }")
        if old_short in t: t = t.replace(old_short, new_short, 1); changed = True
        else: warn('intent fix (1/2): short-message rule anchor not found - edit classifyStudioTurnIntent by hand')
        old_cue = "|ideas?|brainstorm|suggest|advice|tips|how do i|how to|what kind|what should|explain|help me)/i.test("
        new_cue = "|ideas?|brainstorm|suggest|advice|tips|how do i|how to|what kind|what should|help me)/i.test("
        if old_cue in t: t = t.replace(old_cue, new_cue, 1); changed = True
        else: warn('intent fix (2/2): question-cue anchor not found - remove "explain" from questionOrAdviceCue by hand')
        # a length like "60 seconds" / "৬০ সেকেন্ড" is a video brief
        old_ex = "const explicitCreateCue =\n    /("
        new_ex = "const explicitCreateCue =\n    /(\\d+\\s*(সেকেন্ড|মিনিট|sec|second|seconds|min|minute|minutes)|[০-৯]+\\s*(সেকেন্ড|মিনিট)|"
        if old_ex in t: t = t.replace(old_ex, new_ex, 1); changed = True
        else: warn('intent fix: explicitCreateCue anchor not found')
        if changed: wr(p(rel), t); ok('intent classifier hardened (topics -> video; greetings/questions -> chat)')

# ---------------------------------------------------------------- 6. sanity
for rel in ['src/App.tsx', 'server.ts', 'server/orchestrator.ts', 'src/components/CreateView.tsx']:
    if os.path.exists(p(rel)) and re.search(r'^(<<<<<<<|>>>>>>>) ', rd(p(rel)), re.M): warn(f'{rel}: conflict markers present')
if not DRY:
    for f, k in [('server/orchestrator.ts', 'paintScenes'), ('server/orchestrator.ts', 'uniquifyScreenText'), ('server/orchestrator.ts', 'scoreScenes'),
                 ('server/orchestrator.ts', 'enforceGlobalTitleUniqueness'), ('server.ts', "/api/agent/step"), ('server.ts', 'startAppReleaseFirestoreSync')]:
        if os.path.exists(p(f)) and k not in rd(p(f)): warn(f'LOST: "{k}" disappeared from {f} - restore from .studio-backup/{f}')
    ign = p('.gitignore')
    if os.path.exists(BACKUP) and (not os.path.exists(ign) or '.studio-backup' not in rd(ign)): print('NOTE .studio-backup/ holds originals; delete it (rm -rf .studio-backup incoming) before committing')
if DRY: print('NOTE dry-run writes nothing, so WARNs from steps that depend on an earlier (unwritten) step are expected here.')
print('\nDONE' + (f' with {warns} WARN - read them above' if warns else ' - all steps applied'))
print('Next: npm ci && npm run lint && npm test && node scripts/render-check.mjs')
sys.exit(1 if warns else 0)

