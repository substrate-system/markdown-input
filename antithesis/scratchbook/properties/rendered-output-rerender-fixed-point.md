# rendered-output-rerender-fixed-point

A new instance built from a rendered element's output renders to that
same output.

Fixed point: let `E` be a rendered element and `R(x)` the element that
results from connecting a fresh instance made from `x` (clone, or parse
of its serialization). Then `R(E).outerHTML == E.outerHTML`, so every
later generation is equal too.

This differs from `reconnect-render-fixed-point`: there the state is
`#slotted` on one instance, which stops the nesting after one step.
Here every generation is a new instance with an empty `#slotted`, and
nothing in the DOM marks the children as rendered output, so the growth
never stops. A per-instance "already rendered" flag would satisfy the
reconnect property and leave this one violated.

## What led here

`src/index.ts:52-56` treats all element children of a fresh instance as
authored. `src/index.ts:101-108` writes its output into the same light
DOM. `example/index.ts:10-13` names this hazard in a comment and
`test/index.ts:6` uses the pattern (`document.body.innerHTML +=`).

## Observed (ran, headless Chromium shell 1255, built index.min.js)

`cloneNode(true)` + replace, and serialize + reparse, gave identical
counts. `p` count per generation 0..4:

| Authored markup | p | depth | len |
|---|---|---|---|
| empty, or text only | 1,2,3,4,5 | 2,5,8,11,14 | 120,228,336,444,552 |
| `<em>a</em>` | 1,2,3,4,5 | 4,7,10,13,16 | 139,247,355,463,571 |
| `example="X"` | 1,2,3,4,5 | 2,5,8,11,14 | 126,228,330,432,534 |
| `example="X"` + `<em>a</em>` | 1,2,3,4,5 | 4,7,10,13,16 | 145,247,349,451,553 |

- `wrap.innerHTML += '<span></span>'` on a parent holding an empty and a
  one-child instance: each append added one level to BOTH (p counts 1/1,
  2/2, 3/3, 4/4).
- 300 reparse generations of `<em>a</em>`: li=p=generation+1. Depth grew
  by 3 per generation until it reached 512 between generation 165 and
  170, then stayed at 512 (Chromium's parser depth cap changes the tree
  shape). Length kept growing: 29679 at generation 300. Exactly one
  `<em>` throughout.
- Server-rendered markup upgraded later (a real page load whose body is
  the previous generation's `outerHTML`, script after the markup): p=1,
  2,3,4 for loads 0..3.
- Same, with a classic script in `<head>` (element defined before the
  parser reaches the tag; the harness stripped the bundle's `export` and
  wrapped it in an IIFE, standing in for a consumer re-bundle, because
  the shipped `dist/index.min.js` is an ES module): the template is rendered into the empty
  element and the parser appends the server's template after it as a
  sibling. Top-level children 2,3,4,5 and p=1,2,3,4 for loads 0..3.
  `li` stays 0, so this is duplication, not nesting.

Violated in every case run.

## Failure scenario

Server-side rendering or static snapshotting of the page, a framework
that clones templates from live DOM, `innerHTML +=` on any ancestor,
drag-and-drop libraries that clone the dragged node. Each cycle adds a
visible placeholder and a level of lists. Listeners and input state on
the previous generation are also lost.

## Instrumentation (all MISSING, per existing-assertions.md)

- Workload: after each clone, reparse or ancestor `innerHTML +=`,
  `assertAlways(after.outerHTML === before.outerHTML, "md-input rebuilt
  from its own output renders the same DOM", {generation, authored})`.
- Workload, anchor to show the path ran:
  `assertSometimes(generation >= 2, "md-input was rebuilt from rendered
  output twice or more")`.
- SUT side at `src/index.ts:53`: an
  `assertUnreachable('md-input captured its own rendered template as
  authored content')` would help search, but it needs a marker on the
  rendered wrapper that does not exist today.

Needs only operation sequences for clone and reparse. The before-parse
variant depends on script arrival relative to parsing. With the shipped
ES module that needs an `async` module script or a consumer re-bundle;
network delay can then vary the order.

Reproduce: `exp.js` and `ssr.cjs` in
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-pd-idempotency/`
(temporary).

## Open Questions

- Are clone, reparse and server-rendered upgrade supported? If only
  server rendering is out of scope, the two page-load cases leave the
  invariant; clone and `innerHTML +=` are ordinary host operations.
  `(needs human input)`
- Is the fixed point meant to be exact serialization, or may the
  component drop or rewrite wrapper markup? The workload would then
  compare a normalized form (count of template wrappers and of authored
  nodes) instead of strings. `(needs human input)`

## Additional evidence (focus: Resource Boundaries)

The growth is linear per generation for one instance but quadratic for a
list that grows by ancestor `innerHTML +=`, because every existing item
gains a level on every append. Ran headless Chromium shell 1255, built
`index.min.js`, appending `<md-input></md-input>` to `body` k times
(single run; times are from one developer machine):

| k | elements under body | body.innerHTML chars | max depth | last append |
|---|---|---|---|---|
| 10 | 220 | 6060 | 30 | 0.3 ms |
| 40 | 3280 | 89040 | 120 | 5.5 ms |
| 80 | 12960 | 350880 | 240 | 32 ms |
| 160 | 51520 | 1392960 | 480 | 221 ms |
| 320 | 205440 | 5308148 | 513 | 1165 ms |

Element count is 2k^2 + 2k. Clone generations of one instance holding
`<b>x</b>` add 4 elements each with no ceiling (2805 elements at
generation 700); only depth stops, at Chromium's parser cap of 512, where
the tree shape changes. A size bound is a useful second check beside the
exact comparison, and survives a change of serialization:
`assertAlways(el.getElementsByTagName('*').length <= C + 2 * authored,
'md-input subtree size stays bounded by authored content')` (MISSING,
per existing-assertions.md). C is the template's own element count.

### Investigation Log

#### Are clone, reparse and server-rendered upgrade supported?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows.
- Found: no doc states that cloning, reparsing or upgrading
  prerendered output is supported. ADR-004 says attributes work from
  "server-rendered markup", which is about authored attributes, not
  markup that already holds the component's rendered output.
  `example/index.ts:10-13` calls re-capture after `innerHTML +=` a
  hazard and avoids it, so the outcome is regarded as unwanted there.
  `microtags` is a declared dependency that nothing imports; it is not a
  statement about server rendering of this element.
- Not found: a support statement either way, or any marker or guard in
  the code for already-rendered markup.
- Conclusion: `(needs human input)`.

#### Exact serialization, or may the component rewrite wrapper markup?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows.
- Found: nothing specifies the rendered markup. The only test asserts
  that the element exists.
- Not found: any contract on the template's shape.
- Conclusion: `(needs human input)`. The workload can start with a
  normalized comparison if an exact one proves too strict.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I6: the marker has to be a DOM attribute, which changes serialized output, so the SUT-side `Unreachable` runs only against the instrumented build.
- Implementability I7.6: equality gated on round-trippable slotted content so a serialization defect is not reported under this message.
