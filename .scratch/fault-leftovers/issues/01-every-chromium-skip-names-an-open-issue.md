# 01: Every Chromium skip names an open issue

**What to build:** Two chaos properties are skipped for faults that are
no longer open. After this ticket both run, and the only skip left on
Chromium is the `tapout` one, whose issue is still open.

A page with a named element such as `<img name="importNode">` is
checked again over every name. Both dependencies fixed that fault and
released, so the skip, the `-others` twin and the list of names called
upstream all go.

A page with a key on `Object.prototype` is checked for the ten keys
that are supported, with `null` as a value again. The skipped property
goes, because its fault is now a recorded limit of `microtags`
(its ADR-019) and ADR-021 here allows a skip only for an open fault in
a dependency. Its `-others` twin becomes the property and takes the
plain id. The README tells a page author about the limit: an enumerable
`value`, `writable`, `get` or `set` key on `Object.prototype` is not
supported, and the element is not defined on such a page.

See "The named-element property", "Inherited keys on
`Object.prototype`" and "Notes for agents" in the spec. No file in
`src/` changes and no dependency version changes. The installed
versions are `microtags` 0.1.15 and `@substrate-system/markdown-area`
0.0.7.

**Blocked by:** None (can start immediately)

**Touches:** `test/chaos/wild-dom-fresh.test.ts` (the properties
`wild-dom-named-element-clobbering`,
`wild-dom-named-element-clobbering-others`,
`wild-dom-polluted-prototype` and `wild-dom-polluted-prototype-others`,
and the lists `NAMES` and `CALLED_UPSTREAM`), `README.md` (the section
"Unsupported content"), `AGENTS.md` (the note that Chromium skips three
tests)

**Status:** done

## The named-element property

- [x] `wild-dom-named-element-clobbering` has no `skip` and draws from
      every name in `NAMES`, `importNode`, `createRange` and
      `addEventListener` included
- [x] The property `wild-dom-named-element-clobbering-others` and the
      list `CALLED_UPSTREAM` are deleted
- [x] The property passes all 150 cases on Chromium and on WebKit
      (`CHAOS_BROWSER=webkit`)
- [x] The property is shown to fail on a broken copy in `.redeye/`, as
      `AGENTS.md` describes, for example a copy whose `src` reads a
      member of `document` that a named element can hide. Stop the run
      at the first failing case

## Inherited keys

- [x] The skipped property that drew `value`, `get`, `set` and
      `writable` is deleted
- [x] The former `-others` property has the id
      `wild-dom-polluted-prototype`, and no property has the id
      `wild-dom-polluted-prototype-others`
- [x] It draws its key from the same ten keys as before, which leave
      out `value`, `writable`, `get` and `set`
- [x] It draws its value from `1`, `'x'`, `true` and `null`
- [x] It passes on Chromium and on WebKit
- [x] No test asserts that a page with one of the four keys fails. That
      would pin a fault of a dependency
- [x] The comments above the two properties describe what they now
      draw, and name no deleted issue file

## Documents

- [x] The README says that a page with an enumerable `value`,
      `writable`, `get` or `set` key on `Object.prototype` is not
      supported and that `<md-input>` is not defined there
- [x] The README says that the limit is that of `microtags` and of
      `@preact/signals-core`, and that any other inherited key is
      supported
- [x] If a README heading was added or changed, `npm run toc` was run
- [x] `AGENTS.md` says that the suite skips one test on Chromium, the
      `tapout` run with no assertion, and no longer says three
- [x] The new prose has no em dash and no arrow character, as the
      owner's rules for docs require

## Whole ticket

- [x] `grep -n "skip:" test/chaos/wild-dom-fresh.test.ts` finds no
      reason that names a file under `~/code/microtags/.scratch/` or
      `~/code/markdown-area/.scratch/`
- [x] `node --test test/chaos/wild-dom-fresh.test.ts` exits 0 on
      Chromium, and again with `CHAOS_BROWSER=webkit`
- [x] `CHAOS_REPRO='none=x' node --test
      test/chaos/wild-dom-fresh.test.ts` lists the file's properties,
      and the two ids above are among them
- [x] `npm run test:types` exits 0, and `npx tsc --noEmit
      --noUnusedLocals -p test/chaos` reports no unused local in
      `wild-dom-fresh.test.ts`
