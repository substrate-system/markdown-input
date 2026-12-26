# ADR-010: Build on the microtags `define` builder

**Date:** 2026-12-24

Supersedes [ADR-001](ADR-001-web-component-base-class.md). Follows
`markdown-area`'s ADR-001.

## Context

The template built components on the `WebComponent` base class from
`@substrate-system/web-component`. A subclass writes its markup in
`render()`, through `innerHTML`, and updates the DOM by hand in one
method per attribute.

`<md-input>` needs things that the base class does not have: a render
function that also runs on a server, an upgrade that keeps server
markup, listeners and effects that are released on disconnect, and
content that is moved and not parsed again. The editor inside it,
`<markdown-area>`, is built on `microtags`, which has all of them.

## Decision

`<md-input>` is built with the `define` builder of `microtags`, from its
`microtags/generic` entry:

- `src/element.ts` declares the tag, the props
  ([ADR-016](ADR-016-forwarded-attributes.md)) and the refs
  ([ADR-012](ADR-012-light-dom-refs.md)), and exports the unfinished
  `builder` with the `setup` function.
- `src/define-full.ts` adds the render function and calls `.setup()`,
  which makes the class and defines the element. The server and client
  builds use it.
- `src/define-hydrate.ts` calls `.setup()` with no render function, for
  the hydrate build ([ADR-020](ADR-020-conditional-builds.md)).

The exported class is `MdInput`, and the tag is `md-input`.

`microtags` runs on one signal engine per page. The default entry
registers Preact signals, from `@preact/signals-core`, in
`src/engine.ts`. That module is the first import of the entry, because
an element that is defined upgrades at once and needs the engine then.
The `/generic` entry registers none.

Everything that `setup` attaches goes through the setup context (`on`,
`effect` and `onCleanup`), so `microtags` releases it on disconnect.

## Consequences

The element and its editor share one library and one engine. There is no
base class, no `connectedCallback` and no `attributeChangedCallback` in
this repo.

`setup` runs on every connect that follows a real disconnect. State that
has to outlive a disconnect cannot live in it.

A page that runs `microtags` on another engine cannot load the default
entry, which throws `two signal engines`. It uses `/generic`. Two copies
of the default entry on one page work: the second one finds the Preact
engine that the first registered, and runs on it.

`microtags` does not export the types of its builder and refs, so
`src/element.ts` and `src/define-full.ts` write them out. A new prop or
ref changes those annotations too.
