// dsh-unslop — HTTP route test with a stub ctx + fake req/res. Verifies the routes the composer chip
// depends on: token bootstrap, per-session design tier, and the surface read/switch, including bearer
// auth and the loopback fence.
//
//   node tests/routetest.mjs

import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { EventEmitter } from 'node:events'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-unslop-route-'))
process.env.DSH_HOME = tmpHome
const { apply } = await import(pathToFileURL(path.resolve(HERE, '..', 'host', 'index.js')).href)

let passed = 0, failed = 0
const ok = (name, cond, detail = '') => { if (cond) { passed++; console.log(`  ok   ${name}`) } else { failed++; console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`) } }

const routes = new Map()
const tools = new Map()
let includedRegistry = null
// 0.3.0: host tools and bridged MCP tools land in the per-agent registry that ctx.tools.include()
// publishes. The stub records both the include() call and every registry registration.
const ctx = {
  tools: {
    register(def) { tools.set(def.name, def); return () => tools.delete(def.name) },
    include(registry) { includedRegistry = registry; return () => { if (includedRegistry === registry) includedRegistry = null } },
  },
  on() { return () => {} },
  inject(names, cb) {
    if (names.includes('webServer')) cb({ webServer: { register(def) { routes.set(def.path, def.handler); return () => {} } }, effect: (fn) => fn() })
    if (names.includes('workingDirectory')) cb({ workingDirectory: null })
  },
  effect(fn) { const c = fn(); return c },
  logger: { warn() {} },
}
apply(ctx, { installSkillOnBoot: false })

const deadline = Date.now() + 15000
while (Date.now() < deadline && (routes.size < 4 || !includedRegistry || includedRegistry.getAll().length < 10)) await new Promise((r) => setTimeout(r, 100))
ok('routes registered', routes.has('/unslop/api/token') && routes.has('/unslop/api/surface'), [...routes.keys()].join(','))
ok('mcp tools registered before surface checks', includedRegistry && includedRegistry.getAll().length === 10, String(includedRegistry ? includedRegistry.getAll().length : -1))

function call(handler, { method = 'GET', headers = {}, body, url = '/' } = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter()
    req.method = method
    req.headers = headers
    req.url = url
    const res = {
      _status: 200, _body: '',
      writeHead(status) { this._status = status },
      end(chunk) { this._body += chunk || ''; let json = null; try { json = JSON.parse(this._body) } catch {} resolve({ status: this._status, json }) },
    }
    handler(req, res)
    if (body !== undefined) { req.emit('data', typeof body === 'string' ? body : JSON.stringify(body)); req.emit('end') }
    else req.emit('end')
  })
}

const loopback = { host: '127.0.0.1:11648' }
const S1 = 'session-one'
const S2 = 'session-two'
try {
  const tok = await call(routes.get('/unslop/api/token'), { headers: loopback })
  ok('token route 200 + token', tok.status === 200 && typeof tok.json.token === 'string' && tok.json.token.length > 20)

  const noAuth = await call(routes.get('/unslop/api/surface'), { headers: loopback })
  ok('surface without bearer -> 401', noAuth.status === 401)

  const auth = { ...loopback, authorization: `Bearer ${tok.json.token}` }

  // ---- the tier is per session, and off is the default -------------------------------
  const anonymousMode = await call(routes.get('/unslop/api/mode'), { headers: auth })
  ok('mode GET without a session answers off + needsSession', anonymousMode.status === 200 && anonymousMode.json.mode === 'off' && anonymousMode.json.needsSession === true, JSON.stringify(anonymousMode.json))
  ok('mode GET reports the three tiers', Array.isArray(anonymousMode.json.modes) && anonymousMode.json.modes.length === 3)

  const anonymousPost = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'unslop' } })
  ok('mode POST without a session -> 400', anonymousPost.status === 400 && /sessionId is required/.test(anonymousPost.json.error), JSON.stringify(anonymousPost.json))

  const modeUrl = (sid) => (sid ? `/unslop/api/mode?sessionId=${encodeURIComponent(sid)}` : '/unslop/api/mode')
  const surfaceUrl = (sid) => (sid ? `/unslop/api/surface?sessionId=${encodeURIComponent(sid)}` : '/unslop/api/surface')
  const modeGet = (sid) => call(routes.get('/unslop/api/mode'), { headers: auth, url: modeUrl(sid) })

  const offByDefault = await modeGet(S1)
  ok('a session that never enabled is off', offByDefault.json.mode === 'off' && offByDefault.json.mcp.visible === 0, JSON.stringify(offByDefault.json.mcp))

  const enable = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'unslop', sessionId: S1 } })
  ok('mode POST enables that session', enable.status === 200 && enable.json.mode === 'unslop' && enable.json.sessionId === S1, JSON.stringify(enable.json))
  ok('enabled session sees 4 tools', enable.json.mcp.visible === 4, JSON.stringify(enable.json.mcp))

  const stillOff = await modeGet(S2)
  ok('the other session stays off', stillOff.json.mode === 'off' && stillOff.json.mcp.visible === 0, JSON.stringify(stillOff.json))

  const backS1 = await modeGet(S1)
  ok('mode persists for the session', backS1.json.mode === 'unslop')

  // ---- surface tiers stay global ------------------------------------------------------
  const get1 = await call(routes.get('/unslop/api/surface'), { headers: auth, url: surfaceUrl(S1) })
  ok('surface GET -> 200', get1.status === 200 && get1.json.ok === true)
  ok('surface GET reports the server tool count', get1.json.mcp.total === 4, JSON.stringify(get1.json.mcp))

  const setCore = await call(routes.get('/unslop/api/surface'), { method: 'POST', headers: auth, url: surfaceUrl(S1), body: { surface: 'core' } })
  ok('surface POST core -> 2 admitted, 2 visible', setCore.json.mcp.admitted === 2 && setCore.json.mcp.visible === 2, JSON.stringify(setCore.json.mcp))
  ok('surface POST core persists name', setCore.json.surface === 'core')

  const setAll = await call(routes.get('/unslop/api/surface'), { method: 'POST', headers: auth, url: surfaceUrl(S1), body: { surface: 'all' } })
  ok('surface POST all -> 4 visible', setAll.json.mcp.visible === 4)

  const toMd3e = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'md3e', sessionId: S1 } })
  ok('mode POST md3e -> 200', toMd3e.status === 200 && toMd3e.json.mode === 'md3e')
  ok('md3e keeps tools visible', toMd3e.json.mcp.visible === 4, JSON.stringify(toMd3e.json.mcp))

  const toOff = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'off', sessionId: S1 } })
  ok('mode off -> that session sees nothing', toOff.json.mcp.visible === 0, JSON.stringify(toOff.json.mcp))

  const badMode = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'nope', sessionId: S1 } })
  ok('mode POST invalid -> 400', badMode.status === 400)

  const badSession = await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'unslop', sessionId: '   ' } })
  ok('mode POST blank session -> 400', badSession.status === 400)

  await call(routes.get('/unslop/api/mode'), { method: 'POST', headers: auth, body: { mode: 'unslop', sessionId: S1 } })

  const badHost = await call(routes.get('/unslop/api/surface'), { headers: { host: 'evil.example.com', authorization: `Bearer ${tok.json.token}` } })
  ok('non-loopback host -> 403', badHost.status === 403)
} catch (error) {
  failed++; console.error(`  FAIL route exception: ${error.message}`)
}

try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
