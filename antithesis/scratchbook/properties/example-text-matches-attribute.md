# Displayed example text matches the attribute

## What led here

Two writers for one value. `render` interpolates `this.example` as HTML
(`src/index.ts:103`); `handleChange_example` assigns it as `textContent`
(`src/index.ts:95-98`) to whatever `this.qs('p')` returns first.
`docs/adr/ADR-004-attributes-as-state.md:17` says attributes are the source
of truth.

## Property statement

Whenever the element is connected and has rendered:
`el.querySelector(':scope > div > p').textContent ===
(el.getAttribute('example') ?? 'example')`.
The displayed text also does not depend on whether the value arrived
before or after the render.

The property/attribute mirror (`el.example` against the attribute) is
asserted by property-write-survives-upgrade.md, not here.

## Observed (ran it): value set before connect -> shown; set again -> shown

| Attribute | at first render | after re-set |
|---|---|---|
| `&lt;b&gt;` | `<b>` | `&lt;b&gt;` |
| `a &amp; b` | `a & b` | `a &amp; b` |
| `<b>bold</b>` | `bold` | `<b>bold</b>` |
| `</p><p>z` | empty string | `</p><p>z` |
| `a\r\nb` | `a\nb` | `a\r\nb` |
| `a\0b` | `ab` | `a\0b` |

Ordinary text such as `a &amp; b` is enough; no markup is needed. The last
two rows are HTML input preprocessing, and a generator may want to treat
them separately.

Wrong target: with a host-prepended `<p>host</p>`, setting `example='new'`
overwrote the host paragraph with `new` while the template paragraph kept
`example`. Attribute and property said `new`.

Also: on a detached, never rendered element with authored `<p>mine</p>`,
`el.example = 'over'` produced `<p>over</p>` (authored text destroyed, see
authored-content-conserved).

Property set before upgrade leaves the attribute null (sut-analysis.md,
confirmed there; not re-run here).

## Verdict

Violated by the current code.

## Instrumentation (all MISSING, per existing-assertions.md)

Workload, after each operation on a connected element:
`assertAlways(shown === expected, 'md-input: template paragraph text equals
the example attribute')`.
SUT side, optional: in `handleChange_example`,
`assertAlwaysOrUnreachable(p === this.querySelector(':scope > div > p'),
'md-input: change handler writes only the template paragraph')`.

## Open Questions

- Is `example` plain text or HTML? If HTML, the expected value is the
  parsed text content and the change handler is the wrong writer; the
  equality between the two paths is required either way. No doc or
  comment in the repo says which. `(needs human input)`
- Is `example` scaffold that will be removed? Then the invariant should be
  restated for whatever attribute carries the markdown value.
  `(needs human input)`

## Additional evidence (focus: Idempotency and Replay)

Replay framing: setting `example` to the value it already has should
leave `el.innerHTML` unchanged. `attributeChangedCallback` fires for
equal old and new values, and `handleChange_example` ignores `oldValue`.

Ran (headless Chromium 1255, built `index.min.js`), render then same
value set again: `plain`, `x < y`, `a & b` and empty kept their text;
`a\r\nb` went from `a\nb` to `a\r\nb`; `AT&T &copy` went from U+00A9 back
to the literal; `<b>x</b>` and `a &amp; b` changed `innerHTML`. Even for
`plain` the text node was replaced (identity check), so a selection in it
would likely not survive (selection not run).

A cheap extra check (MISSING): record `el.innerHTML`, re-set the current
value, `assertAlways(el.innerHTML === before, "md-input setting example
to its current value changes nothing")`.

## Additional evidence (focus: Protocol Contracts)

Pre-upgrade property assignment was run (headless Chromium, built
`index.min.js`): the attribute stayed null and later writes diverged.
Details and the distinct invariant are in
property-write-survives-upgrade.md.

### Investigation Log

#### Is `example` plain text or HTML?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/.
- Found: no statement either way. ADR-004 and src/index.ts:23-36 call it
  a reflected string attribute, which does not say how it is displayed.
  `render` treats it as markup (src/index.ts:103) and
  `handleChange_example` as text (src/index.ts:98).
- Not found: any statement of intent.
- Conclusion: `(needs human input)`. The invariant is written for text.

#### Is `example` scaffold that will be removed?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/. `git log` for src/index.ts.
- Found: `example` is a literal in the initial template commit (the tag
  name there was a template variable, this name was not). The README
  describes a markdown editor and lists no attributes.
- Not found: a statement that the attribute is kept or removed.
- Conclusion: `(needs human input)`.
