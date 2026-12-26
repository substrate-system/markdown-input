# NUL characters in children and in `example` are dropped or replaced

- **Property:** `wild-dom-child-characters-survive` -- text and attributes a host sets on a child are unchanged after the first render.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, NUL is rare in real text, but the change is silent
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-child-characters-survive`

## Repro

```sh
CHAOS_REPRO='wild-dom-child-characters-survive=AAUAAAABAAEBAAoBAAAAAAAKAQAAAAABAA==' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAUAAAABAAEBAAoBAAAAAAAKAQAAAAABAA==`

Trace: `.scratch/faults/traces/wild-dom-child-characters-survive.hegel.txt`

## Minimal counterexample

```
const text_1 = "";
const title_1 = "\u0000";
```

The same fault, found by test id `wild-dom-example-characters-survive`:

```
const value_1 = "\u0000";
```

```sh
CHAOS_REPRO='wild-dom-example-characters-survive=AAQAAAABAQAKAQAAAAAACgEAAAAAAQA=' node --test test/chaos/wild-dom.test.ts
```

Trace: `.scratch/faults/traces/wild-dom-example-characters-survive.hegel.txt`

## Observed

A NUL in the text of a child disappears. A NUL in an attribute of a child becomes U+FFFD. A NUL in `example` disappears when the value was set before connect, and is kept when it was set after.

## Expected

Ordinary expectation: a `<div>` keeps the same text and attributes. For `example`, ADR-004 makes the attribute the source of truth, so the display should not depend on when it was set.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. The HTML parser drops NUL in body text and replaces it with U+FFFD in attribute values. For `example`, `src/index.ts:103` goes through the parser and `src/index.ts:98` does not.

## Fault injection

None: no injected fault is needed.

## Notes

The same strings without NUL pass in both engines (`wild-dom-characters-survive-no-nul`, 500 cases): lone surrogates, bidi controls, zero-width characters and other control characters are kept. Line breaks and markup characters were left out here, because the `serialization` agent owns them.
