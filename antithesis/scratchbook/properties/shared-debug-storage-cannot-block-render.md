# shared-debug-storage-cannot-block-render

## What led here
`debug('connected')` is the first statement of `connectedCallback`
(src/index.ts:47). The browser logger reads `localStorage.DEBUG` on every
call (node_modules/@substrate-system/debug/dist/browser/index.js:15-31)
and, for values other than `*`, builds `new RegExp` from each
comma/space separated word with only `*` translated
(`createRegexFromEnvVar`, debug/dist/index.js:19-23). No try/catch.
`localStorage.DEBUG` is one key shared by all code on the origin and is a
common convention of other libraries.

## Invariant
Whatever the storage state (access throws, or `DEBUG` holds any string),
a connected `md-input` renders. Logging configuration is data and must
not decide control flow.

## What was run
`scratchpad/exp-pd-security/run.mjs`, built minified bundle:
- `DEBUG='('`: pageerror `Invalid regular expression: /^($/`, innerHTML
  length 0.
- `DEBUG='app:['`: same, unterminated character class, not rendered.
- `DEBUG='other:*'`, `'md-input'`: rendered.
- iframe `sandbox="allow-scripts"` (no same-origin) with the bundle
  inline: element defined, authored `<em>k</em>` untouched, pageerror
  reading `localStorage`.

Current code: VIOLATED (observed).
The invalid-pattern trigger does not require a restricted context: an
ordinary page is enough. The pattern is read on every call, so a value
written after load breaks the next connect and the next `example` change
(src/index.ts:93 throws before the DOM update; ran it, see below: the
attribute took the new value and the paragraph kept the old one).

`disconnectedCallback` is gated the same way: `debug('disconnected')`
(src/index.ts:73) runs before `disconnect()` (:74), so `remove()` during a
storage fault leaves the observer attached. That consequence is carried by
`one-observer-iff-connected`.

## Instrumentation (all MISSING)
- Workload: choose `DEBUG` from a generator that includes regex
  metacharacters, or deny storage, before and between operations;
  `assertAlways(rendered, 'md-input renders regardless of debug storage
  state')`.
- `assertSometimes(storageReadThrewOrPatternInvalid, 'connected md-input
  with hostile debug storage')`.

## Open Questions

- Should the guard go in `md-input` (its call sites) or in
  `@substrate-system/debug`? The invariant is the same either way.
  `(needs human input)`
- Is sandboxed embedding a supported host? If not, the invalid-pattern
  case still violates the property on a normal page.
  `(needs human input)`

## Additional evidence (focus: Failure Recovery)

Recovery after the storage fault clears (ran it,
`exp-pd-failure-recovery/run.mjs`, `Storage.prototype.getItem` patched to
throw during upgrade, then restored): the element stayed unrendered with
no self-recovery, then `el.remove(); body.append(el)` rendered it with its
current children, including ones edited or added while it was failed. The
throw at line 47 happens before capture, so no stale state is left. While
the fault was on, `setAttribute('example', ...)` also threw from line 93.
Possible liveness sub-check (MISSING):
`assertSometimes(renderedAfterReconnect, "md-input recovered by reconnect
after debug storage fault cleared")`.

## Additional evidence (focus: Wildcard)

Differential run over ten `DEBUG` values, comparing `outerHTML` with the
unset case (`exp-pd-wildcard/run.cjs`, section E2, Chromium 1255). Equal to
the baseline: unset, empty, `*`, `md-input`, `md-*`, `other`, `*foo+*`.
Different: `(`, `[a`, and `md-input,(`. The last shows that one bad entry
in a list disables rendering even when a valid entry precedes it.
In the failing cases the element still matched `:defined`, so the
component stylesheet no longer hides it. This suggests a stronger, simple
oracle: the DOM is identical with logging on, off, or misconfigured
(`assertAlways(html === htmlWithDebugUnset, 'md-input output does not
depend on the DEBUG setting')`, MISSING).

### Investigation Log

#### Is the fault owned here or by `@substrate-system/debug`?

- Examined: `src/index.ts:47,64,73,93`; `package.json`; the installed package's `dist/browser/index.js`, `dist/index.js` and README; `docs/`.
- Found: The throw originates in the dependency (no try/catch around `getItem` or `new RegExp`). The gating is this repo's choice: the call is the first statement of the lifecycle callbacks. The package is a devDependency bundled into `dist/index.min.js`, and its README documents a `noop` export and build-time swaps to keep it out of production, which this repo's build does not use.
- Not found: Any statement in either package about whether logging may throw, or about where a guard belongs.
- Conclusion: Factual part answered; the choice of where to fix needs a human. The property is unchanged.

#### Is sandboxed embedding a supported host?

- Examined: README, `docs/adr/`, `docs/GLOSSARY.md`, `example/`, searched for `sandbox` and `iframe`.
- Found: No mention.
- Not found: Any statement of supported hosts.
- Conclusion: Needs human input. The invalid-pattern case violates the property without a sandbox.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I1 (ran): from a sandboxed frame the module request is blocked by CORS, so the planned page never defined the element and the property would have failed for the wrong reason. Recovery is exercised with a patched `Storage.prototype.getItem` on an ordinary page.
