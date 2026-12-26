# captured-content-reparse-adds-no-active-nodes

## What led here
Children are serialized with `outerHTML` (src/index.ts:53-55) and parsed
again through `innerHTML` (src/index.ts:101-108). HTML serialization is
not a faithful round trip: comment data and the text of HTML raw-text
elements (`style`, `script`, `xmp`, `iframe`, `noscript` with scripting
on) are written unescaped. A host that puts untrusted data into such a
node with safe DOM APIs (`textContent`, `createComment`) has inert data
until the component reparses it.

## Invariant
Rendering adds no element or event-handler attribute that was not present
in the children as they were before capture, other than the component's
own `div`, `p`, `ul`, `li`. A stronger form: each `li` child is
`isEqualNode` to the child captured.

## What was run
`scratchpad/exp-pd-security/run.mjs`, Chromium 1255, built bundle. Child
built with DOM APIs, then element appended to the document. Probe is an
`img` with an `onerror` counter placed in text or comment data.

| child | img before | img after | handler ran |
|---|---|---|---|
| style textContent | 0 | 1 | yes |
| comment inside div | 0 | 1 | yes |
| xmp textContent | 0 | 1 | yes |
| noscript textContent | 0 | 1 | yes |
| script type=application/json textContent | 0 | 1 | yes |
| iframe textContent | 0 | 1 | yes |
| div textContent and title (control) | 0 | 0 | no |

Current code: VIOLATED (observed).

## Parsed page markup is enough (ran it)

No DOM API construction is needed. Markup assigned to `innerHTML` of a
`<main>` served over http, with a failing `img` carrying a counting
`onerror`, was inert after the first parse and ran once `md-input` was
defined and re-serialized it. Script
`scratchpad/exp-oq-c/parsed.cjs` and `parsed2.cjs`, Chromium 1255, built
bundle.

| markup inside `<md-input>` | handler runs before define | after |
|---|---|---|
| `<form><math><mtext></form><form><mglyph><style></math><img ...>` | 0 | 1 |
| `<math><mtext><table><mglyph><style><img ...>` | 0 | 1 |
| `<div><form><math><mtext></form><form><mglyph><style></math><img ...>` | 0 | 1 |

These are parser mutation cases: the first parse keeps the `img` as raw
text in a `style`, and the second parse puts it in a different namespace
context. The workload generator should include parsed markup of this
shape (form nesting, `math` and `svg` foreign content, `table` foster
parenting), not only DOM-built trees. The same run showed that
`style` and `<!--a--!>` comment cases written as plain markup stayed
inert.

The page must be served over http. On an `about:blank` page
`localStorage` access throws, `render` never runs, and the probe passes
vacuously (seen while writing this experiment).

## Related: DOM clobbering of the capture itself
`node.outerHTML` on a `form` child is overridden by a descendant control
named `outerHTML`. Parsed markup
`<md-input><form><input name="outerHTML"></form></md-input>` rendered as
`<li>[object HTMLInputElement]</li>`: the authored form is gone. `name`
and `id` are often allowed by sanitizers. Observed.

## Also from reading
Authored elements that already had live behavior (`img onerror`,
`autofocus`, `iframe`, media autoplay) are recreated on every render, so
their effects repeat on each reconnect. That is replay rather than new
activation and is not counted against this invariant.

## Instrumentation (all MISSING)
- WITHDRAWN after evaluation (see Evaluation refinements, below).
  SUT: in `render`, after the `innerHTML` assignment, compare each
  `li.firstElementChild` with the captured node (keep the nodes or clones
  in addition to strings, in test instrumentation only):
  `assertAlways(equal, 'captured child survives re-serialization
  unchanged', ...)`.
- Workload: generate child trees including raw-text elements and
  comments, assert the probe counter stays 0
  (`assertAlways(hit === 0, 'md-input reparse activates nothing that
  was inert as authored')`).
- `assertSometimes(childHasRawTextOrComment, 'captured a child whose
  serialization is not escaped')` to show the generator covers it.

## Open Questions
- Is it in scope for a host to hand the component DOM-built children, or
  only parsed markup? Matters for the raw-text and comment rows of the
  first table, which need DOM API construction. The property is violated
  either way (parsed-markup table above and the clobbering case), so the
  answer only sets how wide the generator is. `(needs human input)`
- Does Firefox or WebKit serialize and reparse these the same way? A
  different result narrows the property to some engines.
  `(partial: violated in Chromium and WebKit; Firefox not run)`

### Investigation Log

#### Are DOM-built children in scope, or only parsed markup?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/. Ran parsed-markup cases (tables
  above).
- Found: ADR-004:47 claims the component works from a framework that
  assigns properties, but says nothing about children. ADR-003 speaks of
  "light-DOM children the consumer wrote" and src/index.ts:38-41 of
  children "as they were authored"; neither names an authoring route.
  README "Use" shows markup only. Three parsed-markup inputs violate the
  invariant without any DOM API construction.
- Not found: a statement about DOM-built children.
- Conclusion: `(needs human input)`. The invariant and assertion type are
  unaffected; the severity does not depend on the answer as much as
  first assumed.

#### Does Firefox or WebKit serialize these the same way?

- Examined: repo docs, package.json and CI for a supported browser list;
  the experiments above.
- Found: no supported browser list. Only Chromium 1255 was run.
- Not found: any Firefox or WebKit result. They were outside the browser
  limit set for this investigation.
- Conclusion: `(partial)`. Can be settled by running the same scripts in
  those engines.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Coverage 3 and implementability I7.1: the SUT-side `Always` "captured child survives re-serialization unchanged" is WITHDRAWN. It repeated the child-equality oracle of slotted-element-round-trip-fidelity, and keeping node clones in instrumentation perturbs the page (a live clone re-fires `img onerror`). This property keeps only the activation probe and its coverage anchor.
- Implementability table: probes in parsed markup need an inert baseline.
- Wildcard W9: WebKit (Playwright build 2388) reproduces the violation: a `<style>` holding `</style><img onerror=...>` and a comment holding `--><img onerror=...>` both ran the probe after render. Firefox builds in the cache failed to launch. Question stays partial.
