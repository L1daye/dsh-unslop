// dsh-unslop — Host half.
//
// A thin dsh adapter over the standalone unslop MCP server (mcp/server.mjs). It owns:
//   - the MCP client (host/mcp-client.js) that spawns `node mcp/server.mjs`, whose four tools
//     (unslop_references / unslop_read / unslop_snapshot / unslop_story) it registers as
//     mcp__unslop__<tool>, filtered by the tool surface in <DSH_HOME>/plugins-data/unslop/bridge.json
//   - three direct host tools: unslop_status (probe), unslop_deps (Playwright/ffmpeg helper) and
//     unslop_surface (read/switch the tool surface)
//   - the workflow skill, installed into <DSH_HOME>/skills/unslop/ (SKILL.md + references + scripts)
//   - the authenticated management routes the composer chip reads:
//       GET  /unslop/api/token     bootstrap token (loopback + connection admission only)
//       GET  /unslop/api/surface   current surface + visible/total
//       POST /unslop/api/surface   { surface } | { enabled, allow }
//       GET  /unslop/api/status    light status for the chip / page
//
// No external binary to download: everything ships in this package and runs on the Node the
// Harness already uses. The heavy tools (snapshot needs Playwright+Chromium, story needs ffmpeg)
// are optional and probed on demand, not required to load.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createUnslopClient } from './mcp-client.js'
import { createSessionStore, MODES as SESSION_MODES } from './session-state.js'
import { createHttpAuth, guarded, readJsonBody, sendJson } from './http-util.js'
import { scanPath, normalizeImpeccable, scoreItems } from '../mcp/detect.mjs'
// 0.3.0+ hosts ship AgentToolRegistry through @deepseek-ai/dsh-tools/pipeline; a checkout without the
// host package cannot resolve it, so a contract-equivalent local implementation is the fallback.
let HostAgentToolRegistry = null
try {
  const pipeline = await import('@deepseek-ai/dsh-tools/pipeline')
  HostAgentToolRegistry = pipeline && typeof pipeline.AgentToolRegistry === 'function' ? pipeline.AgentToolRegistry : null
} catch { /* host package unavailable: fall through to the local registry */ }

function localAgentToolRegistry() {
  const entries = new Map()
  const added = new WeakMap()
  return {
    register(tool) {
      if (!tool || typeof tool.name !== 'string' || !tool.name) throw new Error('tool definition needs a name')
      if (entries.has(tool.name)) throw new Error(`tool "${tool.name}" is already registered`)
      entries.set(tool.name, tool)
      return () => { if (entries.get(tool.name) === tool) entries.delete(tool.name) }
    },
    include() { return () => {} },
    get(name, scope) {
      if (scope !== undefined && added.get(scope)?.has(name) !== true) return undefined
      return entries.get(name)
    },
    getAll(scope) {
      const all = [...entries.values()]
      if (scope === undefined) return all
      const names = added.get(scope)
      return names === undefined ? [] : all.filter((tool) => names.has(tool.name))
    },
    set(agent, names) {
      const unknown = names.filter((name) => !entries.has(name))
      if (unknown.length > 0) throw new Error(`cannot add unregistered tool${unknown.length > 1 ? 's' : ''} ${unknown.map((name) => `"${name}"`).join(', ')} to an Agent`)
      added.set(agent, new Set(names))
    },
  }
}

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PACKAGE_DIR = path.resolve(HERE, '..')
const SKILL_SRC = path.join(PACKAGE_DIR, 'skills', 'unslop')
const SERVER = path.join(PACKAGE_DIR, 'mcp', 'server.mjs')
const NODE = process.execPath

const IS_WINDOWS = process.platform === 'win32'
const HOME = process.env.USERPROFILE || process.env.HOME || os.homedir()
const DSH_HOME = process.env.DSH_HOME && process.env.DSH_HOME.trim()
  ? path.resolve(process.env.DSH_HOME.trim())
  : path.join(HOME, '.dsh')
const SKILL_ROOT = path.join(DSH_HOME, 'skills', 'unslop')
const INSTALL_ROOT = path.join(DSH_HOME, 'plugins-data', 'unslop')
const BRIDGE_FILE = path.join(INSTALL_ROOT, 'bridge.json')
const TOKEN_FILE = path.join(INSTALL_ROOT, 'http.token')
const BASELINE_FILE = path.join(INSTALL_ROOT, 'detect-baseline.json')
// Per-session tiers live here. design.json from 0.6.x is deliberately ignored: it encoded a global
// tier, and honouring it would re-enable unslop in every conversation at once. It is still read by the
// 0.6.7 migration below, which needs its fingerprint to recognise the old coupling.
const SESSIONS_FILE = path.join(INSTALL_ROOT, 'sessions.json')
const LEGACY_DESIGN_FILE = path.join(INSTALL_ROOT, 'design.json')
const sessions = createSessionStore(SESSIONS_FILE)

// Design language tiers, per session. `off` means the session sees no unslop tool at all; `unslop`
// and `md3e` admit every tool and only change which reference set the skill follows.
export const DESIGN_MODES = SESSION_MODES
const DESIGN_LABEL = { off: '关闭', unslop: '原版 unslop', md3e: 'Material 3 Expressive' }

// The session id an execution belongs to. Tools resolve it from the calling agent; HTTP routes take
// it from the query string or the body, because a route has no agent.
export function sessionIdOf(exec) {
  const direct = exec && exec.agent && typeof exec.agent.id === 'string' ? exec.agent.id : null
  if (direct) return direct
  const nested = exec && exec.agent && exec.agent.session && typeof exec.agent.session.id === 'string' ? exec.agent.session.id : null
  return nested
}

function readDesignMode(sessionId) {
  const record = sessions.describe(sessionId)
  return {
    sessionId: record.sessionId,
    mode: record.mode,
    label: DESIGN_LABEL[record.mode],
    enabled: record.enabled,
    updatedAt: record.updatedAt,
  }
}

function writeDesignMode(mode, sessionId) {
  const record = sessions.set(sessionId, mode)
  return {
    sessionId: record.sessionId,
    mode: record.mode,
    label: DESIGN_LABEL[record.mode],
    enabled: record.enabled,
    updatedAt: record.updatedAt,
  }
}

// The gate every tool registration carries. A session that never enabled unslop resolves to an empty
// tool set for that step, which is what "registered only in the sessions that turned it on" means.
const designGate = (sessionId) => sessions.isEnabled(sessionId)

// The skill is static text, so the active language is materialised next to it as MODE.md. The SKILL.md
// preamble tells the model to read it first, which makes a mode switch a one-file rewrite (no reinstall).
function writeSkillMode(mode) {
  const body = [
    `# Design language (last activated in this profile): ${mode} (${DESIGN_LABEL[mode]})`,
    '',
    'This file is a hint, not authority: the tier belongs to one session. If the unslop tools are absent from your tool list, this session is off — ignore this file and stop.',
    mode === 'md3e'
      ? 'This session runs **Material 3 Expressive**. Before any design work, call `unslop_read {name:"md3e-overview"}`, then read the sections you will touch (`md3e-color`, `md3e-typography`, `md3e-shape`, `md3e-motion`, `md3e-components`, `md3e-layout`) and audit with `md3e-audit`. Every value must come from a token in those docs. The generic `signs.md` / `tokens.md` are **not** the target language here. **Scope: unslop changes design, not the product** — building a new interface belongs to `dsh-m3e-mcp` (component catalogue) plus `m3e-studio` (brief). For colours, prefer the official `<m3e-theme>`; `unslop_theme` is an independent approximation and a same-named scheme can give a different result.'
      : mode === 'unslop'
        ? 'This session runs the **original unslop** method: audit with `signs.md`, get values from `tokens.md`, and apply the nine passes in the classic order.'
        : 'Design language is **off**: do not apply unslop or M3E guidance. The user has switched design assistance off for this session.',
    '',
    `Switch with \`unslop_mode {mode:"off|unslop|md3e"}\` (or the composer chip). The tier is per session: this file records the last activation in this profile, while \`unslop_status\` reports the tier of the session you are in. Current file value: **${mode}**.`,
  ].join('\n')
  try {
    fs.mkdirSync(SKILL_ROOT, { recursive: true })
    fs.writeFileSync(path.join(SKILL_ROOT, 'MODE.md'), body + '\n')
  } catch { /* best effort; the tool still reports the mode */ }
  return body
}

const SERVER_NAME = 'unslop'
const TOOL_PREFIX = 'mcp__unslop__'

// Three tool surfaces the chip offers. `all` is the server's own list; `core` is only the read-only
// research tools (cheap on context); `off` disables every mcp__unslop__* tool for the session.
export const SURFACES = {
  off: { enabled: false, allow: [] },
  core: { enabled: true, allow: ['unslop_references', 'unslop_read'] },
  all: { enabled: true, allow: [] },
}
const SURFACE_ORDER = ['off', 'core', 'all']

// ---- tiny OS helpers --------------------------------------------------------------------
const whichCache = new Map()
function which(name) {
  const cached = whichCache.get(name)
  if (cached && Date.now() - cached.at < 60_000) return cached.value
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  const exts = IS_WINDOWS ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean) : ['']
  let found = null
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext)
      try { if (fs.statSync(candidate).isFile()) { found = candidate; break } } catch { /* miss */ }
    }
    if (found) break
  }
  whichCache.set(name, { at: Date.now(), value: found })
  return found
}

function hasPlaywright() {
  const markers = [
    path.join(INSTALL_ROOT, 'node_modules', 'playwright'),
    path.join(INSTALL_ROOT, 'node_modules', 'playwright-core'),
    path.join(PACKAGE_DIR, 'node_modules', 'playwright'),
    path.join(PACKAGE_DIR, 'node_modules', 'playwright-core'),
    path.join(process.cwd(), 'node_modules', 'playwright'),
    path.join(process.cwd(), 'node_modules', 'playwright-core'),
  ]
  for (const marker of markers) {
    try { if (fs.statSync(marker).isDirectory()) return true } catch { /* miss */ }
  }
  return false
}

function run(command, args, options = {}) {
  const { cwd, timeoutMs = 120_000, signal, env } = options
  return new Promise((resolve) => {
    const started = Date.now()
    let stdout = ''
    let stderr = ''
    let child
    try {
      child = spawn(command, args, { cwd: cwd || undefined, env: env || process.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolve({ code: null, stdout, stderr: String(error?.message || error), ms: 0, error: String(error?.message || error) })
      return
    }
    let settled = false
    const finish = (code, errorMessage) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code, stdout: stdout.slice(0, 120_000), stderr: stderr.slice(0, 120_000), ms: Date.now() - started, ...(errorMessage ? { error: errorMessage } : {}) })
    }
    const kill = () => { try { child.kill('SIGTERM') } catch { /* gone */ } }
    const onAbort = () => kill()
    if (signal) { if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true }) }
    const timer = timeoutMs > 0 ? setTimeout(() => { kill(); finish(null, `timed out after ${timeoutMs} ms`) }, timeoutMs) : null
    timer?.unref?.()
    child.stdout.on('data', (c) => { stdout += c.toString() })
    child.stderr.on('data', (c) => { stderr += c.toString() })
    child.on('error', (e) => finish(null, String(e?.message || e)))
    child.on('close', (code) => finish(code))
  })
}

// ---- skill install: copy the whole skills/unslop tree, compose a dsh preamble into SKILL.md --
const SKILL_PREAMBLE = `<!-- dsh-unslop: this copy is installed and kept in sync by the DSH plugin. In DeepSeek
Harness the tools appear as mcp__unslop__*.
STEP 0 — check whether you actually have them. If unslop_status and the mcp__unslop__* tools are
absent from this session's tool list, unslop is switched off here: do not read reference files and
do not plan design work. Say so, ask the user to turn the design tier on with the composer chip
(or unslop_mode), then stop.
If they are present, call unslop_status first: it reports this session's tier and whether
Playwright/ffmpeg are available (needed only by snapshot and story), and unslop_deps says how to
install them.
FIRST read MODE.md in this skill folder: it names the active design language (off / unslop / md3e).
- mode=unslop -> the original method: audit with signs.md, values from tokens.md, nine passes.
- mode=md3e -> Material 3 Expressive: read md3e-overview, then read ONLY the chapters you need with unslop_read {name, outline:true} + {name, section:'...'} (the set is ~12.6k tokens; do not read it whole), audit with md3e-audit.
- mode=off -> do not apply design guidance.
Read references with the unslop_read tool rather than opening files. For a quantified before/after,
call unslop_detect {path, action:"baseline"} before fixing and {action:"compare"} after; it uses the
impeccable CLI if installed, else a built-in rule engine.
unslop by Damir Sokolovsky (@heydamir), CC BY 4.0 — keep this credit. -->
`

function composeSkill(source) {
  const match = /^(---\r?\n[\s\S]*?\r?\n---\r?\n)/.exec(source)
  if (!match) return `${SKILL_PREAMBLE}\n${source}`
  return `${match[1]}\n${SKILL_PREAMBLE}\n${source.slice(match[1].length)}`
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name)
    const to = path.join(dst, entry.name)
    if (entry.isDirectory()) copyDir(from, to)
    else fs.copyFileSync(from, to)
  }
}

function installSkill(report = []) {
  try {
    if (!fs.existsSync(path.join(SKILL_SRC, 'SKILL.md'))) {
      report.push('skill sources are missing from the package')
      return { ok: false, dir: SKILL_ROOT, report }
    }
    fs.mkdirSync(SKILL_ROOT, { recursive: true })
    copyDir(SKILL_SRC, SKILL_ROOT)
    const installed = path.join(SKILL_ROOT, 'SKILL.md')
    fs.writeFileSync(installed, composeSkill(fs.readFileSync(installed, 'utf8')))
    writeSkillMode(sessions.lastActivated())
    report.push(`wrote ${SKILL_ROOT}`)
    return { ok: true, dir: SKILL_ROOT, report }
  } catch (error) {
    report.push(`cannot write the skill: ${String(error?.message || error)}`)
    return { ok: false, dir: SKILL_ROOT, report }
  }
}

// ---- surface: bridge.json is the single switch, read before registering MCP tools -------------
function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return null }
}

function readSurface() {
  const parsed = readJsonFile(BRIDGE_FILE)
  const enabled = !(parsed && parsed.enabled === false)
  const allow = parsed && Array.isArray(parsed.allow) ? parsed.allow.filter((entry) => typeof entry === 'string') : []
  let name = 'all'
  if (!enabled) name = 'off'
  else if (allow.length === 0) name = 'all'
  else {
    for (const [key, value] of Object.entries(SURFACES)) {
      if (!value.enabled || key === 'off') continue
      if (value.allow.slice().sort().join(',') === allow.slice().sort().join(',')) { name = key; break }
    }
  }
  return { surface: name, enabled, allow }
}

function writeSurface(patch) {
  const next = { enabled: patch.enabled !== false, allow: Array.isArray(patch.allow) ? patch.allow : [] }
  fs.mkdirSync(INSTALL_ROOT, { recursive: true })
  fs.writeFileSync(BRIDGE_FILE, `${JSON.stringify({ ...next, updatedAt: new Date().toISOString(), updatedBy: 'surface' }, null, 2)}\n`)
  return readSurface()
}

// 0.6.5 coupled the design tier to the global tool surface: switching the tier to off wrote
// {enabled:false} into bridge.json. 0.6.6 removed the coupling but could not un-write that file, so an
// upgraded profile opens a tier and still sees 0/4. Migrate once on boot, and only on the coupling's
// exact fingerprint: no `updatedBy` (0.6.5 never wrote one), enabled:false, and a legacy design.json
// whose tier is off. A surface the user switched off on purpose either carries `updatedBy` (0.6.7+)
// or a design.json tier that is not off, so it is left alone.
function migrateLegacySurface() {
  const bridge = readJsonFile(BRIDGE_FILE)
  if (!bridge || bridge.updatedBy) return null
  if (bridge.enabled !== false) return null
  const legacy = readJsonFile(LEGACY_DESIGN_FILE)
  if (!legacy || legacy.mode !== 'off') return null
  const next = {
    enabled: true,
    allow: Array.isArray(bridge.allow) ? bridge.allow : [],
    updatedAt: new Date().toISOString(),
    updatedBy: 'migration-0.6.7',
  }
  fs.mkdirSync(INSTALL_ROOT, { recursive: true })
  fs.writeFileSync(BRIDGE_FILE, `${JSON.stringify(next, null, 2)}\n`)
  return next
}

function compileAllow(allow) {
  return allow.map((pattern) => {
    const escaped = pattern.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp('^' + escaped + '$', 'i')
  })
}

function allowedNames(surface) {
  if (!surface.enabled) return () => false
  const matchers = compileAllow(surface.allow)
  if (matchers.length === 0) return () => true
  return (name) => matchers.some((matcher) => matcher.test(name))
}

// ---- base directory ---------------------------------------------------------------------
export const inject = ['tools']

let workingDirectoryService = null

export function resolveBaseDirInfo(settings, exec) {
  try {
    const session = exec && exec.agent ? exec.agent.session : null
    if (session && workingDirectoryService && typeof workingDirectoryService.get === 'function') {
      const dir = workingDirectoryService.get(session)
      if (typeof dir === 'string' && dir) return { dir, source: 'session' }
    }
  } catch { /* service absent */ }
  if (settings && settings.projectDir) return { dir: settings.projectDir, source: 'projectDir' }
  return { dir: process.cwd(), source: 'cwd' }
}
export function resolveBaseDir(settings, exec) {
  return resolveBaseDirInfo(settings, exec).dir
}

// ---- tools ------------------------------------------------------------------------------
function statusTool(settings, hooks) {
  return {
    name: 'unslop_status',
    description:
      'Report the unslop plugin: Node version, whether the MCP server is running and how many tools it serves on the current surface, whether the workflow skill is installed, and whether the optional heavy tools (Playwright for snapshot, ffmpeg for story) are available. Read-only.',
    parameters: { type: 'object', properties: {} },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const lines = [
          `unslop: MCP ${v.mcp.running ? 'running' : 'NOT RUNNING'} — ${v.mcp.visible}/${v.mcp.total} tools on surface "${v.surface}"${v.mcp.serverVersion ? ` (server ${v.mcp.serverVersion})` : ''}`,
          `  design: ${v.design ? v.design.mode : 'off'}${v.design ? ` (${DESIGN_LABEL[v.design.mode]})` : ''}${v.design && v.design.sessionId ? ` for session ${String(v.design.sessionId).slice(0, 8)}…` : ' — no session context, so no tool is admitted'}`,
          `  node: ${v.node}`,
          `  skill: ${v.skill.installed ? v.skill.dir : 'NOT INSTALLED'}`,
          `  playwright (snapshot): ${v.playwright ? 'found' : 'missing'}${v.ffmpeg ? '  ffmpeg (story): found' : '  ffmpeg (story): missing'}`,
          `  references: ${v.references}`,
        ]
        if (!v.playwright) lines.push('  note: snapshot/story need Playwright — call unslop_deps to install, or ignore if you only edit code.')
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(_args, exec) { return hooks.statusReport(sessionIdOf(exec)) },
  }
}

function depsTool(settings, hooks) {
  return {
    name: 'unslop_deps',
    description:
      'Check, and optionally install, the optional heavy tools: Playwright + Chromium (for unslop_snapshot) and ffmpeg (for unslop_story). With install:true it runs `npm install -D playwright` then `npx playwright install chromium` in the plugin directory. The core audit workflow needs none of this.',
    parameters: {
      type: 'object',
      properties: {
        install: { type: 'boolean', description: 'Actually install Playwright + Chromium (default false = report only).' },
        timeoutMs: { type: 'integer', description: 'Per-command timeout for the install (default 300000).' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const lines = [`playwright: ${v.playwright ? 'found' : 'missing'}   ffmpeg: ${v.ffmpeg ? 'found' : 'missing'}`]
        if (v.ran && v.ran.length) {
          for (const step of v.ran) lines.push(`  $ ${step.command} -> exit ${step.code ?? 'null'}${step.error ? ` (${step.error})` : ''}`)
        } else {
          lines.push('', `Installs into the persistent dir ${INSTALL_ROOT} (survives plugin redeploys):`, '  npm install --prefix <dir> playwright', '  npx playwright install chromium', `  # ffmpeg: ${IS_WINDOWS ? 'winget install Gyan.FFmpeg' : 'brew install ffmpeg'}`)
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const probe = () => ({ playwright: hasPlaywright(), ffmpeg: Boolean(which('ffmpeg')) })
      if (args?.install !== true) return { ...probe(), ran: [] }
      const timeoutMs = Number.isFinite(args?.timeoutMs) ? Math.max(10_000, Math.trunc(args.timeoutMs)) : 300_000
      const npm = which('npm')
      if (!npm) return { ...probe(), ran: [{ command: 'npm', code: null, error: 'npm is not on PATH' }] }
      fs.mkdirSync(INSTALL_ROOT, { recursive: true })
      const ran = []
      const a = await run(npm, ['install', '--prefix', INSTALL_ROOT, 'playwright', '--no-save', '--no-audit', '--no-fund'], { cwd: INSTALL_ROOT, timeoutMs, signal: exec?.signal })
      ran.push({ command: `npm install --prefix ${INSTALL_ROOT} playwright`, code: a.code, error: a.error })
      const npx = which('npx')
      if (npx) {
        const b = await run(npx, ['playwright', 'install', 'chromium'], { cwd: INSTALL_ROOT, timeoutMs: timeoutMs * 2, signal: exec?.signal })
        ran.push({ command: 'npx playwright install chromium', code: b.code, error: b.error })
      }
      whichCache.clear()
      return { ...probe(), ran }
    },
  }
}

function surfaceTool(settings, hooks) {
  return {
    name: 'unslop_surface',
    description:
      'Read or switch which unslop MCP tools this Harness can see. Tiers: "off" (no tools), "core" (unslop_references / unslop_read only), "all" (every tool, including unslop_snapshot and unslop_story). The surface is written to bridge.json and re-applied to the tool registry immediately — no restart, no reconnect. Call with no argument to read it, or pass an explicit allow list of glob patterns.',
    parameters: {
      type: 'object',
      properties: {
        surface: { type: 'string', enum: SURFACE_ORDER, description: 'Tier to switch to. Leave out to read the current one.' },
        allow: { type: 'array', items: { type: 'string' }, description: 'Explicit glob patterns instead of a tier, e.g. ["unslop_read","unslop_*"]. An empty list allows every tool.' },
        enabled: { type: 'boolean', description: 'With allow: false hides every tool (same as surface "off").' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const counts = v.mcp && v.mcp.total ? ` — visible ${v.mcp.visible ?? '?'}/${v.mcp.total}` : ''
        return [{ type: 'text', text: `unslop tool surface: ${v.surface}${v.allow.length ? ` = ${v.allow.join(', ')}` : ' (every tool)'}${counts}` }]
      },
    },
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec)
      let patch = null
      if (args && typeof args.surface === 'string') {
        const tier = Object.prototype.hasOwnProperty.call(SURFACES, args.surface) ? SURFACES[args.surface] : null
        if (!tier) throw new Error(`unknown surface "${args.surface}"; use one of ${SURFACE_ORDER.join(', ')}`)
        patch = tier
      } else if (args && Array.isArray(args.allow)) {
        patch = { enabled: args.enabled !== false, allow: args.allow.map(String) }
      } else if (args && args.enabled === false) {
        patch = SURFACES.off
      }
      if (patch) writeSurface(patch)
      hooks.applySurface(sessionId)
      // The registry holds a value snapshot per agent; sync the caller (exec.agent) so the change
      // reaches its next step without waiting for an agent/created round trip.
      if (exec && exec.agent) hooks.syncAgent(exec.agent)
      return { ...readSurface(), ...(sessionId ? { sessionId } : {}), mcp: hooks.registryCounts(sessionId), mcpTools: hooks.registryCounts(sessionId) }
    },
  }
}

// ---- design mode (3 tiers: off / unslop / md3e) -------------------------------------------
function modeTool(settings, hooks) {
  return {
    name: 'unslop_mode',
    description:
      'Read or switch the design language tier of THIS session. "off" (关闭): no design guidance and no unslop tool admitted to this session at all; "unslop" (原版 unslop): the original unslop method — audit with signs.md, values from tokens.md, nine passes; "md3e": Material 3 Expressive — the full md3e reference set (color roles/tonal palettes, 15 type roles, shape scale, spring motion, components, layout, audit checklist). The tier is per session: switching it here never changes another conversation, and a session that is off cannot call this or any other unslop tool — turn it on from the composer chip. Switching writes this session\'s record plus the global MODE.md hint; the tool set is re-resolved on the next step — no restart.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: DESIGN_MODES, description: 'Tier to switch to. Leave out to read the current one.' },
        sessionId: { type: 'string', description: 'Target session id when calling outside a session; ignored when the call comes from an agent.' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const mods = DESIGN_MODES.map((m) => (m === v.mode ? `[${DESIGN_LABEL[m]}]` : DESIGN_LABEL[m])).join(' · ')
        const counts = v.mcp && v.mcp.total ? `  tools ${v.mcp.visible ?? '?'}/${v.mcp.total}` : ''
        return [{ type: 'text', text: `unslop 设计档位：${DESIGN_LABEL[v.mode]}  (${mods})${counts}` }]
      },
    },
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec) || (args && typeof args.sessionId === 'string' ? args.sessionId.trim() : null)
      if (args && typeof args.mode === 'string') {
        if (!sessionId) throw new Error('unslop_mode needs a session: the tier is per session. Call it from an agent, or pass sessionId.')
        const next = writeDesignMode(args.mode, sessionId)
        writeSkillMode(next.mode)
        hooks.applySurface(sessionId)
        if (exec && exec.agent) hooks.syncAgent(exec.agent)
      }
      const current = readDesignMode(sessionId)
      return { ...current, modes: DESIGN_MODES, labels: DESIGN_LABEL, mcp: hooks.registryCounts(sessionId) }
    },
  }
}

// ---- theme generator (deterministic M3 / M3E palettes) -------------------------------------
function themeTool(settings) {
  return {
    name: 'unslop_theme',
    description:
      'Generate a Material 3 / M3E colour theme from one seed colour, deterministically, using Google\'s official color algorithm. Returns the 5 key palettes (13 tones each: 0-100), every colour role, and a ready-to-use CSS block with light + dark. Use this instead of picking palette values by hand: HCT is not something to estimate. Seeds come from the product world (ledger green, bank blue, paper, ink), never from a mood adjective. Schemes: expressive (M3E default, hue detaches from the seed), fidelity (keeps the brand hue closest), content, tonal-spot, vibrant, neutral, monochrome, rainbow, fruit-salad. Actions: summary (default) | palette (all tones) | css (the stylesheet) | write (save to a file under the project root). SCOPE: for M3E work the authority is the official <m3e-theme> web component (@m3e/web) — this tool is an independent approximation, a same-named scheme can differ (measured: seed #b03a2a "expressive" gives #ffb4a7 here and #ffb0a3 there), and it emits 49 roles where the component exposes 53. Prefer the component when it is available.',
    parameters: {
      type: 'object',
      properties: {
        seed: { type: 'string', description: 'Seed colour as 6-digit hex, e.g. "#0B57D0" or "146C4E". Required.' },
        scheme: { type: 'string', enum: ['expressive', 'fidelity', 'content', 'tonal-spot', 'vibrant', 'neutral', 'monochrome', 'rainbow', 'fruit-salad'], description: 'Palette scheme. Default "expressive" (the M3E scheme); use "fidelity" to keep a brand hue intact.' },
        dark: { type: 'boolean', description: 'Generate the dark mapping instead of light. action:"css"/"write" always emit both.' },
        contrast: { type: 'number', description: 'Contrast level from -1 (lowest) to 1 (highest), default 0.' },
        action: { type: 'string', enum: ['summary', 'palette', 'css', 'write'], description: 'summary (default) | palette | css | write.' },
        out: { type: 'string', description: 'For action:"write": file to write, relative to the project root (e.g. "src/theme.css").' },
      },
      required: ['seed'],
    },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const lines = []
        if (v.written) {
          lines.push(`unslop_theme  wrote ${v.written}  (${v.bytes} bytes)`)
        } else {
          lines.push(`unslop_theme  seed ${v.seed}  HCT ${v.seedHct.h} / ${v.seedHct.c} / ${v.seedHct.t}  scheme ${v.scheme}  ${v.style}  lib ${v.libVersion || "?"}${v.neutralChroma != null ? `  neutral chroma ${v.neutralChroma}` : ""}`)
        }
        if (v.paletteTable) {
          lines.push('')
          for (const [name, pal] of Object.entries(v.paletteTable)) lines.push(`${name.padEnd(16)} ${pal}`)
        }
        if (v.keyRoles) {
          lines.push('')
          lines.push(Object.entries(v.keyRoles).map(([k, c]) => `${k} ${c}`).join('   '))
        }
        if (v.seedWarning) lines.push('', '⚠ ' + v.seedWarning)
        if (v.note) lines.push('', v.note)
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const { buildTheme, buildThemePair, SCHEMES, TONES } = await import('../mcp/theme.mjs')
      const seed = String(args?.seed || '').trim()
      if (!seed) throw new Error('seed is required, e.g. {"seed":"#0B57D0"}')
      const scheme = String(args?.scheme || 'expressive')
      if (!SCHEMES.includes(scheme)) throw new Error(`unknown scheme "${scheme}"; use one of ${SCHEMES.join(', ')}`)
      const dark = args?.dark === true
      const contrast = Number.isFinite(args?.contrast) ? args.contrast : 0
      const action = String(args?.action || 'summary')

      if (action === 'css' || action === 'write') {
        const pair = await buildThemePair({ seed, scheme, contrast })
        if (action === 'css') {
          return { seed: pair.light.seed, libVersion: pair.light.libVersion, neutralChroma: pair.light.neutralChroma, seedWarning: pair.light.seedWarning, seedHct: pair.light.seedHct, scheme, style: "light + dark", css: pair.css, cssLength: pair.css.length }
        }
        const base = resolveBaseDir(settings, exec)
        const rel = String(args?.out || 'theme.css')
        const target = path.resolve(base, rel)
        const relCheck = path.relative(base, target)
        if (relCheck === '..' || relCheck.startsWith('..' + path.sep) || path.isAbsolute(relCheck)) throw new Error(`out escapes project root: ${rel}`)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.writeFileSync(target, pair.css.endsWith('\n') ? pair.css : pair.css + '\n')
        return { seed: pair.light.seed, libVersion: pair.light.libVersion, neutralChroma: pair.light.neutralChroma, seedWarning: pair.light.seedWarning, seedHct: pair.light.seedHct, scheme, style: "light + dark", written: path.relative(base, target), bytes: Buffer.byteLength(pair.css, 'utf8') }
      }

      const one = await buildTheme({ seed, scheme, dark, contrast })
      const paletteTable = action === 'palette'
        ? Object.fromEntries(Object.entries(one.palettes).map(([name, pal]) => [name, TONES.map((t) => `${t}:${pal.tones[t]}`).join(' ')]))
        : null
      const keyRoles = {
        primary: one.roles.primary,
        'on-primary': one.roles['on-primary'],
        'primary-container': one.roles['primary-container'],
        surface: one.roles.surface,
        'on-surface': one.roles['on-surface'],
        'surface-container-high': one.roles['surface-container-high'],
        outline: one.roles.outline,
        'outline-variant': one.roles['outline-variant'],
        tertiary: one.roles.tertiary,
      }
      const note = [
        `roles: ${Object.keys(one.roles).length} · palettes: ${Object.keys(one.palettes).length} × 13 tones`,
        action === 'summary' ? 'call again with action:"palette" for all 13 tones per palette, action:"css" for the stylesheet, action:"write" to save it' : null,
        scheme === 'expressive' && one.palettes.primary.hex !== one.seed ? `expressive detaches hue: primary lands on ${one.palettes.primary.hex}, not the seed — use scheme:"fidelity" to keep the brand hue` : null,
      ].filter(Boolean).join('\n')
      return { seed: one.seed, libVersion: one.libVersion, neutralChroma: one.neutralChroma, seedWarning: one.seedWarning, seedHct: one.seedHct, scheme, style: one.style, contrast: one.contrast, roleCount: Object.keys(one.roles).length, paletteTable, keyRoles, note }
    },
  }
}

// ---- detector (optional impeccable CLI, else built-in rules) --------------------------------
function readDetectBaselines() { try { return JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) || {} } catch { return {} } }
function writeDetectBaselines(map) { try { fs.mkdirSync(INSTALL_ROOT, { recursive: true }); fs.writeFileSync(BASELINE_FILE, JSON.stringify(map, null, 2) + '\n') } catch { /* best effort */ } }

function detectTool(settings, hooks) {
  return {
    name: 'unslop_detect',
    description:
      'Deterministically scan UI source for AI-slop tells and score it 0-100 (higher = cleaner). Prefers the impeccable CLI when installed, else a built-in rule engine — offline, no model calls. Workflow: run with action:"baseline" before fixing, fix with the unslop passes, then action:"compare" to get the score delta. path defaults to the current folder; the scan is confined to the project root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File or directory to scan, relative to the project. Default ".".' },
        engine: { type: 'string', enum: ['auto', 'builtin', 'impeccable'], description: 'auto (default): impeccable CLI if present, else built-in.' },
        action: { type: 'string', enum: ['scan', 'baseline', 'compare'], description: 'scan (default) | baseline (save score) | compare (delta vs saved baseline).' },
        maxIssues: { type: 'integer', description: 'Max issues to return (default 40, max 200).' },
        render: { type: 'boolean', description: 'Also run Playwright render checks (overflow / contrast / tiny font / tap target) on a single .html target. Requires Playwright.' },
        profile: { type: 'string', enum: ['default', 'md3e'], description: 'Rule set. "default" is the neutral design standard. "md3e" swaps in Material 3 Expressive token compliance — it checks that colors come from --md-sys-color-* roles, radii from the 0/4/8/12/16/28/full scale, sizes/weights from the 15 type roles, motion from spring tokens, and flags hue-to-hue gradients, glows, uppercase, emoji, infinite animations and transition:all. Not a leniency mode: a page with no token layer scores low even if it looks bold.' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_a, v) => {
        const lines = [`unslop_detect  score ${v.score}/100  [${v.engine}]  files=${v.files ?? '?'}  issues=${v.issueCount}  (high ${v.bySeverity.high} / med ${v.bySeverity.medium} / low ${v.bySeverity.low})  — ${v.rootLabel}`]
        if (v.delta !== undefined) lines.push(`Δ ${v.delta >= 0 ? '+' : ''}${v.delta} vs baseline ${v.baseline.score} (${v.baseline.ts})`)
        else if (v.baselineSaved) lines.push('· baseline saved for later compare')
        else if (v.baselineMissing) lines.push('· no baseline saved yet (run action:"baseline" first)')
        if (v.renderIssues !== undefined) lines.push(`· render 检查命中 ${v.renderIssues} 条（溢出/对比度/字号/触控）`)
        if (v.renderNote) lines.push(`· ${v.renderNote}`)
        for (const it of (v.issues || []).slice(0, 20)) lines.push(`  - ${it.file}:${it.line} [${it.sev}] ${it.rule}: ${it.message}`)
        if (v.issueCount > (v.issues || []).length) lines.push(`  … ${v.issueCount - (v.issues || []).length} more`)
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const base = resolveBaseDir(settings, exec)
      const rel = String(args?.path || '.')
      const target = path.resolve(base, rel)
      const relCheck = path.relative(base, target)
      if (relCheck === '..' || relCheck.startsWith('..' + path.sep) || path.isAbsolute(relCheck)) throw new Error(`path escapes project root: ${rel}`)
      if (!fs.existsSync(target)) throw new Error(`path not found: ${rel}`)
      const maxIssues = Math.min(200, Math.max(1, Number.isFinite(args?.maxIssues) ? Math.trunc(args.maxIssues) : 40))
      const wantEngine = String(args?.engine || 'auto')
      const cli = wantEngine === 'builtin' ? null : which('impeccable')
      const profile = String(args?.profile || 'default') === 'md3e' ? 'md3e' : 'default'
      let result = null
      if (cli && (wantEngine === 'auto' || wantEngine === 'impeccable') && profile !== 'md3e') {
        // impeccable's rule set is the *neutral* design standard; under the md3e profile we must use the
        // M3E token-compliance rules instead, otherwise bold-but-legal M3E is penalised.
        try {
          const r = await run(cli, ['detect', target, '--json'], { timeoutMs: 120_000, signal: exec?.signal })
          if (r.code === 0 || r.code === 2) {
            let json = null
            try { json = JSON.parse(r.stdout) } catch { json = null }
            if (json) result = normalizeImpeccable(json, target)
          }
        } catch { /* fall back to builtin */ }
      }
      if (!result) result = scanPath(target, { profile })
      if (result.engine === 'builtin') result.profile = profile
      let renderNote = null
      if (args?.render === true) {
        const st = fs.statSync(target)
        if (!st.isFile() || !/\.html?$/i.test(target)) {
          renderNote = 'render 检查仅支持单个 .html 文件'
        } else if (!hasPlaywright()) {
          renderNote = 'Playwright 未安装，已跳过 render 检查'
        } else {
          try {
            const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', UNSLOP_PLAYWRIGHT_HOME: path.join(INSTALL_ROOT, 'node_modules') }
            const r = await run(NODE, [path.join(PACKAGE_DIR, 'mcp', 'render-check.mjs'), pathToFileURL(target).href], { timeoutMs: 120_000, env, signal: exec?.signal })
            if (r.code === 0) {
              const j = JSON.parse(r.stdout)
              const relFile = path.relative(base, target) || path.basename(target)
              for (const it of (j.issues || [])) result.issues.push({ file: relFile, line: 0, rule: it.rule, sev: it.sev, message: it.message, snippet: '', count: 1 })
              const s = scoreItems(result.issues)
              result.score = s.score; result.penalty = s.penalty; result.bySeverity = s.bySeverity; result.counts = s.counts; result.issueCount = result.issues.length
              result.renderIssues = (j.issues || []).length
            } else {
              renderNote = r.code === 3 ? 'Playwright 未安装，已跳过 render 检查' : `render-check 退出码 ${r.code}`
            }
          } catch (e) { renderNote = 'render-check 失败: ' + String(e?.message || e) }
        }
      }
      const payload = { ...result, issues: result.issues.slice(0, maxIssues), rootLabel: path.relative(base, target) || '.', action: String(args?.action || 'scan') }
      if (renderNote) payload.renderNote = renderNote
      const map = readDetectBaselines()
      if (payload.action === 'baseline') {
        map[target] = { score: result.score, issueCount: result.issueCount, bySeverity: result.bySeverity, engine: result.engine, ts: new Date().toISOString() }
        writeDetectBaselines(map)
        payload.baselineSaved = true
      } else if (payload.action === 'compare') {
        const b = map[target]
        if (b) { payload.baseline = b; payload.delta = result.score - b.score } else { payload.baselineMissing = true }
      }
      return payload
    },
  }
}

// ---- HTTP routes ------------------------------------------------------------------------
function tokenRouteHandler(auth) {
  return (req, res) => sendJson(res, 200, { ok: true, token: auth.token })
}

// A route has no agent, so the session comes from the caller: `?sessionId=` on a GET, `sessionId` in
// a POST body. Without one there is no tier to read or write, and the answer says so instead of
// silently falling back to a global default.
function sessionOfRequest(req, body) {
  const fromBody = body && typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
  if (fromBody) return fromBody
  try {
    const url = new URL(String((req && req.url) || ''), 'http://localhost')
    const query = url.searchParams.get('sessionId')
    if (query && query.trim()) return query.trim()
  } catch { /* no parsable url */ }
  return null
}

function surfaceRouteHandler(hooks) {
  return async (req, res) => {
    if ((req.method || 'GET').toUpperCase() === 'POST') {
      const body = await readJsonBody(req)
      const sessionId = sessionOfRequest(req, body)
      let patch = null
      if (typeof body.surface === 'string' && Object.prototype.hasOwnProperty.call(SURFACES, body.surface)) patch = SURFACES[body.surface]
      else if (Array.isArray(body.allow)) patch = { enabled: body.enabled !== false, allow: body.allow.map(String) }
      if (!patch) return sendJson(res, 400, { ok: false, error: 'body must be {"surface":"off|core|all"} or {"allow":[...]}' })
      writeSurface(patch)
      const applied = hooks.applySurface(sessionId)
      return sendJson(res, 200, { ok: true, ...readSurface(), sessionId, mcp: applied, mcpTools: hooks.registryCounts(sessionId) })
    }
    // GET is read-only: the chip polls this, so it must never re-register tools on a poll.
    const sessionId = sessionOfRequest(req)
    const surface = readSurface()
    const counts = hooks.registryCounts(sessionId)
    sendJson(res, 200, { ok: true, ...surface, sessionId, mcp: { ...counts, surface: surface.surface, allow: surface.allow }, mcpTools: counts })
  }
}

function statusRouteHandler(hooks) {
  return async (req, res) => sendJson(res, 200, { ok: true, ...(await hooks.statusReport(sessionOfRequest(req))) })
}

// GET reads this session's tier; POST switches it (same effect as the unslop_mode tool).
function modeRouteHandler(hooks) {
  return async (req, res) => {
    if ((req.method || 'GET').toUpperCase() === 'POST') {
      const body = await readJsonBody(req)
      const sessionId = sessionOfRequest(req, body)
      if (typeof body.mode !== 'string' || !DESIGN_MODES.includes(body.mode)) {
        return sendJson(res, 400, { ok: false, error: `body must be {"mode":"${DESIGN_MODES.join('|')}","sessionId":"..."}` })
      }
      if (!sessionId) return sendJson(res, 400, { ok: false, error: 'sessionId is required: the design tier is per session' })
      const next = writeDesignMode(body.mode, sessionId)
      writeSkillMode(next.mode)
      hooks.applySurface(sessionId)
      return sendJson(res, 200, { ok: true, ...next, modes: DESIGN_MODES, labels: DESIGN_LABEL, mcp: hooks.registryCounts(sessionId), mcpTools: hooks.registryCounts(sessionId) })
    }
    const sessionId = sessionOfRequest(req)
    const current = readDesignMode(sessionId)
    sendJson(res, 200, { ok: true, ...current, needsSession: !sessionId, modes: DESIGN_MODES, labels: DESIGN_LABEL, mcp: hooks.registryCounts(sessionId), mcpTools: hooks.registryCounts(sessionId) })
  }
}

export function apply(ctx, config) {
  const raw = config || {}
  const settings = {
    projectDir: typeof raw.projectDir === 'string' && raw.projectDir.trim() ? raw.projectDir.trim() : undefined,
    trustedHosts: Array.isArray(raw.trustedHosts) ? raw.trustedHosts : [],
    installSkillOnBoot: raw.installSkillOnBoot !== false,
    callTimeoutMs: Number.isFinite(raw.callTimeoutMs) ? Math.max(1000, Math.trunc(raw.callTimeoutMs)) : 600_000,
    mcpArgs: Array.isArray(raw.mcpArgs) && raw.mcpArgs.length ? raw.mcpArgs.map(String) : undefined,
  }

  // One-shot repair for profiles upgraded from 0.6.5; see migrateLegacySurface.
  const migrated = migrateLegacySurface()
  if (migrated) {
    const scope = migrated.allow.length ? migrated.allow.join(', ') : 'every tool'
    console.error(`[dsh-unslop] bridge.json was still off from the 0.6.5 tier coupling; re-enabled the surface (${scope})`)
  }

  if (settings.installSkillOnBoot) {
    const report = []
    const skill = installSkill(report)
    if (!skill.ok) console.error(`[dsh-unslop] skill install: ${report.join('; ')}`)
  }

  const runtime = {
    client: null, tools: [], total: 0, visible: 0, lastError: null, serverVersion: null, references: 0,
    liveAgents: new Set(), agentTools: HostAgentToolRegistry ? new HostAgentToolRegistry() : localAgentToolRegistry(),
  }

  // Members of the per-agent registry: the six host tools are inserted first, then the bridged MCP
  // tools replace the four names they own whenever the server's tool list changes.
  const registeredNames = new Set()
  const rememberRegistered = (name) => { registeredNames.add(name) }
  const forgetRegistered = (name) => { registeredNames.delete(name) }

  // The registry answers every query with the viewing Agent: `scope` is the live Agent object (the
  // host's ScopeKey IS the Agent), so a session whose tier is off gets nothing. The unscoped view
  // (catalogues, conflict checks) must list every registered tool.
  const admits = (agent, name) => {
    const id = agent && typeof agent.id === 'string' ? agent.id : ''
    if (!id) return false
    if (!designGate(id)) return false
    // bridge.json's allow list speaks the MCP tool's own name (unslop_read), not its registered
    // mcp__unslop__unslop_read name. The six host tools are not part of the surface switch.
    if (name.startsWith(TOOL_PREFIX)) return allowedNames(readSurface())(name.slice(TOOL_PREFIX.length))
    return true
  }
  const registryNamesFor = (agent) => {
    const all = [...registeredNames]
    if (agent === undefined) return all
    return all.filter((name) => admits(agent, name))
  }

  const syncAgents = () => {
    const agentTools = runtime.agentTools
    if (!agentTools || typeof agentTools.set !== 'function') return
    for (const agent of runtime.liveAgents) {
      try { agentTools.set(agent, registryNamesFor(agent)) }
      catch (error) { console.error(`[dsh-unslop] cannot sync tools for session ${agent && agent.id ? agent.id : '(unknown)'}: ${String(error?.message || error)}`) }
    }
  }
  // Membership of the per-agent registry is replaced with set(agent, names) — a value snapshot, so a
  // tier or surface change must be re-applied to each live Agent. `agent` may be one the plugin has not
  // seen yet (an exec arriving before agent/created, or outside the event); register it first.
  const syncAgent = (agent) => {
    if (!agent || typeof agent !== 'object') return
    runtime.liveAgents.add(agent)
    syncAgents()
  }

  const mcpDefinition = (tool) => {
    const schema = tool.inputSchema && typeof tool.inputSchema === 'object' && tool.inputSchema.type === 'object'
      ? tool.inputSchema
      : { type: 'object', properties: {} }
    const readOnly = tool.annotations && tool.annotations.readOnlyHint === true
    return {
      name: `${TOOL_PREFIX}${tool.name}`,
      description: `${tool.description || tool.name}${readOnly ? ' (read-only)' : ''}`,
      parameters: schema,
      timeoutMs: settings.callTimeoutMs,
      output: {
        schema: { type: 'object' },
        render: (_args, value) => {
          const blocks = []
          if (value && Array.isArray(value.content)) {
            for (const block of value.content) if (block && block.type === 'text' && typeof block.text === 'string') blocks.push({ type: 'text', text: block.text })
          }
          if (blocks.length === 0) blocks.push({ type: 'text', text: '(unslop returned no output)' })
          if (value && value.ok === false) blocks.unshift({ type: 'text', text: `unslop ${tool.name} failed:` })
          return blocks
        },
      },
      async execute(args, exec) {
        const client = runtime.client
        if (!client) throw new Error('the unslop MCP client is not running; call unslop_status, then reload the plugin, then retry')
        const base = resolveBaseDir(settings, exec)
        const forwarded = args && typeof args === 'object' ? { ...args } : {}
        if (typeof forwarded.cwd === 'string' && forwarded.cwd.trim()) forwarded.cwd = path.resolve(base, forwarded.cwd)
        return client.callTool(tool.name, forwarded, { signal: exec?.signal, timeoutMs: settings.callTimeoutMs })
      },
    }
  }

  // Counts are per session: `total` is what the server serves, `admitted` what the global surface
  // allows, and `visible` what this session actually sees (zero while its tier is off).
  const registryCounts = (sessionId) => {
    const allowed = allowedNames(readSurface())
    const admitted = runtime.tools.filter((tool) => allowed(tool.name)).length
    return {
      total: runtime.tools.length,
      admitted,
      visible: designGate(sessionId) ? admitted : 0,
      running: Boolean(runtime.client),
    }
  }

  // The bridged tools are re-registered into the per-agent registry whenever the server reports a
  // different list. No gate is attached to the registration itself: admission is decided by the
  // AgentToolRegistry (see registryNamesFor), which the host also re-reads on every step, so a tier
  // switch lands on the very next step without touching the registration.
  const bridgeDisposers = new Map()
  const disposeBridged = () => {
    for (const dispose of bridgeDisposers.values()) { try { dispose?.() } catch { /* keep going */ } }
    bridgeDisposers.clear()
  }
  const registerMcpTools = () => {
    disposeBridged()
    let registered = 0
    for (const tool of runtime.tools) {
      const name = `${TOOL_PREFIX}${tool.name}`
      try {
        const dispose = runtime.agentTools.register(mcpDefinition(tool))
        bridgeDisposers.set(tool.name, () => { forgetRegistered(name); dispose?.() })
        rememberRegistered(name)
        registered += 1
      } catch (error) {
        console.error(`[dsh-unslop] cannot register ${name}: ${String(error?.message || error)}`)
      }
    }
    runtime.total = runtime.tools.length
    syncAgents()
    return registered
  }

  const applySurface = (sessionId) => {
    syncAgents()
    return {
      surface: readSurface().surface,
      allow: readSurface().allow,
      ...registryCounts(sessionId),
    }
  }

  const statusReport = async (sessionId) => {
    const counts = registryCounts(sessionId)
    return {
      node: process.version,
      playwright: hasPlaywright(),
      ffmpeg: Boolean(which('ffmpeg')),
      skill: { dir: SKILL_ROOT, installed: fs.existsSync(path.join(SKILL_ROOT, 'SKILL.md')) },
      references: runtime.references,
      surface: readSurface().surface,
      design: readDesignMode(sessionId),
      mcp: {
        serverName: SERVER_NAME,
        toolPrefix: TOOL_PREFIX,
        running: Boolean(runtime.client),
        visible: counts.visible,
        admitted: counts.admitted,
        total: counts.total,
        serverVersion: runtime.serverVersion,
        lastError: runtime.lastError,
      },
    }
  }

  const hooks = { statusReport, applySurface, registryCounts, syncAgent }

  const stopClient = () => {
    const client = runtime.client
    runtime.client = null
    if (client) { try { client.stop() } catch { /* gone */ } }
    disposeBridged()
    runtime.tools = []
    runtime.total = 0
    runtime.visible = 0
  }

  const startClient = async () => {
    const client = createUnslopClient({
      cli: NODE,
      argv: settings.mcpArgs || [SERVER],
      cwd: settings.projectDir,
      callTimeoutMs: settings.callTimeoutMs,
      env: { ELECTRON_RUN_AS_NODE: '1', UNSLOP_PLAYWRIGHT_HOME: path.join(INSTALL_ROOT, 'node_modules') },
    })
    client.onListChanged(() => {
      client.listTools().then((tools) => { runtime.tools = tools; registerMcpTools() }).catch((e) => { runtime.lastError = String(e?.message || e) })
    })
    client.onDown((reason) => { runtime.lastError = reason })
    await client.start()
    runtime.client = client
    runtime.serverVersion = client.state.serverVersion
    runtime.tools = await client.listTools()
    try { runtime.references = (await client.listResources()).length } catch { runtime.references = 0 }
    runtime.lastError = null
    registerMcpTools()
    console.error(`[dsh-unslop] MCP server up: ${SERVER} (${runtime.total} tools, ${runtime.references} references)`)
    return statusReport(null)
  }

  ctx.inject(['workingDirectory'], (wdCtx) => {
    workingDirectoryService = wdCtx.workingDirectory || null
  })

  // 0.3.0 removed `ctx.tools.register(tool, { when })`: step-time conditions are replaced by tools a
  // provider adds per Agent. One registry holds every unslop tool; ctx.tools.include() makes the host
  // query it with the viewing Agent. agent/created and agent/disposed keep the live Agent set, so
  // syncAgents() (called on every tier/surface change) gives each session exactly the tools it admits.
  const liveCreated = ctx.on('agent/created', ({ agent }) => {
    if (!agent || typeof agent !== 'object') return
    runtime.liveAgents.add(agent)
    syncAgents()
  })
  const liveDisposed = ctx.on('agent/disposed', ({ agent }) => {
    runtime.liveAgents.delete(agent)
  })
  ctx.effect(() => () => {
    try { liveCreated?.() } catch { /* already gone */ }
    try { liveDisposed?.() } catch { /* already gone */ }
  }, 'dsh-unslop: agent lifecycle')

  const definitions = [statusTool(settings, hooks), depsTool(settings, hooks), surfaceTool(settings, hooks), modeTool(settings, hooks), themeTool(settings), detectTool(settings, hooks)]
  ctx.effect(() => {
    const disposers = []
    try {
      for (const definition of definitions) {
        disposers.push(runtime.agentTools.register(definition))
        rememberRegistered(definition.name)
      }
      return () => {
        while (disposers.length > 0) { try { disposers.pop()?.() } catch { /* ignore */ } }
        for (const definition of definitions) forgetRegistered(definition.name)
      }
    } catch (error) {
      while (disposers.length > 0) { try { disposers.pop()?.() } catch { /* ignore */ } }
      throw error
    }
  }, 'dsh-unslop: host tools')

  ctx.effect(() => ctx.tools.include(runtime.agentTools), 'dsh-unslop: per-agent tool registry')

  ctx.effect(() => {
    if (typeof ctx.inject !== 'function') return
    ctx.inject(['agents'], (scope) => {
      try {
        if (scope.agents && typeof scope.agents.list === 'function') {
          for (const agent of scope.agents.list()) runtime.liveAgents.add(agent)
          syncAgents()
        }
      } catch { /* no agents service */ }
    })
  }, 'dsh-unslop: existing agents')

  ctx.effect(() => {
    startClient().catch((error) => {
      runtime.lastError = String(error?.message || error)
      console.error(`[dsh-unslop] MCP client did not start: ${runtime.lastError}`)
    })
    return () => stopClient()
  }, 'dsh-unslop: mcp client')

  // ---- Web routes (composer chip reads these) -------------------------------------------
  const httpAuth = createHttpAuth(ctx, settings, TOKEN_FILE)
  ctx.inject(['webServer'], (webCtx) => {
    const route = (pathname, handler, options) => webCtx.effect(
      () => webCtx.webServer.register({ kind: 'exact', path: pathname, handler: options ? guarded(handler, httpAuth, options) : guarded(handler, httpAuth) }),
      `dsh-unslop: ${pathname} route`,
    )
    route('/unslop/api/token', tokenRouteHandler(httpAuth), { token: false })
    route('/unslop/api/surface', surfaceRouteHandler(hooks))
    route('/unslop/api/mode', modeRouteHandler(hooks))
    route('/unslop/api/status', statusRouteHandler(hooks))
  })
}
