# Architecture Decision Records

The decisions behind `<md-input>`: a toolbar and a
[`<markdown-area>`](https://github.com/substrate-system/markdown-area)
editor, wrapped in one custom element.

Where a decision is the same as one in `markdown-area`, the record names
the `markdown-area` record that it follows. Those are in
[that repo's `docs/adr/`](https://github.com/substrate-system/markdown-area/tree/main/docs/adr).

ADR-001 to ADR-009 came with the repo this one started from. They
describe code that is gone, and are kept as history. Numbers are never
reused.

| # | Decision | Date | Status |
|---|----------|------|--------|
| [ADR-001](ADR-001-web-component-base-class.md) | Build on the `WebComponent` base class | 2026-07-28 | Superseded by [ADR-010](ADR-010-microtags-builder.md) |
| [ADR-002](ADR-002-idempotent-registration.md) | Register elements idempotently | 2026-07-28 | Superseded by [ADR-011](ADR-011-idempotent-registration.md) |
| [ADR-003](ADR-003-light-dom.md) | Render into light DOM | 2026-07-28 | Superseded by [ADR-012](ADR-012-light-dom-refs.md) and [ADR-014](ADR-014-content-model.md) |
| [ADR-004](ADR-004-attributes-as-state.md) | Attributes are the public state interface | 2026-07-28 | Superseded by [ADR-016](ADR-016-forwarded-attributes.md) |
| [ADR-005](ADR-005-namespaced-events.md) | Emit namespaced custom events | 2026-07-28 | Superseded by [ADR-017](ADR-017-no-custom-events.md) |
| [ADR-006](ADR-006-fouce-mitigation.md) | Mitigate FOUCE in two layers | 2026-07-28 | Superseded by [ADR-018](ADR-018-keep-undefined-host-visible.md) |
| [ADR-007](ADR-007-dual-format-distribution.md) | Ship ESM and CJS, keep compiled output out of git | 2026-07-28 | Superseded by [ADR-020](ADR-020-conditional-builds.md) |
| [ADR-008](ADR-008-browser-tests.md) | Run tests in a real browser | 2026-07-28 | Superseded by [ADR-021](ADR-021-test-seams.md) |
| [ADR-009](ADR-009-self-deleting-scaffold.md) | Scaffold once with a self-deleting CLI | 2026-07-28 | No longer applies |
| [ADR-010](ADR-010-microtags-builder.md) | Build on the microtags `define` builder | 2026-12-24 | Current |
| [ADR-011](ADR-011-idempotent-registration.md) | Register the element idempotently, through microtags | 2026-12-24 | Current |
| [ADR-012](ADR-012-light-dom-refs.md) | Render a toolbar and an editor into light DOM | 2026-12-24 | Superseded by [ADR-024](ADR-024-light-dom-refs.md) |
| [ADR-013](ADR-013-plain-wrapper.md) | A plain wrapper whose editor owns the form field | 2026-12-24 | Current |
| [ADR-014](ADR-014-content-model.md) | Content is text or a fallback textarea, and nodes are moved | 2026-12-24 | Current |
| [ADR-015](ADR-015-toolbar-markup.md) | The toolbar is markup with `data-command` | 2026-12-24 | Superseded by [ADR-023](ADR-023-md-toolbar-element.md) |
| [ADR-016](ADR-016-forwarded-attributes.md) | Forward a fixed list of attributes to the editor | 2026-12-24 | Current |
| [ADR-017](ADR-017-no-custom-events.md) | Emit no custom events in v1 | 2026-12-24 | Current |
| [ADR-018](ADR-018-keep-undefined-host-visible.md) | Keep the undefined host visible | 2026-12-24 | Current |
| [ADR-019](ADR-019-twin-parity.md) | Match a bare twin under any delivery timing | 2026-12-24 | Current |
| [ADR-020](ADR-020-conditional-builds.md) | Ship server, client and hydrate builds by export condition | 2026-12-24 | Current |
| [ADR-021](ADR-021-test-seams.md) | Test in a browser, in Node, and with a chaos suite | 2026-12-24 | Current |
| [ADR-022](ADR-022-host-that-lost-a-part.md) | A host that lost a part builds it again | 2026-12-25 | Current |
| [ADR-023](ADR-023-md-toolbar-element.md) | The toolbar is an `<md-toolbar>` element | 2026-12-26 | Current |
| [ADR-024](ADR-024-light-dom-refs.md) | Render an `<md-toolbar>` and an editor into light DOM | 2026-12-26 | Current |

The current records describe `microtags` 0.1.15 and
`@substrate-system/markdown-area` 0.0.8, the versions in `package.json`.
Much older ones lose content between the tags
([ADR-014](ADR-014-content-model.md)) or have no `format()`
([ADR-023](ADR-023-md-toolbar-element.md)). A `^` range on a `0.0.x`
version matches that version only, so a new `markdown-area` is always a
deliberate edit.

See also [the glossary](../GLOSSARY.md).
