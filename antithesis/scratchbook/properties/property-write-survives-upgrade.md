# property-write-survives-upgrade

## What led here

Protocol contracts lens. ADR-004
(`docs/adr/ADR-004-attributes-as-state.md`) says "Attributes are the
source of truth" (line 17) and that the component "works from plain HTML
and from a framework that assigns properties, without a separate
adapter". This is the main public data contract with a host page.

## Code

- `src/index.ts:29` `reflectedStringAttributes = ['example']`,
  `:36` `declare example:string|null`.
- `define` in
  `node_modules/@substrate-system/web-component/dist/index.js` installs
  the accessor on the prototype at definition time. There is no
  "lazy property" upgrade step (delete own property, reassign) anywhere
  in the base class or in `src/index.ts`.
- `src/index.ts:92-99` `handleChange_example` writes `textContent`.
- `src/index.ts:101-108` `render` interpolates into `innerHTML`.

## Property

A value written to `el.example` at any time, including before the element
is upgraded, ends up as the `example` attribute once the element is
upgraded, and later property and attribute writes keep
`el.example === el.getAttribute('example')`. Last write wins. Property
writes follow the base class coercion: `null` and `undefined` remove the
attribute, other values become `String(v)`.

Rendered-text agreement is covered by example-text-matches-attribute.md
and is not repeated as an invariant here.

## Failure scenario

A host (framework binding, data loader) assigns `el.example = 'early'`
before the module has arrived. The assignment creates an own data
property that shadows the prototype accessor for the life of the
element. Later attribute changes update the DOM but `el.example` still
returns the old value; later property writes change neither attribute
nor DOM. Nothing throws.

## Observed (run, headless Chromium, built `index.min.js`)

Upgraded element, post-definition writes: `'a'`, `''`, `5`, `false`,
`null`, `{}`, `undefined` all reflected as described. A `Symbol` throws
`TypeError` to the caller. SATISFIED on this path (for plain text).

Assign before upgrade (element in document, module imported after):
- after upgrade: attribute `null`, `<p>` shows `early`
- then `setAttribute('example','attr')`: `el.example` returns `early`,
  `<p>` shows `attr`
- then `el.example = 'later'`: attribute stays `attr`, `<p>` shows `attr`
- `Object.hasOwn(el, 'example')` true
A detached element created before definition behaved the same way.
VIOLATED.

`'example' in el` was `false` before upgrade. A framework that uses that
test to choose between property and attribute would pick the attribute
and not hit this case. A framework or script that assigns
unconditionally does. Which frameworks do what was not checked here.

## Instrumentation

All MISSING from the codebase (per existing-assertions.md).

- Workload, after each operation on an upgraded element:
  `assertAlways(el.example === el.getAttribute('example'))`, message
  "md-input example property mirrors the attribute".
- Workload: `assertSometimes(assignedBeforeUpgrade)`, message
  "example property was assigned before md-input upgraded", to confirm
  the delayed-script window is being reached.
- SUT side, top of `connectedCallback`: if
  `Object.prototype.hasOwnProperty.call(this, 'example')`,
  `assertUnreachable('md-input upgraded with a shadowing own example
  property')`.

## Scope of the invariant

In the runs above the invariant held for post-upgrade writes.
Restricting it to "post-definition writes" would not make it hold,
because elements in inert documents stay un-upgraded after `md-input` is
defined (see Lifecycle Transitions below). The invariant above covers
writes at any time, because ADR-004:47 states the framework-assignment
claim without a timing condition.

## Antithesis angle

The window is "element exists, module not yet evaluated". Delaying the
script response widens it without the workload scripting the order.

## Open Questions

- Is `example` going to survive a rewrite? It is scaffold naming. If
  replaced by a real `value`, the same invariant applies to the new
  reflected names and should be generated from
  `observedAttributes`. `(needs human input)`
- Is assignment before upgrade a supported usage? ADR-004's framework
  claim suggests yes. If no, restrict the invariant to post-upgrade
  writes, which held in the run above. `(needs human input)`

## Additional evidence (focus: Lifecycle Transitions)

The pre-upgrade window is not only a startup window. It stays open for
the whole life of the page, after `md-input` is defined, for any element
that lives in an inert document. Ran it (headless shell 1255, built
`index.min.js`, `exp-pd-lifecycle/run.cjs`), all writes made after the
module had loaded:

| How the element was made | own `example` after insert | attribute |
|---|---|---|
| `template.content.cloneNode(true)` | yes | null |
| `createHTMLDocument().createElement` | yes | null |
| `DOMParser` result | yes | null |
| `document.createElement` | no | set |
| `document.importNode(template.content, true)` | no | set |

Template cloning with `cloneNode` is a common way to stamp out UI, so
this trigger needs no slow script. On a shadowed instance, a later
`setAttribute('example','later-attr')` updated the `<p>`, and the next
move in the DOM rendered `from-template` again: `render` reads the stale
own property, so displayed content reverts while the attribute still says
`later-attr`.

Consequence for the workload: include "create from template, DOMParser
or inert document, write, then insert" among the operations. It reaches
the violation deterministically, so the property does not depend on
network fault timing to be exercised.

### Investigation Log

#### Is `example` going to survive a rewrite?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/. `git log` for src/index.ts.
- Found: `example` is a literal in the initial template commit. The
  README describes a markdown editor and lists no attributes.
- Not found: a statement that the attribute is kept, renamed or removed.
- Conclusion: `(needs human input)`.

#### Is assignment before upgrade a supported usage?

- Examined: docs/adr/ADR-004-attributes-as-state.md, README.md,
  docs/GLOSSARY.md, src/index.ts comments, example/; the runs recorded
  above.
- Found: ADR-004:11-13 motivates reflection with framework property
  assignment, and ADR-004:47 claims the component works with it "without
  a separate adapter". Neither mentions upgrade timing. README's "Use"
  section shows markup and an import only.
- Not found: a statement that includes or excludes writes before upgrade.
- Conclusion: `(needs human input)`. The documented claim is treated as
  covering them until the owner says otherwise.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Fit 8: relabelled from "Operation sequences only" to "Needs controlled delivery timing". Assignment while the bundle is in flight is a real delivery race; inert-document creation remains the timing-free route.
- Implementability I7.9: on the foreign-definition page there is no accessor, so the mirror check is limited to elements whose class is this component.
