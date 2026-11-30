// dsh-unslop — theme generator tests. Pure computation, no Harness, no browser.
//   node tests/themetest.mjs
//
// The point of this suite is that a palette can be wrong while still *looking* like M3 (right role names,
// plausible colours). So it does not just check "we produced values"; it pins the output against
// values produced by Google's own published algorithm, and against a palette a real build claimed, so a
// regression in the vendored library or in our role mapping shows up as a diff.

import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const theme = await import(pathToFileURL(path.resolve(HERE, '..', 'mcp', 'theme.mjs')).href)
const { buildTheme, buildThemePair, parseSeed, SCHEMES, TONES } = theme

let pass = 0, fail = 0
const ok = (n, c, d = '') => { if (c) { pass++; console.log(`  ok   ${n}`) } else { fail++; console.error(`  FAIL ${n}${d ? ' — ' + d : ''}`) } }

try {
  // ---- seed parsing ----------------------------------------------------------------
  ok('parseSeed accepts #RRGGBB', parseSeed('#0B57D0') === 0xff0b57d0)
  ok('parseSeed accepts bare hex', parseSeed('146C4E') === 0xff146c4e)
  ok('parseSeed rejects short hex', (() => { try { parseSeed('#abc'); return false } catch { return true } })())
  ok('parseSeed rejects words', (() => { try { parseSeed('blue'); return false } catch { return true } })())

  // ---- shape ------------------------------------------------------------------------
  const t = await buildTheme({ seed: '#0B57D0', scheme: 'fidelity' })
  ok('seed echoed lowercase', t.seed === '#0b57d0')
  ok('HCT of the seed is exact', t.seedHct.h === 270.3 && t.seedHct.c === 65 && t.seedHct.t === 40.3, JSON.stringify(t.seedHct))
  ok('13 tones per palette', Object.values(t.palettes).every((p) => TONES.every((x) => /^#[0-9a-f]{6}$/.test(p.tones[x]))))
  ok('five key palettes + error', Object.keys(t.palettes).length === 6, Object.keys(t.palettes).join(','))
  ok('role set is complete', Object.keys(t.roles).length >= 40, String(Object.keys(t.roles).length))
  ok('no diagnostic palette-key roles leak out', !Object.keys(t.roles).some((r) => r.endsWith('palette-key-color')))
  ok('roles use kebab-case names', !!t.roles['on-primary'] && !!t.roles['surface-container-high'] && !!t.roles['on-surface-variant'])

  // ---- library version is pinned and stamped ---------------------------------------
  // Role values are only as stable as the vendored algorithm: 0.2.7 and 0.3.0 disagree on Fidelity's
  // primaryContainer (Albers-adjusted vs raw seed tone) and on primary's contrast curve. If the
  // vendored copy is ever swapped, these two assertions fail before the palettes silently drift.
  ok('vendored library version is 0.3.0', theme.libraryVersion() === '0.3.0', String(theme.libraryVersion()))
  ok('every result carries its library version', t.libVersion === '0.3.0', String(t.libVersion))
  ok('CSS header stamps the library version', t.css.includes('material-color-utilities 0.3.0'))
  ok('CSS header warns that roles are version dependent', /role values depend on this version/i.test(t.css))
  ok('Fidelity primaryContainer is the raw seed tone (0.3.0 semantics)', t.roles['primary-container'] === '#0b57d0', t.roles['primary-container'])
  ok('Fidelity primaryContainer is identical in light and dark (0.3.0 dropped Albers)', (await buildTheme({ seed: '#0B57D0', scheme: 'fidelity', dark: true })).roles['primary-container'] === '#0b57d0')

  // ---- the seed tints every surface -------------------------------------------------
  // neutral.chroma = seed.chroma / 8 and neutral.hue = seed.hue, so a saturated seed tints the whole
  // UI. A page can be fully compliant and still glare because of this; the tool must surface the number
  // and warn, or the designer has no way to see why it looks muddy.
  const loud = await buildTheme({ seed: '#BFE627', scheme: 'fidelity', dark: true })
  ok('seed HCT chroma measured', loud.seedHct.c === 73.5, String(loud.seedHct.c))
  ok('neutral chroma is reported', loud.neutralChroma != null && Math.abs(loud.neutralChroma - 73.5 / 8) < 0.2, String(loud.neutralChroma))
  ok('a very saturated seed warns', typeof loud.seedWarning === 'string' && /chroma/.test(loud.seedWarning))
  ok('the warning names the neutral tint', /neutral/.test(loud.seedWarning || ''))
  const calm = await buildTheme({ seed: '#819B22', scheme: 'fidelity', dark: true })
  ok('a calmer seed does not warn', calm.seedWarning === null, String(calm.seedWarning))
  ok('calm seed still reports neutral chroma', calm.neutralChroma != null && calm.neutralChroma < 8, String(calm.neutralChroma))
  // the tint is real, not theoretical: dark surfaces come out tinted, not neutral
  const surfaceRgb = loud.roles.surface
  ok('dark surface is tinted by the seed hue, not pure grey', (() => {
    const r = parseInt(surfaceRgb.slice(1, 3), 16), g = parseInt(surfaceRgb.slice(3, 5), 16), b = parseInt(surfaceRgb.slice(5, 7), 16)
    return Math.max(r, g, b) - Math.min(r, g, b) >= 3
  })(), surfaceRgb)
  // warning is carried through the pair helper too
  const loudPair = await buildThemePair({ seed: '#BFE627' })
  ok('pair results carry the warning', typeof loudPair.light.seedWarning === 'string')

  // ---- pinned against Google's algorithm (SchemeFidelity, seed #0B57D0) --------------
  // These are the values the Material algorithm produces; if the vendored library is swapped for a
  // broken build, or the seed is parsed differently, this fails.
  const PINNED = {
    '0': '#000000', '10': '#001847', '20': '#002b72', '30': '#0040a1', '40': '#0856cf',
    '50': '#3770ea', '60': '#5b8cff', '70': '#88a9ff', '80': '#b2c5ff', '90': '#dae2ff',
    '95': '#eef0ff', '99': '#fefbff', '100': '#ffffff',
  }
  const primaryTones = t.palettes.primary.tones
  const diffs = TONES.filter((x) => primaryTones[x].toLowerCase() !== PINNED[x])
  ok('primary palette matches the reference 13 tones', diffs.length === 0, diffs.map((x) => `${x}:${primaryTones[x]}!=${PINNED[x]}`).join(' '))
  ok('secondary tone 40 matches reference', t.palettes.secondary.tones[40] === '#4b5d8c', t.palettes.secondary.tones[40])
  ok('tertiary tone 40 matches reference', t.palettes.tertiary.tones[40] === '#a73a00', t.palettes.tertiary.tones[40])
  ok('neutral tone 40 matches reference', t.palettes.neutral.tones[40] === '#5c5e67', t.palettes.neutral.tones[40])

  // ---- schemes differ (a scheme that ignores the seed is a bug) ---------------------
  const exp = await buildTheme({ seed: '#0B57D0', scheme: 'expressive' })
  const fid = await buildTheme({ seed: '#0B57D0', scheme: 'fidelity' })
  ok('expressive and fidelity give different primaries', exp.roles.primary !== fid.roles.primary, `${exp.roles.primary} vs ${fid.roles.primary}`)
  ok('fidelity keeps the brand hue (tone 40 near the seed)', fid.palettes.primary.tones[40] === '#0856cf')
  for (const s of SCHEMES) {
    const one = await buildTheme({ seed: '#146C4E', scheme: s })
    if (!one.roles.primary) { ok(`scheme ${s} produces roles`, false); break }
  }
  ok('all advertised schemes run', true)
  let badSchemeThrew = false
  try { await buildTheme({ seed: '#000000', scheme: 'nope' }) } catch { badSchemeThrew = true }
  ok('unknown scheme rejects', badSchemeThrew)
  let badSeedThrew = false
  try { await buildTheme({ seed: 'not-a-colour' }) } catch { badSeedThrew = true }
  ok('bad seed rejects through buildTheme too', badSeedThrew)

  // ---- light vs dark ---------------------------------------------------------------
  const light = await buildTheme({ seed: '#146C4E', dark: false })
  const dark = await buildTheme({ seed: '#146C4E', dark: true })
  ok('dark surface is darker than light surface', parseInt(dark.roles.surface.slice(1), 16) < parseInt(light.roles.surface.slice(1), 16), `${dark.roles.surface} vs ${light.roles.surface}`)
  ok('dark on-surface is lighter than light on-surface', parseInt(dark.roles['on-surface'].slice(1), 16) > parseInt(light.roles['on-surface'].slice(1), 16))
  ok('dark is not an inversion of light', dark.roles.primary !== light.roles.primary)

  // ---- contrast levels -------------------------------------------------------------
  const c0 = await buildTheme({ seed: '#0B57D0', contrast: 0 })
  const c1 = await buildTheme({ seed: '#0B57D0', contrast: 1 })
  ok('higher contrast changes roles', JSON.stringify(c0.roles) !== JSON.stringify(c1.roles))

  // ---- CSS output ------------------------------------------------------------------
  const pair = await buildThemePair({ seed: '#146C4E' })
  const css = pair.css
  let depth = 0, dips = 0
  for (const ch of css) { if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth < 0) dips++ } }
  ok('CSS braces balance', depth === 0 && dips === 0, `depth=${depth} dips=${dips}`)
  ok('CSS has a light :root block', /^:root \{/m.test(css))
  ok('CSS has an explicit dark block', css.includes(':root[data-theme="dark"] {'))
  ok('CSS has a prefers-color-scheme block', css.includes('@media (prefers-color-scheme: dark) {'))
  ok('dark media block respects an explicit light choice', css.includes(':root:not([data-theme="light"])'))
  ok('CSS declares the core roles', ['--md-sys-color-primary:', '--md-sys-color-on-primary:', '--md-sys-color-surface-container-high:', '--md-sys-color-outline-variant:'].every((r) => css.includes(r)))
  ok('CSS declares ref palette tones', css.includes('--md-ref-palette-primary-40:') && css.includes('--md-ref-palette-neutral-99:'))
  ok('CSS header names the seed', css.includes('#146c4e'))
  ok('no empty declarations', !/:\s*;/.test(css))
  ok('no undefined values', !/: undefined/.test(css) && !/: NaN/.test(css))

  // every colour in the output is a 6-digit hex
  const values = [...css.matchAll(/--md-(?:sys-color|ref-palette)-[a-z0-9-]+:\s*([^;]+);/g)].map((m) => m[1].trim())
  ok('all declared colours are #rrggbb', values.length > 100 && values.every((v) => /^#[0-9a-f]{6}$/.test(v)), `${values.length} values`)
} catch (e) {
  fail++; console.error('  FAIL exception: ' + (e && e.stack ? e.stack : e))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
