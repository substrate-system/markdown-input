# ADR-012: Render a toolbar and an editor into light DOM

**Status:** Superseded by [ADR-024](ADR-024-light-dom-refs.md)

**Date:** 2026-12-24

Supersedes [ADR-003](ADR-003-light-dom.md), together with
[ADR-014](ADR-014-content-model.md). Follows `markdown-area`'s ADR-003
and ADR-010.

## Context

The reasons for light DOM have not changed since ADR-003: a page can
style the element with its own CSS, and labels and form relationships
work without crossing a shadow boundary.

What has changed is the rendering. The template assigned
`this.innerHTML` on every connect, which destroyed whatever was inside.
An editor holds text that a user typed, so it must be rendered at most
once, and not at all when the markup came from a server.

## Decision

`<md-input>` renders into light DOM. The render function in
`src/render.ts` returns two children of the host:

1. the toolbar, an element with `role="toolbar"`
2. the editor, one `<markdown-area>`

Both are declared as `r.one` refs in `src/element.ts`, with selectors
that match only children of the host:

```ts
toolbar: r.one(':scope > [role="toolbar"]'),
editor: r.one<MarkdownAreaElement>(':scope > markdown-area')
```

The refs are how `microtags` tells server markup from a host that it has
to render. When a host connects and both refs resolve, the host is
rendered already, and it upgrades in place. When the host is empty, or
has content and a ref does not resolve, the render function runs once.
There is no attribute or comment that marks a rendered host.

## Consequences

Server markup, a clone of a rendered host and rendered markup that was
parsed again all have both children, so none of them is rendered again.
The same holds for a host that is moved.

A page can find the parts with `querySelector`, and its CSS reaches
them. The stylesheet scopes its rules under `md-input`, because nothing
else keeps them from leaking.

The hydrate build has no render function
([ADR-020](ADR-020-conditional-builds.md)). There, a host with a ref
that does not resolve throws the missing-refs error of `microtags`.

Rendered markup has no block element: the toolbar is a `<span>`. In HTML
text a `<div>` closes a `<p>` around the host, which would split it.
