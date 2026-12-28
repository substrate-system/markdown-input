# ADR-016: Forward a fixed list of attributes to the editor

**Date:** 2026-12-24

Supersedes [ADR-004](ADR-004-attributes-as-state.md). Follows
`markdown-area`'s ADR-004.

## Context

A page writes attributes on `<md-input>`, but the element that acts on
most of them is the editor inside it
([ADR-013](ADR-013-plain-wrapper.md)). Forwarding every attribute would
copy `id`, `class` and `style` as well, which would give two elements
the same `id` and apply the page's styles twice.

## Decision

`<md-input>` forwards thirteen attributes, the `FORWARDED` list in
`src/forward.ts`, and no others:

1. `name`
2. `required`
3. `minlength`
4. `maxlength`
5. `disabled`
6. `readonly`
7. `placeholder`
8. `aria-label`
9. `aria-labelledby`
10. `aria-describedby`
11. `spellcheck`
12. `autofocus`
13. `input-id`

`input-id` becomes the editor's `id`. The others keep their name.
`input-id` is also the `for` of the host's toolbar
([ADR-023](ADR-023-md-toolbar-element.md)).
`class`, `id`, `style`, `lang` and `dir` stay on the host only.

Each one is a `microtags` prop, so the host has a property for it, and a
property that was assigned before the upgrade counts. `required`,
`disabled`, `readonly` and `autofocus` are booleans. The rest are
strings, or `null` when they are absent.

**At render**, the render function writes them on the editor.

**After setup**, each change on the host is mirrored to the editor at
once, a removal included. A change on a host that is out of the document
is mirrored when it connects again.

**At setup**, only what differs is written. Hydration writes nothing
when the server's markup agrees with the host. Attributes that the page
or the server put on the editor itself are left alone.

**Properties are written back** to the host's attribute. `microtags`
reads the attributes again on a reconnect, and a clone has only its
attributes, so a property write would be lost otherwise.

**`data-forwarded`** on the editor lists the attributes that it got from
its host. A cloned or parsed editor is a new node, so its markup is the
only place that can say which attributes to remove when the host loses
them.

## Consequences

Markup, `setAttribute()` and a framework that assigns properties all
work, with no adapter.

The forwarded attributes are on both elements. A selector such as
`[name="body"]` matches the host first, and then the editor.

`tabindex`, `form` and other attributes that `<markdown-area>` would
accept have no effect on the editor when they are written on the host. A
page can set them on the editor.

`data-forwarded` is internal, but it is visible in the markup. Do not
strip it from server output.

A new attribute goes in `FORWARDED` and in `withProps()` in
`src/element.ts`, and in `BOOLEANS` if it is one.
