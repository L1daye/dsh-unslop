# Changelog

All notable changes to this project. Versions follow semver; the plugin ships as an npm bundle and as
a GitHub release, and both carry the same tag.

## [0.6.8] — 2026-12-15

### Fixed — DSH 0.3.0 compatibility

- **DSH 0.3.0 removed `ctx.tools.register(tool, { when })`.** The extra argument was silently ignored, so
  every unslop tool became visible to every session and the per-session tier and surface switches stopped
  working. Ten tools are now registered in one per-agent registry and published with
  `ctx.tools.include()`; the host queries it with the viewing Agent on every step. On 0.3.x this is
  `AgentToolRegistry` (from `@deepseek-ai/dsh-tools/pipeline`); a checkout that cannot resolve the host
  package falls back to a contract-equivalent local registry.
- `agent/created` / `agent/disposed` keep the live Agent set, and every tier or surface change re-applies
  `set(agent, names)` for each live Agent, so the switch lands on the next step without re-registering.
- Tests: 236 assertions (was 230), with the host stub rewritten for the 0.3.0 `register(tool)` /
  `include(registry)` contract.

## [0.6.7] — 2026-12-07

### Fixed

- **A profile upgraded from 0.6.5 could open a design tier and still see `0/4`.** 0.6.5 coupled the
  tier to the global tool surface, so switching the tier to off wrote `enabled: false` into
  `bridge.json`; 0.6.6 removed the coupling but cannot un-write that file, and every upgraded profile
  therefore opened a tier with the surface still off.
- `apply()` now migrates that file **once at boot**, keyed on the coupling's exact fingerprint: no
  `updatedBy` field (0.6.5 never wrote one), `enabled: false`, and a legacy `design.json` whose tier is
  `off`. A surface switched off on purpose either carries `updatedBy` or a `design.json` tier that is
  not `off`, so it is left alone. Every 0.6.7 surface write is stamped `updatedBy: "surface"`, which
  makes a second migration impossible.
- Tests: 3 new assertions (230 total) cover the migration, the allow list it preserves, and the stamp.

## [0.6.6] — 2026-12-06

### Changed — **behavioural, read before upgrading**

- **The design tier is per session.** It used to live in one global `design.json`, so switching it in
  one conversation moved every other conversation with it. The tier is now stored per session in
  `plugins-data/unslop/sessions.json`, and **the default is `off`**: a conversation that never switched
  unslop on resolves to an empty tool set — neither `mcp__unslop__*` nor the six host tools enter its
  schema, and a call fails as an unknown tool.
- **After upgrading, open the composer chip once per conversation** and pick 原版 unslop or MD3E.
  Nothing breaks if you do not; the session simply has no unslop tools. This is the one migration
  step, and it is deliberate: a global default would have kept leaking unslop into unrelated work.
- `unslop_mode {mode:"off"}` no longer takes the global tool surface down with it. The surface
  (`all` / `core` / `off`) is a context-budget switch and stays global; whether a tool exists at all is
  now decided per session.

### Added

- `host/session-state.js` — the per-session tier store. `off` is stored as the absence of a record, so
  a profile that never used the feature has no file and the default cannot be ambiguous. Reads always
  hit disk: the gate runs at every step admission, and a cache would delay a switch to the next process
  event.
- Every tool registration carries a `when` gate (`ctx.tools.register(def, { when })`), so admission is
  re-resolved per step without re-registering anything — a tier switch cannot race a running step.
- The skill preamble now starts with **STEP 0**: if the unslop tools are absent from the session's tool
  list, the session is off — do not read references, do not plan design work, ask the user to switch
  the tier on. `MODE.md` says it is a hint, not authority.

### Fixed

- README facts now match the code: the "bold but systemless" fixture scores **24**, not 4;
  `story-path.mjs` is **26** lines, not 27; md3e chapters run **70–950 tokens**, not 50–270; the
  compatibility table lists the running **0.2.2-rc.5**; `sessions.json` is documented with its full
  path; the install section says the package has to land in the **profile's** `node_modules`, and that
  the tier has to be switched on before asking for work.
- The English and Chinese READMEs are back in step (the English tier row was missing "per session").

### Tests

`npm test` — **227 assertions, 0 failures** (was 196). The 31 new ones cover: a fresh session admits
nothing, enabling session A leaves session B off, switching A off leaves B alone, the surface tiers
still filter `admitted` globally, and the installed skill carries the STEP 0 guard.

## Earlier releases

| Tag | Date | Summary |
|---|---|---|
| v0.6.7 | 2026-12-07 | Repair the 0.6.5 tier-to-surface coupling on upgrade |
| v0.6.6 | 2026-12-06 | Make the design tier per session |
| v0.6.5 | 2026-12-03 | Keep unslop on the remediation side of the line |
| v0.6.4 | 2026-12-01 | Make the expressiveness checks a ceiling, not a checklist |
| v0.6.3 | 2026-11-30 | Stop hardcoding the reported version |
| v0.6.2 | 2026-11-30 | Give the shape library a real vocabulary |
| v0.6.1 | 2026-11-30 | Surface the seed tint that makes a compliant palette glare |
| v0.6.0 | 2026-11-30 | Distinguish M3E from compliant-but-quiet M3 |
