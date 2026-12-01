// dsh-unslop — deterministic Material 3 / M3E theme generator.
//
// Pure computation: a seed colour in, the full M3 token set out (5 key colours × 13 tones, every
// colour role, light and dark, plus a ready-to-paste CSS block). No plugin, host or MCP coupling, so
// this module can be lifted into another plugin unchanged.
//
// 同源副本：`dsh-m3e-kit/vendor/theme.mjs`（组件库插件自带一份，两者逐字节相同）。
// 改这个文件就要同步那边；反之亦然。改完各跑一遍自己的测试，色号必须一致。
//
// The maths is NOT reimplemented. It vendors Google's official @material/material-color-utilities
// (Apache-2.0, see vendor/material-color-utilities/LICENSE). Reimplementing HCT would introduce exactly
// the kind of subtle error this tool exists to prevent.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const VENDOR = path.join(HERE, '..', 'vendor', 'material-color-utilities')
const MCU = pathToFileURL(path.join(VENDOR, 'index.js')).href

let lib = null
let libVersion = null

// The role values are only as stable as the vendored algorithm. Several roles moved between 0.2.7 and
// 0.3.0 — Fidelity's primaryContainer dropped the Albers colour-relativity adjustment (so it is now
// the raw seed tone, identical in light and dark), and primary's contrast curve tightened. Two runs
// that differ only because of this would look like a bug, so every result carries its library version.
function readVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(VENDOR, 'package.json'), 'utf8')).version || 'unknown'
  } catch {
    return 'unknown'
  }
}

async function mcu() {
  if (!lib) {
    lib = await import(MCU)
    libVersion = readVersion()
  }
  return lib
}

export function libraryVersion() {
  return libVersion || readVersion()
}

// Scheme names exposed by the official library. `expressive` is the M3E default (it deliberately
// detaches hue from the seed for a bolder palette); `fidelity` keeps the brand hue closest to the seed.
export const SCHEMES = ['expressive', 'fidelity', 'content', 'tonal-spot', 'vibrant', 'neutral', 'monochrome', 'rainbow', 'fruit-salad']

// The 13 tones Material uses for every key colour.
export const TONES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 100]

const PALETTE_KEYS = [
  ['primary', 'primaryPalette'],
  ['secondary', 'secondaryPalette'],
  ['tertiary', 'tertiaryPalette'],
  ['neutral', 'neutralPalette'],
  ['neutral-variant', 'neutralVariantPalette'],
  ['error', 'errorPalette'],
]

const hex = (argb) => '#' + (argb & 0xffffff).toString(16).padStart(6, '0')
const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

export function parseSeed(input) {
  const raw = String(input || '').trim()
  const m = /^#?([0-9a-fA-F]{6})$/.exec(raw)
  if (!m) throw new Error(`seed must be a 6-digit hex colour like "#0B57D0" (got "${input}")`)
  return 0xff000000 + parseInt(m[1], 16)
}

function schemeClass(l, scheme) {
  const map = {
    expressive: 'SchemeExpressive',
    fidelity: 'SchemeFidelity',
    content: 'SchemeContent',
    'tonal-spot': 'SchemeTonalSpot',
    vibrant: 'SchemeVibrant',
    neutral: 'SchemeNeutral',
    monochrome: 'SchemeMonochrome',
    rainbow: 'SchemeRainbow',
    'fruit-salad': 'SchemeFruitSalad',
  }
  const name = map[scheme]
  if (!name) throw new Error(`unknown scheme "${scheme}"; use one of ${SCHEMES.join(', ')}`)
  return l[name]
}

// Build one theme. Returns plain data plus a CSS block; throws on a bad seed/scheme.
export async function buildTheme(options = {}) {
  const seedArgb = parseSeed(options.seed)
  const scheme = String(options.scheme || 'expressive')
  const dark = options.dark === true
  const contrast = Number.isFinite(options.contrast) ? Math.max(-1, Math.min(1, options.contrast)) : 0

  const l = await mcu()
  const { Hct, MaterialDynamicColors } = l
  const source = Hct.fromInt(seedArgb)
  const Scheme = schemeClass(l, scheme)
  const s = new Scheme(source, dark, contrast)

  const palettes = {}
  for (const [publicName, field] of PALETTE_KEYS) {
    const palette = s[field]
    if (!palette) continue
    const tones = {}
    for (const t of TONES) tones[t] = hex(palette.tone(t))
    palettes[publicName] = {
      hex: hex(palette.tone(40)),
      hue: Math.round(palette.hue * 10) / 10,
      chroma: Math.round(palette.chroma * 10) / 10,
      tones,
    }
  }

  // Every DynamicColor role the scheme exposes (skip the helper functions on the class, and the
  // "*PaletteKeyColor" diagnostics, which are not part of the role set components consume).
  const roles = {}
  for (const name of Object.getOwnPropertyNames(MaterialDynamicColors)) {
    if (['length', 'name', 'prototype'].includes(name)) continue
    if (/PaletteKeyColor$/.test(name)) continue
    const value = MaterialDynamicColors[name]
    if (!value || typeof value.getArgb !== 'function') continue
    roles[kebab(name)] = hex(value.getArgb(s))
  }

  const css = renderCss({ seed: hex(seedArgb), scheme, dark, contrast, roles, palettes, selector: ':root', libVersion })

  return {
    seed: hex(seedArgb),
    libVersion,
    seedHct: { h: Math.round(source.hue * 10) / 10, c: Math.round(source.chroma * 10) / 10, t: Math.round(source.tone * 10) / 10 },
    // Every neutral surface is derived from the seed: same hue, chroma / 8 (fidelity). A saturated seed
    // therefore tints the whole UI, which is the usual cause of "correct values that glare" — so the
    // number is surfaced and high chroma is called out.
    neutralChroma: palettes.neutral ? palettes.neutral.chroma : null,
    seedWarning: seedChromaWarning(Math.round(source.chroma * 10) / 10, palettes.neutral ? palettes.neutral.chroma : null),
    scheme,
    dark,
    contrast,
    style: dark ? 'dark' : 'light',
    palettes,
    roles,
    css,
  }
}

const CHROMA_SOFT = 55
const CHROMA_LOUD = 65

function seedChromaWarning(seedChroma, neutralChroma) {
  if (!Number.isFinite(seedChroma) || seedChroma <= CHROMA_LOUD) return null
  const neutral = Number.isFinite(neutralChroma) ? neutralChroma : Math.round((seedChroma / 8) * 10) / 10
  return `seed chroma ${seedChroma} is very saturated: every neutral surface inherits this hue at chroma ${neutral}, so the background and all containers will be visibly tinted, and a full-strength accent over a large area will glare. Either accept the tint deliberately and keep accent areas tiny (md3e-audit G7), or seed with a calmer relative of the same hue (chroma ${CHROMA_SOFT} or below) and paint the true brand colour only in small places.`
}

function renderCss({ seed, scheme, dark, contrast, roles, palettes, selector, header = true, libVersion = 'unknown' }) {
  const lines = []
  if (header) {
    lines.push('/*')
    lines.push(` * Material 3${scheme === 'expressive' ? ' Expressive' : ''} theme — generated by dsh-unslop unslop_theme`)
    lines.push(` * seed ${seed} · scheme ${scheme} · ${dark ? 'dark' : 'light'}${contrast ? ` · contrast ${contrast}` : ''}`)
    lines.push(` * material-color-utilities ${libVersion} — role values depend on this version; a build made with`)
    lines.push(' * another version will differ in some roles even from the same seed and scheme.')
    lines.push(' * Do not hand-edit the roles: re-run the generator with the same seed instead.')
    lines.push(' */')
  }
  lines.push(`${selector} {`)
  for (const [name, value] of Object.entries(roles)) lines.push(`  --md-sys-color-${name}: ${value};`)
  lines.push('')
  for (const [name, pal] of Object.entries(palettes)) {
    for (const t of TONES) lines.push(`  --md-ref-palette-${name}-${t}: ${pal.tones[t]};`)
  }
  lines.push('}')
  return lines.join('\n')
}

// Convenience: light + dark in one stylesheet, which is what a page actually needs. The dark set is
// emitted twice — once behind [data-theme="dark"] for an explicit toggle, once inside the media query
// so it also follows the OS — which is how an M3 page switches without JavaScript.
export async function buildThemePair(options = {}) {
  const light = await buildTheme({ ...options, dark: false })
  const dark = await buildTheme({ ...options, dark: true })
  const parts = [
    renderCss({ ...light, selector: ':root' }),
    '',
    renderCss({ ...dark, selector: ':root[data-theme="dark"]', header: false }),
    '',
    '@media (prefers-color-scheme: dark) {',
    renderCss({ ...dark, selector: ':root:not([data-theme="light"])', header: false }).split('\n').map((line) => (line ? '  ' + line : line)).join('\n'),
    '}',
  ]
  return { light, dark, css: parts.join('\n') }
}

export const SEED_EXAMPLES = {
  'ledger-green': '#146C4E',
  'bank-blue': '#0B57D0',
}
