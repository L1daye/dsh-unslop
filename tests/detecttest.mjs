// dsh-unslop — unit test for the deterministic detector (mcp/detect.mjs). No Harness, no browser.
//   node tests/detecttest.mjs

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const { scanPath, normalizeImpeccable } = await import(pathToFileURL(path.resolve(HERE, '..', 'mcp', 'detect.mjs')).href)

let pass = 0, fail = 0
const ok = (n, c, d = '') => { if (c) { pass++; console.log(`  ok   ${n}`) } else { fail++; console.error(`  FAIL ${n}${d ? ' — ' + d : ''}`) } }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unslop-detect-'))
const sloppy = `<!doctype html><html><body>
<div class="bg-gradient-to-r from-purple-500 to-blue-600 shadow-[0_0_20px_rgba(139,92,246,0.5)]">
  <h1 class="bg-clip-text text-transparent font-extrabold">Welcome back 🚀</h1>
  <span class="uppercase tracking-widest text-[10px]">NAVIGATION</span>
  <button class="hover:scale-105 transition-all animate-pulse rounded-full">Get started! ✨</button>
  <p class="mt-[13px]">Supercharge your workflow</p>
</div></body></html>`
const clean = `<!doctype html><html><body>
<main class="mx-auto max-w-3xl p-6"><h1>October report</h1>
<p>Revenue was up 12% vs last month.</p><button>Export</button></main>
</body></html>`
// hand-written CSS the old (Tailwind-utility) rules missed — the 3 named blind spots:
const cssHand = `<!doctype html><html><head><style>
.glass{backdrop-filter:blur(8px)}
.stat-card:hover{transform:scale(1.05)}
.logo{background:linear-gradient(135deg,#7c3aed,#2563eb)}
</style></head><body><div class="glass">x</div></body></html>`
// same rule on 3 adjacent lines -> must merge to one issue (count 3)
const merged = `<div class="text-[10px]">a</div>\n<div class="text-[10px]">b</div>\n<div class="text-[10px]">c</div>\n`
// file-level: mixed money formats
const money = `<span>$390.00</span><span>$29</span>`

fs.writeFileSync(path.join(dir, 'sloppy.html'), sloppy)
fs.writeFileSync(path.join(dir, 'clean.html'), clean)
fs.writeFileSync(path.join(dir, 'csshand.html'), cssHand)
fs.writeFileSync(path.join(dir, 'merged.html'), merged)
fs.writeFileSync(path.join(dir, 'money.html'), money)
fs.mkdirSync(path.join(dir, 'node_modules', 'x'), { recursive: true })
fs.writeFileSync(path.join(dir, 'node_modules', 'x', 'bad.html'), sloppy)

try {
  const before = scanPath(dir)
  ok('scan finds files, skips node_modules', before.files === 5, `files=${before.files}`)
  ok('sloppy score < 100 and > 0 (saturating, not floored)', before.score < 100 && before.score > 0, `score=${before.score}`)
  ok('detects gradient-surface', (before.counts['gradient-surface'] || 0) >= 1)
  ok('detects gradient family (surface/text)', ((before.counts['gradient-surface'] || 0) + (before.counts['gradient-text'] || 0) + (before.counts['gradient-wordmark'] || 0)) >= 1)
  ok('detects emoji-icon', (before.counts['emoji-icon'] || 0) >= 1)

  const cleanScan = scanPath(path.join(dir, 'clean.html'))
  ok('clean file score = 100', cleanScan.score === 100 && cleanScan.issueCount === 0, `score=${cleanScan.score} n=${cleanScan.issueCount}`)

  // blind-spot fixes: hand-written CSS now detected
  const css = scanPath(path.join(dir, 'csshand.html'))
  ok('blind spot: backdrop-filter -> glass-card', (css.counts['glass-card'] || 0) >= 1)
  ok('blind spot: :hover transform:scale -> hover-scale', (css.counts['hover-scale'] || 0) >= 1)
  ok('blind spot: .logo linear-gradient -> gradient rule', (css.counts['gradient-wordmark'] || 0) >= 1 || (css.counts['gradient-surface'] || 0) >= 1)

  // merge: 3 adjacent tiny-text hits -> 1 issue with count 3
  const mg = scanPath(path.join(dir, 'merged.html'))
  const tiny = mg.issues.find((i) => i.rule === 'tiny-text')
  ok('adjacent same-rule merged to one issue', tiny && tiny.count === 3, tiny ? `count=${tiny.count}` : 'not found')

  // file-level rule
  const mo = scanPath(path.join(dir, 'money.html'))
  ok('file-level: mixed money formats detected', (mo.counts['mixed-number-format'] || 0) >= 1)

  // regression: a uniform two-decimal page must NOT be flagged. `[\d,]*` backtracks, so the old
  // negative-lookahead pair counted `$18,472.60` as an integer too.
  const uniform = `<span>$18,472.60</span><span>$1,284.40</span><span>$49.00</span>`
  const intOnly = `<span>$49</span><span>$8</span>`
  fs.writeFileSync(path.join(dir, 'uniform.html'), uniform)
  fs.writeFileSync(path.join(dir, 'intonly.html'), intOnly)
  ok('uniform decimals NOT flagged as mixed', (scanPath(path.join(dir, 'uniform.html')).counts['mixed-number-format'] || 0) === 0)
  ok('all-integer page NOT flagged as mixed', (scanPath(path.join(dir, 'intonly.html')).counts['mixed-number-format'] || 0) === 0)
  fs.writeFileSync(path.join(dir, 'real-mixed.html'), uniform + intOnly)
  ok('genuinely mixed still flagged', (scanPath(path.join(dir, 'real-mixed.html')).counts['mixed-number-format'] || 0) >= 1)

  const norm = normalizeImpeccable({ results: [
    { file: 'a.tsx', line: 3, rule: 'gradient-text', severity: 'P0', message: 'gradient text' },
    { file: 'a.tsx', line: 9, rule: 'tiny-font', severity: 'P3', message: 'tiny' },
  ] }, dir)
  ok('normalizeImpeccable maps results', norm.engine === 'impeccable' && norm.issueCount === 2 && norm.score < 100, `n=${norm.issueCount} score=${norm.score}`)
  ok('normalizeImpeccable severity mapping', norm.issues[0].sev === 'high' && norm.issues[1].sev === 'low')

  // ---- md3e profile: token compliance, not leniency -------------------------------------
  const m3eDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unslop-m3e-'))
  // A page that *looks* bold and M3E-ish but has no token layer -> must be caught.
  const fakeM3e = `<!doctype html><html><head><style>
.hero{background:linear-gradient(135deg,#6750a4,#7d5260);border-radius:20px;box-shadow:0 0 30px rgba(103,80,164,.6)}
h1{font-weight:900;font-size:40px;text-transform:uppercase}
.btn{border-radius:9999px;transition:all .3s}
.spin{animation:spin 2s linear infinite}
</style></head><body><div class="hero">🚀 Launch</div></body></html>`
  // A compliant M3E page: every value traces to a token, three accents do work, and the entrance is
  // staggered. (The earlier version of this fixture used one accent and no delay — compliance-clean
  // but quiet, which the expressiveness rules now correctly catch.)
  const realM3e = `<!doctype html><html><head><style>
:root{
--md-sys-color-primary:#1f6a4e;--md-sys-color-secondary:#4d6357;--md-sys-color-tertiary:#3d6373;
--md-sys-color-surface-container:#eaefea;
--md-sys-shape-corner-medium:12px;--md-sys-typescale-title-large-size:22px;
--md-sys-typescale-title-large-weight:400;--md-sys-motion-spatial-default-duration:400ms;
}
.hero{background:var(--md-sys-color-primary);border-radius:var(--md-sys-shape-corner-medium);padding:24px}
.meta{background:var(--md-sys-color-secondary);color:var(--md-sys-color-secondary)}
.chart{background:var(--md-sys-color-tertiary);border-color:var(--md-sys-color-tertiary)}
h1{font-size:var(--md-sys-typescale-title-large-size);font-weight:var(--md-sys-typescale-title-large-weight)}
.btn{border-radius:var(--md-sys-shape-corner-medium);transition:background-color var(--md-sys-motion-spatial-default-duration);transition-delay:40ms}
</style></head><body><div class="hero"><h1>Launch</h1><button class="btn">Go</button></div></body></html>`
  fs.writeFileSync(path.join(m3eDir, 'fake.html'), fakeM3e)
  fs.writeFileSync(path.join(m3eDir, 'real.html'), realM3e)

  const fakeM = scanPath(path.join(m3eDir, 'fake.html'), { profile: 'md3e' })
  ok('md3e: fake M3E (no token layer) scores low', fakeM.score < 40, `score=${fakeM.score}`)
  ok('md3e: catches missing color roles', (fakeM.counts['m3e-no-color-roles'] || 0) >= 1)
  ok('md3e: catches missing type roles', (fakeM.counts['m3e-no-type-roles'] || 0) >= 1)
  ok('md3e: catches hue-to-hue gradient', (fakeM.counts['m3e-gradient-hues'] || 0) >= 1)
  ok('md3e: catches off-scale radius (20px)', (fakeM.counts['m3e-radius-offscale'] || 0) >= 1)
  ok('md3e: catches 900 weight', (fakeM.counts['m3e-weight-offscale'] || 0) >= 1)
  ok('md3e: catches uppercase label', (fakeM.counts['m3e-uppercase'] || 0) >= 1)
  ok('md3e: catches infinite animation', (fakeM.counts['m3e-infinite-anim'] || 0) >= 1)
  ok('md3e: catches transition:all', (fakeM.counts['m3e-transition-all'] || 0) >= 1)
  ok('md3e: catches emoji icon', (fakeM.counts['m3e-emoji'] || 0) >= 1)

  const realM = scanPath(path.join(m3eDir, 'real.html'), { profile: 'md3e' })
  ok('md3e: compliant page scores 100', realM.score === 100 && realM.issueCount === 0, `score=${realM.score} n=${realM.issueCount}`)
  // same compliant page under the neutral profile: M3E-legal values must not be fatal there either
  const realD = scanPath(path.join(m3eDir, 'real.html'))
  ok('md3e page also clean under default profile', realD.score >= 90, `score=${realD.score}`)
  // profiles use different rule sets
  ok('profiles use different rule sets', (scanPath(path.join(m3eDir, 'fake.html')).counts['m3e-no-color-roles'] || 0) === 0)

  // ---- expressiveness: what the score can and cannot see -------------------------------
  // Section G is a ceiling, not a checklist: one accent and no stagger are complete answers. The only
  // honest mechanical floor is "is there an emphasis slot at all" — so m3e-mono-accent fires solely on a
  // page with zero accent roles, and m3e-no-stagger was retired. That rule turned "add a stagger" into a
  // requirement, which is exactly how expressive turns into busy.
  const tokenBase = `--md-sys-color-primary:#875200;--md-sys-color-secondary:#775836;--md-sys-color-tertiary:#00658b;` +
    `--md-sys-color-surface:#fff8f6;--md-sys-color-on-surface:#241916;` +
    `--md-sys-typescale-title-large-size:22px;--md-sys-shape-corner-md:12px;--md-sys-motion-spatial-default:350ms;`
  // Compliant, one accent doing a job, one entrance with no stagger — a complete answer, not a defect.
  const quiet = `<!doctype html><html><head><style>
:root{${tokenBase}}
.a{background:var(--md-sys-color-primary);border-radius:var(--md-sys-shape-corner-md);transition:color var(--md-sys-motion-spatial-default)}
.b{color:var(--md-sys-color-primary)}
@keyframes rise{from{opacity:0}}
.c{animation:rise var(--md-sys-motion-spatial-default) both}
</style></head><body><div class="a b c">42.6</div></body></html>`
  // Same tokens, but three accents doing work and a staggered entrance.
  const expressive = `<!doctype html><html><head><style>
:root{${tokenBase}}
.a{background:var(--md-sys-color-primary);transition:color var(--md-sys-motion-spatial-default);transition-delay:40ms}
.b{color:var(--md-sys-color-primary)}
.c{background:var(--md-sys-color-secondary);color:var(--md-sys-color-secondary)}
.d{background:var(--md-sys-color-tertiary);border-color:var(--md-sys-color-tertiary)}
.e{color:var(--md-sys-color-tertiary)}
</style></head><body><div class="a b c d e">42.6</div></body></html>`
  // Same tokens, but nothing in the accent slots at all: the one thing the score can honestly catch.
  const flat = `<!doctype html><html><head><style>
:root{${tokenBase}}
.a{color:var(--md-sys-color-on-surface);background:var(--md-sys-color-surface);border-radius:var(--md-sys-shape-corner-md)}
</style></head><body><div class="a">42.6</div></body></html>`
  fs.writeFileSync(path.join(m3eDir, 'quiet.html'), quiet)
  fs.writeFileSync(path.join(m3eDir, 'expressive.html'), expressive)
  fs.writeFileSync(path.join(m3eDir, 'flat.html'), flat)

  const quietScan = scanPath(path.join(m3eDir, 'quiet.html'), { profile: 'md3e' })
  ok('one accent is a complete answer (no mono-accent)', (quietScan.counts['m3e-mono-accent'] || 0) === 0)
  ok('stagger is optional (no-stagger rule retired)', (quietScan.counts['m3e-no-stagger'] || 0) === 0)
  ok('quiet page still scores well on compliance', quietScan.score >= 70, `score=${quietScan.score}`)

  const expScan = scanPath(path.join(m3eDir, 'expressive.html'), { profile: 'md3e' })
  ok('expressive page does NOT fire mono-accent', (expScan.counts['m3e-mono-accent'] || 0) === 0)
  ok('expressive page scores 100', expScan.score === 100, `score=${expScan.score}`)

  const flatScan = scanPath(path.join(m3eDir, 'flat.html'), { profile: 'md3e' })
  ok('a page with no accent slot at all fires mono-accent', (flatScan.counts['m3e-mono-accent'] || 0) >= 1)
  ok('retired rule stays retired on every fixture', ['quiet', 'expressive', 'flat']
    .every((f) => (scanPath(path.join(m3eDir, f + '.html'), { profile: 'md3e' }).counts['m3e-no-stagger'] || 0) === 0))
  ok('expressiveness rules do not leak into the default profile', (scanPath(path.join(m3eDir, 'flat.html')).counts['m3e-mono-accent'] || 0) === 0)
  try { fs.rmSync(m3eDir, { recursive: true, force: true }) } catch {}
} catch (e) {
  fail++; console.error('  FAIL exception: ' + e.message)
} finally {
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
