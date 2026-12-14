// dsh-unslop — per-session design-language state.
//
// The tier used to live in one global design.json, so switching it in one conversation moved every
// other conversation with it. A session now carries its own tier: no record means "off", and the
// tools are admitted per agent by the registry the host queries with the viewing Agent (0.3.x:
// AgentToolRegistry + ctx.tools.include(); earlier hosts: the built-in equivalent) — a session that
// never enabled unslop never sees a single mcp__unslop__* schema and cannot call one.
//
// Dependency-free and synchronous on purpose: the gate runs at every step admission, and the file is
// a few hundred bytes.
//
// File shape (plugins-data/unslop/sessions.json):
//   { "version": 1, "sessions": { "<sessionId>": { "mode": "unslop" | "md3e", "updatedAt": "ISO" } } }
//
// "off" is stored as the absence of a record, not as a third value, so a profile that never used the
// feature has no file at all and the default stays unambiguous.

import fs from 'node:fs'
import path from 'node:path'

export const MODES = ['off', 'unslop', 'md3e']
export const DEFAULT_MODE = 'off'

const emptyState = () => ({ version: 1, sessions: {} })
const keyOf = (sessionId) => (typeof sessionId === 'string' ? sessionId.trim() : '')

export function normalizeMode(value) {
  return MODES.includes(value) ? value : DEFAULT_MODE
}

export function createSessionStore(file) {
  const readState = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
      const sessions = parsed && typeof parsed.sessions === 'object' && parsed.sessions ? parsed.sessions : {}
      return { version: 1, sessions }
    } catch {
      return emptyState()
    }
  }

  const writeState = (state) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify({ version: 1, sessions: state.sessions }, null, 2)}\n`)
  }

  const recordOf = (sessionId) => {
    const key = keyOf(sessionId)
    if (!key) return null
    const record = readState().sessions[key]
    if (!record || typeof record !== 'object') return null
    return {
      mode: normalizeMode(record.mode),
      updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : null,
    }
  }

  return {
    modes: MODES,
    file,

    modeOf(sessionId) {
      const record = recordOf(sessionId)
      return record ? record.mode : DEFAULT_MODE
    },

    isEnabled(sessionId) {
      const record = recordOf(sessionId)
      return Boolean(record && record.mode !== 'off')
    },

    // One shape for every reader: a tool result, a route body and the chip all show the same fields.
    describe(sessionId) {
      const record = recordOf(sessionId)
      const mode = record ? record.mode : DEFAULT_MODE
      return {
        sessionId: keyOf(sessionId) || null,
        mode,
        enabled: mode !== 'off',
        updatedAt: record ? record.updatedAt : null,
      }
    },

    set(sessionId, mode) {
      const key = keyOf(sessionId)
      if (!key) throw new Error('a session id is required: the design tier is per session, not global')
      if (!MODES.includes(mode)) throw new Error(`unknown design mode "${mode}"; use one of ${MODES.join(', ')}`)
      const state = readState()
      if (mode === 'off') delete state.sessions[key]
      else state.sessions[key] = { mode, updatedAt: new Date().toISOString() }
      writeState(state)
      return this.describe(key)
    },

    clear(sessionId) {
      const key = keyOf(sessionId)
      if (!key) return false
      const state = readState()
      if (!(key in state.sessions)) return false
      delete state.sessions[key]
      writeState(state)
      return true
    },

    // The skill is a global document and cannot carry a per-session tier, so MODE.md only records
    // the most recent activation as a hint. unslop_status is the authority inside a session.
    lastActivated() {
      const entries = Object.entries(readState().sessions)
      if (entries.length === 0) return DEFAULT_MODE
      entries.sort((a, b) => String(b[1]?.updatedAt || '').localeCompare(String(a[1]?.updatedAt || '')))
      return normalizeMode(entries[0][1]?.mode)
    },

    snapshot() {
      return readState().sessions
    },
  }
}
