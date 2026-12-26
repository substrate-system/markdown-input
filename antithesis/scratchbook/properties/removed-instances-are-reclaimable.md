# removed-instances-are-reclaimable

After an `md-input` is removed and the host drops its own references, the
instance can be garbage collected. Nothing the component creates holds it.

## What led here

Resource review of everything that outlives a call:

- `#observer` (`src/index.ts:44,61-69`) observes the host itself. The
  observer is owned by the node, so even a leaked one (see
  one-observer-iff-connected) does not root it, by reading.
- `#slotted` (`src/index.ts:42,52-56`) is a private field of strings and
  dies with the instance.
- The base class module cache `handlerKeys`
  (`node_modules/@substrate-system/web-component/dist/index.js:147-150`)
  holds attribute names only, and `observedAttributes` has one entry.
- The component adds no `window` or `document` listener and no timer.

So the current code has no rooting reference that I could find. The
property is a regression guard for the editor the README describes: a toolbar, a
`selectionchange` or `keydown` listener on `document`, a module level
instance list or a debounce timer would each break it.

## Observed (ran, headless Chromium shell 1255, built index.min.js)

- 500 instances with a 1000 character child, appended and removed, only a
  `WeakRef` kept, then `HeapProfiler.collectGarbage` twice: 0 alive.
- 200 instances that also got a child appended (so the observer callback
  ran), an `example` change and a move before removal: 0 alive.
- Both runs with `localStorage.DEBUG` unset and set to `md-input`.

Current code: SATISFIES in these runs. Not run: instances with a leaked
observer from the re-entrant case.

## Failure scenario

A single page app mounts and unmounts the editor on each route change. A
rooted instance keeps its subtree, its `#slotted` copy of the authored
markup and any state the editor adds, for the life of the tab.

## Implementation notes

- Needs only operation sequences; no fault timing.
- The driver needs CDP (`HeapProfiler.collectGarbage`), since pages
  cannot force collection. Collect, yield a task, collect again before
  checking, because `WeakRef` targets are kept until the current job ends.
- The workload must not hold element handles (Playwright `ElementHandle`,
  closures, global arrays).
- With DEBUG on, the logger passes `mutation.addedNodes` to
  `console.log` (`src/index.ts:64`). A console client may retain those
  nodes and, through `parentNode`, the host. This did not happen in the
  run above, but if the check fails, repeat it with DEBUG unset.

## Suggested assertion (MISSING, per existing-assertions.md)

Workload, after forced collection:
`assertAlways(aliveRemoved === 0,
'removed md-input instances are garbage collected', { aliveRemoved })`.

No SUT-side assertion is needed.

## Open Questions

- Will a rewrite register anything outside the element (document
  listeners, shared registries)? If yes, this becomes a primary check and
  priority rises. If the element stays self contained, it is a cheap
  guard that is unlikely to fail. `(partial: markdown-area, which the
  README says this builds on, adds a document selectionchange listener;
  whether md-input will use it is not stated)`

### Investigation Log

#### Will a rewrite register anything outside the element?

- Examined: README, `package.json` dependencies, `src/index.ts`,
  `markdown-area/dist/element.js`,
  `markdown-toolbar-element/dist/index.js`.
- Found: `src/` imports none of the three editor dependencies today.
  `element.js` (around lines 260-290) adds a `selectionchange` listener
  on `host.ownerDocument` and removes it through an `onRelease` callback.
  The toolbar element's listeners seen are on itself.
- Not found: a statement of how `md-input` will use either package.
  When `onRelease` runs was not traced or tested.
- Conclusion: partial. The risk is concrete enough that the guard is
  worth keeping.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I7.3 (ran): a removed instance holding an `img` whose request never answers survived three forced collections. Under latency faults that is a false violation, so children must make no network requests (or loads must settle), with a `div` twin and a dedicated page.
