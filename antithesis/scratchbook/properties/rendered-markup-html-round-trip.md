# rendered-markup-html-round-trip

## What led here
A light DOM component's output becomes part of the host page's HTML.
`render` (`src/index.ts:102-107`) puts `<div>`, `<p>` and `<ul>` inside
the host. Built through `innerHTML` on the element, that is legal
wherever the element sits. As HTML text it is not: a `<div>` start tag
closes an open `<p>`. An `<md-input>` in a paragraph, a natural spot for
an input, renders to a tree that its own serialization cannot express.

`rendered-output-rerender-fixed-point` is about a fresh instance rendering
over old output. Here no instance is created: the check parses in an inert
document, so it would remain violated if re-rendering were idempotent.

## Property
Wherever `<md-input>` can be authored in HTML, serializing the rendered
page and parsing it again without running the component gives the same
tree.

## Evidence (ran it)
`exp-pd-wildcard/run.cjs`, section E5. Page rendered, `body.innerHTML`
read, parsed with `DOMParser` (no custom element upgrade there), then
serialized again.

| Authored | Same after round trip |
|---|---|
| `<div><md-input></md-input></div>` | yes |
| `<p>x <md-input></md-input> y</p>` | no |
| `<p>x <md-input><b>a</b></md-input></p>` | no |

In the failing cases the result is
`<p>x <md-input></md-input></p><div>...</div>`: the host is empty and its
content has become a following sibling, with a stray `<p></p>` after it.

Current code: VIOLATED when the host is inside a `<p>`.

### Which parents break it

`exp-oq-b/rt.cjs` in the session scratchpad (Chromium 1255, same
method, authored child `<b>a</b>`, one run per case).

- Round-trips: as direct parent `div`, `section`, `span`, `a`, `em`,
  `label`, `button`, `h1`, `h2`, `blockquote`, `address`, `pre`, `form`,
  `summary`, `caption`, `dt`, `dd`, `li`, `td`, `th`.
- Fails: `p`; `span`, `a`, `em` or `label` inside `p`; `p` inside `li`;
  `p` inside `td`. In each the reparsed host has no children.
- `button` inside `p` round-trips.

So the trigger in these cases is an open `<p>` ancestor, not the direct
parent and not phrasing content as such. A `button` between the two
shields it, which matches the HTML parser's "button scope" rule for
closing a `p`.

## Failure scenario
Anything that stores or transports the page as HTML after rendering:
prerendering to static HTML, "save page", a rich text editor or CMS that
saves `innerHTML`, `innerHTML +=` on an ancestor of the paragraph. The
paragraph is split and the component's old output is orphaned outside it.
These consumers were not run individually.

## Instrumentation (all MISSING, per existing-assertions.md)
- Workload: after render, for a random wrapper among `div`, `li`, `p`,
  `p > span`, `p > label`, `p > a`, `li > p`, `p > button` (a parent set
  with no `p` ancestor never fails): `assertAlways(reparsed === serialized,
  'rendered md-input markup round-trips through HTML parsing')`.
- Slotted children can break the round trip on their own; use neutral
  children (`b`, `span`) so a failure is attributable to the template.

## Angle
Deterministic; random parent choice only. No fault timing.

## Open Questions

- Is an `<md-input>` inside a `<p>` (directly or through inline elements)
  supported? If not, the property narrows to hosts with no `<p>`
  ancestor, where every case tried passed. `(needs human input)`
- Will a rewrite keep block elements in the light DOM? If output moves to
  a shadow root, the property is satisfied by construction for
  `innerHTML`. ADR-003 currently mandates light DOM and says not to call
  `attachShadow`. `(needs human input)`

### Investigation Log

#### Is `<md-input>` inside `<p>` or another phrasing-only parent supported?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows; 20 direct parents and 7 nested wrappers by
  experiment.
- Found: the README HTML example places the element in a `<div>`. Only a
  `<p>` ancestor broke the round trip; `span`, `label`, `h1` and `button`
  parents passed.
- Not found: any rule about where the element may be placed.
- Conclusion: `(needs human input)`.

#### Will a rewrite keep block elements in the light DOM?

- Examined: ADR-003, `src/index.ts`, README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows.
- Found: ADR-003 decides on light DOM via `this.innerHTML` and no
  `attachShadow`.
- Not found: any statement about the template's elements in a rewrite.
- Conclusion: `(needs human input)`.
