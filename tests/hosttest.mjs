// dsh-unslop — host-half test with a stub ctx (no DeepSeek Harness). Verifies that apply()
// registers the six host tools plus the four bridged MCP tools, that every registration carries a
// per-session `when` gate, that the gate stays closed until that session enables a tier, and that a
// bridged call (unslop_read) round-trips through the real server.
//
//   node tests/hosttest.mjs

import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

// Keep the skill install out of the real ~/.dsh
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-unslop-home-'))
process.env.DSH_HOME = tmpHome

const { apply } = await import(pathToFileURL(path.resolve(HERE, '..', 'host', 'index.js')).href)

let passed = 0
let failed = 0
const ok = (name, cond, detail = '') => {
  if (cond) { passed += 1; console.log(`  ok   ${name}`) }
  else { failed += 1; console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`) }
}

const registered = new Map()
const disposers = []
const effects = []
const ctx = {
  // Capture the registration options: the per-session gate is the whole point of this suite.
  tools: {
    register(def, options) {
      const entry = { ...def, when: options && options.when }
      registered.set(def.name, entry)
      const dispose = () => registered.delete(def.name)
      disposers.push(dispose)
      return dispose
    },
  },
  inject(_names, cb) { /* workingDirectory absent — base dir falls back to cwd */ },
  effect(fn, _label) { const cleanup = fn(); effects.push(cleanup) },
}

// Seed the exact 0.6.5 coupling fingerprint before apply(): bridge.json without `updatedBy`, off, and a
// legacy design.json whose tier is off. The boot migration must repair this once.
const installRoot = path.join(tmpHome, 'plugins-data', 'unslop')
fs.mkdirSync(installRoot, { recursive: true })
fs.writeFileSync(path.join(installRoot, 'bridge.json'), `${JSON.stringify({ enabled: false, allow: [], updatedAt: '2026-12-04T22:09:18.344Z' }, null, 2)}\n`)
fs.writeFileSync(path.join(installRoot, 'design.json'), `${JSON.stringify({ mode: 'off', updatedAt: '2026-12-04T22:09:18.343Z' }, null, 2)}\n`)

apply(ctx, { installSkillOnBoot: true })

// Wait for the async MCP client start inside the effect to settle.
const deadline = Date.now() + 15_000
while (Date.now() < deadline && registered.size < 10) await new Promise((r) => setTimeout(r, 100))

const agentOf = (id) => ({ agent: { id, session: null } })
const gateOf = (name) => registered.get(name) && registered.get(name).when
const admits = (name, sessionId) => {
  const gate = gateOf(name)
  return typeof gate === 'function' ? gate(agentOf(sessionId)) : null
}

ok('host tool unslop_status registered', registered.has('unslop_status'))
ok('host tool unslop_deps registered', registered.has('unslop_deps'))
ok('host tool unslop_surface registered', registered.has('unslop_surface'))
ok('host tool unslop_detect registered', registered.has('unslop_detect'))
ok('host tool unslop_theme registered', registered.has('unslop_theme'))
ok('host tool unslop_mode registered', registered.has('unslop_mode'))
ok('mcp tool unslop_read registered', registered.has('mcp__unslop__unslop_read'), [...registered.keys()].join(','))
ok('all ten tools registered', registered.size === 10, String(registered.size))
ok('every registration carries a when gate', [...registered.values()].every((d) => typeof d.when === 'function'), [...registered.keys()].join(','))
ok('skill installed to DSH_HOME', fs.existsSync(path.join(tmpHome, 'skills', 'unslop', 'SKILL.md')))
ok('skill keeps the CC BY credit', (() => {
  try { return /@heydamir/.test(fs.readFileSync(path.join(tmpHome, 'skills', 'unslop', 'SKILL.md'), 'utf8')) } catch { return false }
})())
ok('skill tells the model that absent tools mean the session is off', (() => {
  try { return /absent from this session's tool list/.test(fs.readFileSync(path.join(tmpHome, 'skills', 'unslop', 'SKILL.md'), 'utf8')) } catch { return false }
})())
ok('MODE.md calls itself a hint, not authority', (() => {
  try { return /hint, not authority/.test(fs.readFileSync(path.join(tmpHome, 'skills', 'unslop', 'MODE.md'), 'utf8')) } catch { return false }
})())

// ---- 0.6.7 migration: the 0.6.5 tier → surface coupling ---------------------------------
const bridgeFile = path.join(installRoot, 'bridge.json')
const bridgeAfterBoot = JSON.parse(fs.readFileSync(bridgeFile, 'utf8'))
ok('boot migrates the legacy surface coupling', bridgeAfterBoot.enabled === true && bridgeAfterBoot.updatedBy === 'migration-0.6.7', JSON.stringify(bridgeAfterBoot))
ok('migration leaves every tool allowed', Array.isArray(bridgeAfterBoot.allow) && bridgeAfterBoot.allow.length === 0, JSON.stringify(bridgeAfterBoot.allow))

// ---- per-session admission ---------------------------------------------------------------
ok('fresh session admits no unslop tool', ['unslop_status', 'mcp__unslop__unslop_read'].every((n) => admits(n, 'sess-a') === false))
ok('no agent at all admits nothing', gateOf('unslop_status')({}) === false)

try {
  const mode = await registered.get('unslop_mode').execute({ mode: 'unslop' }, agentOf('sess-a'))
  ok('unslop_mode switches the calling session', mode.mode === 'unslop' && mode.sessionId === 'sess-a', JSON.stringify(mode))
  ok('enabled session admits the host tools', admits('unslop_status', 'sess-a') === true)
  ok('enabled session admits the bridged tools', admits('mcp__unslop__unslop_read', 'sess-a') === true)
  ok('a different session stays off', admits('unslop_status', 'sess-b') === false)
  ok('a different session stays off (bridged)', admits('mcp__unslop__unslop_read', 'sess-b') === false)

  const readA = await registered.get('unslop_mode').execute({}, agentOf('sess-a'))
  const readB = await registered.get('unslop_mode').execute({}, agentOf('sess-b'))
  ok('reading reports per-session tiers', readA.mode === 'unslop' && readB.mode === 'off', `${readA.mode} vs ${readB.mode}`)
  ok('counts are per session', readA.mcp.visible === 4 && readB.mcp.visible === 0, JSON.stringify({ a: readA.mcp, b: readB.mcp }))
} catch (error) {
  failed += 1
  console.error(`  FAIL per-session switch: ${error.message}`)
}

// ---- bridged round-trip ------------------------------------------------------------------
try {
  const def = registered.get('mcp__unslop__unslop_read')
  const result = await def.execute({ name: 'tokens' }, agentOf('sess-a'))
  const text = (result.content || []).map((b) => b.text).join('\n')
  ok('bridged unslop_read returns tokens', result.ok !== false && text.length > 500, `${text.length} chars`)
  const rendered = def.output.render({ name: 'tokens' }, result)
  ok('bridged tool renders text blocks', Array.isArray(rendered) && rendered[0].type === 'text')
} catch (error) {
  failed += 1
  console.error(`  FAIL bridged call: ${error.message}`)
}

// ---- status tool shape -------------------------------------------------------------------
try {
  const status = await registered.get('unslop_status').execute({}, agentOf('sess-a'))
  ok('status reports references count = 15', status.references === 15, String(status.references))
  ok('status reports mcp running', status.mcp.running === true)
  ok('status reports this session tier', status.design.mode === 'unslop' && status.design.sessionId === 'sess-a', JSON.stringify(status.design))
  ok('status reports this session visibility', status.mcp.visible === 4 && status.mcp.total === 4, JSON.stringify(status.mcp))
  const idle = await registered.get('unslop_status').execute({}, agentOf('sess-b'))
  ok('status of an off session shows zero tools', idle.design.mode === 'off' && idle.mcp.visible === 0, JSON.stringify(idle.mcp))
} catch (error) {
  failed += 1
  console.error(`  FAIL status tool: ${error.message}`)
}

// ---- surface tiers stay global, admission stays per session ------------------------------
try {
  const surf = registered.get('unslop_surface')
  const core = await surf.execute({ surface: 'core' }, agentOf('sess-a'))
  ok('surface core -> 2/4 admitted', core.mcp.admitted === 2 && core.mcp.total === 4, JSON.stringify(core.mcp))
  ok('surface writes are stamped so the migration never re-runs', JSON.parse(fs.readFileSync(bridgeFile, 'utf8')).updatedBy === 'surface')
  ok('core keeps unslop_read', admits('mcp__unslop__unslop_read', 'sess-a') === true)
  ok('core drops unslop_snapshot', admits('mcp__unslop__unslop_snapshot', 'sess-a') === false)
  const all = await surf.execute({ surface: 'all' }, agentOf('sess-a'))
  ok('surface all -> 4 admitted', all.mcp.admitted === 4, JSON.stringify(all.mcp))
  ok('all restores unslop_snapshot', admits('mcp__unslop__unslop_snapshot', 'sess-a') === true)
} catch (error) {
  failed += 1
  console.error(`  FAIL surface switch: ${error.message}`)
}

// ---- switching one session off leaves the other alone -----------------------------------
try {
  const offA = await registered.get('unslop_mode').execute({ mode: 'off' }, agentOf('sess-a'))
  ok('mode off clears the session', offA.mode === 'off' && offA.enabled === false, JSON.stringify(offA))
  ok('off session admits nothing again', admits('unslop_status', 'sess-a') === false)
  const mode3 = await registered.get('unslop_mode').execute({ mode: 'md3e' }, agentOf('sess-b'))
  ok('the other session switches independently', mode3.mode === 'md3e' && admits('mcp__unslop__unslop_read', 'sess-b') === true)
  ok('the first session stays off', admits('unslop_status', 'sess-a') === false)
} catch (error) {
  failed += 1
  console.error(`  FAIL isolation: ${error.message}`)
}

for (const cleanup of effects) { try { cleanup?.() } catch { /* ignore */ } }
try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch { /* ignore */ }

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
