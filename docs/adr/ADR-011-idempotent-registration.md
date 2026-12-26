# ADR-011: Register the element idempotently, through microtags

**Date:** 2026-12-24

Supersedes [ADR-002](ADR-002-idempotent-registration.md). Follows
`markdown-area`'s ADR-002.

## Context

`customElements.define()` throws when a tag name is taken. A package
cannot control how often a page loads it: two versions in a dependency
tree or a hot reload is enough for a second time.

The template registered through a helper of
`@substrate-system/web-component`, which is no longer a dependency
([ADR-010](ADR-010-microtags-builder.md)).

## Decision

The element is registered by the builder's `.setup()`, as a side effect
of importing an entry. `microtags` skips the call to
`customElements.define()` when the tag is registered already, or when
there is no custom element registry, as in Node.

Nothing in `src/` calls `customElements.define()`.

## Consequences

Importing the package twice throws nothing, and importing it on a server
only makes the class.

The first registration wins without a message. When two copies of the
package load, the second copy's `MdInput` is a class that is not in the
registry: `instanceof` against it is false for every element on the
page.

The import has a side effect. A page that wants only the element writes
`import '@substrate-system/md-input'`. Hosts that are on the page already
upgrade during that import.
