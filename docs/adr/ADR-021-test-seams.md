# ADR-021: Test in a browser, in Node, and with a chaos suite

**Date:** 2026-12-24

Supersedes [ADR-008](ADR-008-browser-tests.md). Follows
`markdown-area`'s ADR-008.

## Context

ADR-008 ran every test in a real browser, because DOM emulation is
weakest where custom elements are interesting. That is still true. It no
longer covers everything: the package also renders on a server, has a
build with no render code, and resolves differently under each export
condition ([ADR-020](ADR-020-conditional-builds.md)).

The chaos suite found 127 faults in the template code while `npm test`
passed.

## Decision

### Seams

Tests drive the element as a page, a user or a consumer of the package
does, at these seams:

| Seam | File | Script | Runs in |
| --- | --- | --- | --- |
| Browser element | `test/index.ts`, `test/browser/` | `test:browser` | Chromium |
| Server | `test/ssr.ts` | `test:ssr` | Node |
| Hydrate bundle | `test/hydrate.ts` | `test:hydrate` | Chromium |
| Generic | `test/generic.ts` | `test:generic` | Chromium |
| Package | `test/dist.ts` | `test:dist` | Node |
| Chaos regression | `test/chaos/` | `test:chaos` | Node, Chromium or WebKit |

`npm test` runs `test:types`, `test:ssr`, `test:dist`, `test:browser`,
`test:generic` and `test:hydrate`, in that order. `test:types`
type-checks the source, the demos and the tests.

The toolbar has two modules in `test/browser/`. `md-toolbar.ts` tests a
standalone `<md-toolbar>`, and `toolbar.ts` tests the one inside an
`<md-input>` ([ADR-023](ADR-023-md-toolbar-element.md)). The server,
hydrate, generic and package suites test the standalone toolbar beside
the `<md-input>`, in the files above.

The first five suites use `@substrate-system/tapzero`, and `tapout` runs
the browser ones. `test:browser`, `test:generic` and `test:ssr` import
from `src/`. `test:dist` and `test:hydrate` build first and test
`dist/`, by the package's own name.

### The bare twin

Wherever content, forms, moves or timing are involved, the expected
value comes from a **bare twin**: a bare `<markdown-area>` with the same
content and the same forwarded attributes, put through the same steps.
The wrapper is correct when its editor and the twin agree. No test
repeats the editor's rules.

### The chaos suite

`test/chaos/` has property tests, with Hegel on `node:test` and
Playwright. It covers what the other suites cannot reach: a script that
arrives in the middle of an element, a lost or stalled response, Trusted
Types, XHTML documents, a clean install, a failed release.

It runs with `npm run test:chaos` and is not part of `npm test`, because
it starts many browsers and takes minutes. It runs on Chromium, and on
WebKit with `CHAOS_BROWSER=webkit`.

A chaos test that fails because of a fault in a dependency is skipped,
with a reason that names the issue. The fault is not worked around here.

### What is not tested

No test checks the text of rendered HTML, a CSS value, layout or the
docs.

## Consequences

A change in `markdown-area` that changes the editor's behavior does not
break the tests, as long as the wrapper still matches it.

`npm test` needs Playwright's Chromium, and builds the package twice.

`npm test` passing does not mean that the chaos suite passes. Run the
chaos suite after a change to rendering, content, timing, the build or
the exports.
