# Third-party notices — dsh-unslop

This plugin vendors the unslop skill from **heydamir/unslop**:

- Source: https://github.com/heydamir/unslop
- Author: Damir Sokolovsky ([@heydamir](https://x.com/heydamir), https://heydamir.design/unslop)
- License: **CC BY 4.0** — see `LICENSE-unslop-CC-BY-4.0.txt`

Vendored verbatim under `skills/unslop/`:

- `SKILL.md` (the workflow method)
- `references/signs.md`, `tokens.md`, `visuals.md`, `refs.md`, `effects.md`, `rtl.md`
- `scripts/snapshot.mjs`, `scripts/story.mjs`, `scripts/story-path.mjs`

The MCP server (`mcp/server.mjs`), the host bridge (`host/index.js`, `host/mcp-client.js`) and the
packaging around it are original to this plugin (MIT). Per CC BY 4.0, the unslop credit
(`unslop by @heydamir`) is kept in the skill, the generated story videos, and this notice.

Attribution requirement: any redistribution or adaptation of the unslop skill content must credit
Damir Sokolovsky and link back to the repository above.

## material-color-utilities

The theme generator (`mcp/theme.mjs`) vendors Google's official colour algorithms rather than
reimplementing HCT:

- Source: https://github.com/material-foundation/material-color-utilities
- Package: `@material/material-color-utilities` **0.3.0**
- License: **Apache-2.0** — full text at `vendor/material-color-utilities/LICENSE`
- Copyright 2021–2023 Google LLC

Vendored verbatim under `vendor/material-color-utilities/` (the published npm tarball, minus `.js.map`
source maps, which are build artefacts). No files were patched: 0.3.0 is used precisely because its
published build has no extensionless ESM imports, unlike 0.4.0.

**Version is pinned deliberately and matters.** 0.2.7 and 0.3.0 disagree on some role values from the
same seed and scheme: 0.3.0 removed `performAlbers` from Fidelity's `primaryContainer` (it is now the
raw seed tone, identical in light and dark) and tightened `primary`'s contrast curve from `(1,1,3,7)` to
`(1,1,3,4.5)`. Every generated result therefore stamps the library version, so a comparison across
versions is never mistaken for a bug.

The algorithm is not modified. `mcp/theme.mjs` is original to this plugin (MIT) and only calls into it:
it parses a seed colour, drives the official `Scheme*` classes, and renders the resulting roles as CSS.

