# Markdown Input
![tests](https://github.com/substrate-system/markdown-input/actions/workflows/nodejs.yml/badge.svg)
[![types](https://img.shields.io/npm/types/@substrate-system/md-input?style=flat-square)](README.md)
[![module](https://img.shields.io/badge/module-ESM%2FCJS-blue?style=flat-square)](README.md)
[![install size](https://flat.badgen.net/packagephobia/install/@substrate-system/md-input?cache-control=no-cache)](https://packagephobia.com/result?p=@substrate-system/md-input)
[![GZip size](https://flat.badgen.net/bundlephobia/minzip/@substrate-system/md-input)](https://bundlephobia.com/package/@substrate-system/md-input)
[![semantic versioning](https://img.shields.io/badge/semver-2.0.0-blue?logo=semver&style=flat-square)](https://semver.org/)
[![Common Changelog](https://nichoth.github.io/badge/common-changelog.svg)](./CHANGELOG.md)
[![license](https://img.shields.io/badge/license-Big_Time-blue?style=flat-square)](LICENSE)


A web component for editing Markdown: a formatting toolbar above a
[`<markdown-area>`](https://github.com/substrate-system/markdown-area),
which shows a live preview as you type.

The editor is a real form field. It submits plain Markdown text under its
`name`, validates, and resets with its form. The toolbar and the preview
can be rendered on a server.

[See a live demo](https://substrate-system.github.io/markdown-input/)

<details><summary><h2>Contents</h2></summary>

<!-- toc -->

- [Install](#install)
  * [Pre-built files](#pre-built-files)
- [Getting started](#getting-started)
  * [Empty](#empty)
  * [With text or a fallback textarea](#with-text-or-a-fallback-textarea)
  * [With server markup](#with-server-markup)
  * [Read the value](#read-the-value)
- [Toolbar](#toolbar)
  * [A standalone toolbar](#a-standalone-toolbar)
  * [Choose the buttons](#choose-the-buttons)
  * [The `md-toolbar:format` event](#the-md-toolbarformat-event)
  * [Disable a toolbar](#disable-a-toolbar)
  * [Render a toolbar on a server](#render-a-toolbar-on-a-server)
  * [Import only the toolbar](#import-only-the-toolbar)
- [Attributes](#attributes)
- [Forms](#forms)
- [Unsupported content](#unsupported-content)
- [Server rendering](#server-rendering)
  * [The `hydrate` condition](#the-hydrate-condition)
- [The generic entry](#the-generic-entry)
- [CSS](#css)
- [The page guard](#the-page-guard)
  * [With a Content Security Policy](#with-a-content-security-policy)
- [Develop and test](#develop-and-test)

<!-- tocstop -->

</details>

## Install

```sh
npm i -S @substrate-system/md-input
```

Import the module once. It defines the `md-input` tag for the whole
page, and the `md-toolbar` and `markdown-area` tags that it is made of.
Import the stylesheet too. It has the rules for the toolbar and for the
live preview.

```js
import '@substrate-system/md-input'
import '@substrate-system/md-input/css'
```

### Pre-built files

The package has minified files for a page with no bundler. Copy them to a
place that your web server can serve:

```sh
cp ./node_modules/@substrate-system/md-input/dist/index.min.js ./public/md-input.min.js
cp ./node_modules/@substrate-system/md-input/dist/index.min.css ./public/md-input.css
```

```html
<head>
    <link rel="stylesheet" href="./md-input.css">
</head>
<body>
    <md-input name="message" aria-label="Message"></md-input>
    <script type="module" src="./md-input.min.js"></script>
</body>
```

A bundler can import the same files as
`@substrate-system/md-input/min/index` and
`@substrate-system/md-input/min/css`.

## Getting started

There are three ways to write the element.

### Empty

The element renders its toolbar and an empty editor in the browser.

```html
<md-input name="message" aria-label="Message"></md-input>
```

### With text or a fallback textarea

What is between the tags becomes the default value, as in a
`<textarea>`. One line break at the start is dropped.

```html
<md-input name="message" aria-label="Message">
# Hello

Some **bold** text.
</md-input>
```

This text is parsed as HTML, so write `<` as `&lt;` and `&` as `&amp;`.
Indentation is part of the value. If there is only whitespace between
the tags, the editor is empty.

To write text without escaping it, and to have a field that works when
the script never arrives, put a `<textarea>` between the tags. Give it
the same `name`:

```html
<md-input name="message" aria-label="Message">
    <textarea name="message" aria-label="Message">
Raw <b>tags</b> & ampersands need *no* escaping here.
</textarea>
</md-input>
```

The textarea is removed when the element renders, so the form submits
one value.

### With server markup

`MdInput.render()` returns the element with its toolbar and its styled
preview. In the browser it upgrades in place.

```js
import { MdInput } from '@substrate-system/md-input'

const html = MdInput.render({
    name: 'message',
    'aria-label': 'Message'
}, { children: '# Hello' })
```

See [Server rendering](#server-rendering).

### Read the value

`<md-input>` has no `value` of its own. The editor inside it has the
value, the selection and the methods. Get it with `querySelector`:

```js
const editor = document.querySelector('md-input markdown-area')

editor.value  // plain Markdown text
editor.value = '# New text'
editor.format('bold')
```

The editor's `input` and `change` events bubble through `<md-input>`,
which emits no events of its own. Read the value from `ev.target`:

```js
document.querySelector('md-input').addEventListener('input', ev => {
    console.log(ev.target.value)
})
```

The
[`markdown-area` README](https://github.com/substrate-system/markdown-area#readme)
describes the editor's properties, methods, events and keyboard
shortcuts.

## Toolbar

The toolbar is an element of its own, `<md-toolbar>`. `<md-input>` renders
one above its editor. You can also
[use one alone](#a-standalone-toolbar), to put it somewhere else on the
page or to choose its buttons.

It has nine built-in buttons. Each one has its format command in a
`data-command` attribute:

| `data-command` | Button |
| --- | --- |
| `heading` | Heading |
| `bold` | Bold |
| `italic` | Italic |
| `quote` | Quote |
| `code` | Code |
| `link` | Link |
| `unordered-list` | Bulleted list |
| `ordered-list` | Numbered list |
| `task-list` | Task list |

A click calls `format()` on the editor with that command. It is one undo
step and fires one `input` event, and focus goes back to the editor.

The toolbar is one tab stop. Left and Right move between the buttons,
Home and End go to the first and the last one. Disabled buttons are
skipped.

The buttons are ordinary elements of the page. Use `data-command` to
find one, for example to translate its name:

```js
const bold = document.querySelector('md-input [data-command="bold"]')
bold.setAttribute('aria-label', 'Fett')
bold.title = 'Fett'
```

### A standalone toolbar

Importing `@substrate-system/md-input` defines `<md-toolbar>` and
`<markdown-area>` too. Write a toolbar anywhere on the page, and name the
element that it formats in `for`:

```html
<md-toolbar for="notes" aria-label="Format the notes"></md-toolbar>

<markdown-area id="notes" name="notes" aria-label="Notes"></markdown-area>
```

`for` is the `id` of the target. The toolbar looks it up at each click, in
its own document or shadow root, so the target can be added later. It can
be any element with a `format(command)` method. The toolbar also gets a
matching `aria-controls`.

To format the editor of an `<md-input>`, name its `input-id`.

An `<md-toolbar>` gets `role="toolbar"` by itself, and
`aria-label="Formatting"` when you give it no name.

### Choose the buttons

An empty `<md-toolbar>` shows all nine buttons. To show others, write them
between the tags:

```html
<md-toolbar for="comment" aria-label="Format the comment">
    <button type="button" data-command="bold">Bold</button>
    <button type="button" data-command="underline">Underline</button>
    <button type="button" id="clear">Clear</button>
</md-toolbar>

<markdown-area id="comment" name="comment" aria-label="Comment">
</markdown-area>
```

A `<button>` with `data-command` formats the target. The command can be
any that the editor's `format()` takes. `underline` is one that has no
built-in button. An unknown command throws a `TypeError` when the button
is clicked.

A `<button>` without `data-command` is yours to handle. It takes part in
the arrow keys and gets the same style.

`buttonHtml()` returns the markup of one built-in button, with its icon
and its name:

```js
import { buttonHtml } from '@substrate-system/md-input'

const toolbar = document.createElement('md-toolbar')
toolbar.setAttribute('for', 'comment')
toolbar.innerHTML = buttonHtml('bold') + buttonHtml('link')
document.querySelector('#comment').after(toolbar)
```

It throws a `TypeError` for a command that has no built-in button.
`COMMANDS` is the list of the nine, each with its `command`, `label` and
`icon`, which is the path data of the SVG.

The toolbar has to have its buttons when it is connected to the page.
Otherwise it renders the nine first, and yours come after them. In a
script, add the buttons before you insert the toolbar, as above. In HTML,
load the package with `<script type="module">` and without `async`, so
that it runs after the page is parsed.

The buttons of the toolbar in an `<md-input>` cannot be chosen. Use a
standalone toolbar with a `<markdown-area>` for that.

### The `md-toolbar:format` event

A click on a command button first fires `md-toolbar:format` from the
toolbar. The event bubbles, and `ev.detail.command` is the command. Use it
to tell an edit by the toolbar from typing, since the editor's `input`
event is the same for both.

Nothing is formatted yet when the event fires. Cancel it to format
nothing:

```js
const toolbar = document.querySelector('md-input md-toolbar')

toolbar.addEventListener('md-toolbar:format', ev => {
    console.log(ev.detail.command)  // such as 'bold'
    if (ev.detail.command === 'link') ev.preventDefault()
})
```

For the toolbar of an `<md-input>`, listen on the toolbar as above, or
use a capturing listener. `<md-input>` formats its editor when the event
bubbles up to it, and marks the event as cancelled. A listener further up
runs after the edit, and always sees `ev.defaultPrevented` as `true`.

### Disable a toolbar

The toolbar in an `<md-input>` is disabled while the `<md-input>` is
`disabled` or `readonly`. A standalone toolbar does not follow its target,
so set `disabled` on both:

```js
document.querySelector('#notes').toggleAttribute('disabled', true)
document.querySelector('md-toolbar[for="notes"]')
    .toggleAttribute('disabled', true)
```

`disabled` on the toolbar decides the state of all its command buttons. A
command button that you wrote as disabled is enabled when the toolbar is
not disabled. Buttons without `data-command` keep the state that you gave
them. A command button that you add later takes the toolbar's state the
next time `disabled` changes.

### Render a toolbar on a server

`MdToolbar.render()` returns the element with its buttons:

```js
import { MarkdownArea } from '@substrate-system/markdown-area'
import { buttonHtml, MdToolbar } from '@substrate-system/md-input'

const toolbar = MdToolbar.render({ for: 'notes' }, {
    attrs: { role: 'toolbar', 'aria-label': 'Format the notes' },
    children: buttonHtml('bold') + buttonHtml('italic')
})

const editor = MarkdownArea.render({ name: 'notes' }, {
    attrs: { id: 'notes', 'aria-label': 'Notes' },
    children: 'Some **notes**'
})
```

- The first argument can have `for` and `disabled`.
- `children` is the markup of the buttons. It is **not escaped**, so do
  not put text from a user in it. Without it you get all nine.
- `attrs` has other attributes for `<md-toolbar>`. Without `role` and
  `aria-label` there, they are missing until the script runs.

Server markup and the client script have to come from the same version of
this package. See [Server rendering](#server-rendering).

### Import only the toolbar

`@substrate-system/md-input` exports everything above. To use the toolbar
without the editor, import its own entry and its own stylesheet:

```js
import { buttonHtml, COMMANDS, MdToolbar } from '@substrate-system/md-input/toolbar'
import '@substrate-system/md-input/toolbar/css'
```

| Entry | What it is |
| --- | --- |
| `/toolbar` | `<md-toolbar>` alone |
| `/toolbar/generic` | The same, with no signal engine. See [The generic entry](#the-generic-entry). |
| `/toolbar/css`, `/min/toolbar/css` | The toolbar's stylesheet, without the editor's |
| `/min/toolbar` | The minified file, `dist/toolbar.min.js` |

These entries do not define `<markdown-area>`, so the page has to define
the target itself.

`/toolbar` and `/toolbar/generic` have the same three builds as the main
entry. The [hydrate build](#the-hydrate-condition) has no
`MdToolbar.render()`, `buttonHtml()` or `COMMANDS`, and an empty
`<md-toolbar>` stays empty there.

## Attributes

These thirteen attributes are forwarded to the editor. A change or a
removal on `<md-input>` reaches the editor at once.

| Attribute | Effect on the editor |
| --- | --- |
| `name` | The name of the form field. Without it nothing is submitted. |
| `required` | An empty value is invalid. |
| `minlength` | A shorter value is invalid, unless it is empty. |
| `maxlength` | Typing stops at this length. |
| `disabled` | Not editable, not focusable and not submitted. Disables the toolbar. |
| `readonly` | Not editable, but focusable and submitted. Disables the toolbar. |
| `placeholder` | Shown while the editor is empty. |
| `aria-label` | The accessible name. |
| `aria-labelledby` | The `id` of the element that names the editor. |
| `aria-describedby` | The `id` of the element that describes the editor. |
| `spellcheck` | `"false"` turns spell checking off. |
| `autofocus` | Focuses the editor when the page loads. |
| `input-id` | Becomes the `id` of the editor, for a `<label for>`. The toolbar gets it as its `for` and `aria-controls`. |

Every other attribute stays on `<md-input>` only, `class`, `id`,
`style`, `lang` and `dir` included.

Each forwarded attribute is also a property of the same name:

```js
const el = document.querySelector('md-input')
el.disabled = true
el['input-id'] = 'body'
```

There is no `value` attribute. Write the default value
[between the tags](#with-text-or-a-fallback-textarea).

## Forms

In a `<form>` the element behaves like a `<textarea>`. The editor is the
form field, so `FormData`, validation, `form.reset()` and a disabled
`<fieldset>` work as you expect.

```html
<form>
    <label for="body">Post</label>
    <md-input name="body" input-id="body" required maxlength="2000">
    </md-input>
    <button>Post</button>
</form>
```

```js
document.querySelector('form').addEventListener('submit', ev => {
    ev.preventDefault()
    const data = new FormData(ev.target)
    data.get('body')  // plain Markdown text
})
```

A `<label for>` has to name the editor, so give the editor an `id` with
`input-id`. The `id` of `<md-input>` itself does not work there.

## Unsupported content

Only text, one fallback `<textarea>` or the output of
`MdInput.render()` can be between the tags. This is not supported:

- form controls other than the fallback textarea
- embeds and media, such as `<iframe>` or `<img>`
- a `<markdown-area>` without the toolbar
- another `<md-input>`

Such content goes into the editor and is read as text. The elements
themselves are lost. It does not cause an error, and no script runs
because of it that would not have run without the element.

Leave the toolbar and the editor inside `<md-input>`. Taking either one
out, or moving it somewhere else, is not supported. If you do, what
happens next depends on how the `<md-input>` itself is moved. When it is
removed and put back in the same task, as in
`host.remove(); parent.append(host)`, nothing is built, and it stays
without the missing part. When it is out of the document for a task or
longer and is then put back, it builds the missing part again:

- If you took the editor out, the new editor is empty.
- If you moved the editor elsewhere in the same form, the form then has a
  second field with the same name, and submits both.
- If you took only the toolbar out, the text stays, but a form reset no
  longer returns to the original text.

If you need the editor somewhere else, use a bare
[`<markdown-area>`](https://github.com/substrate-system/markdown-area)
there, with a [standalone toolbar](#a-standalone-toolbar).

A page with an enumerable `value`, `writable`, `get` or `set` key on
`Object.prototype` is not supported either. `<md-input>` is not defined
there. Old libraries and prototype pollution can leave such a key behind.
The limit is that of `microtags` and of `@preact/signals-core`. Other
common names, such as `name` or `extend`, do not stop it from being
defined. Not every other key is safe: `attributeFilter`, for example,
breaks the editor, and `inputType` can cause errors while it is in use.

## Server rendering

In Node and in Workers the package resolves to its server build, which
needs no DOM:

```js
import { MdInput } from '@substrate-system/md-input'

const html = MdInput.render({
    name: 'body',
    required: true,
    placeholder: 'Write some Markdown'
}, {
    children: 'Hello **world** & <friends>',
    attrs: { class: 'post', id: 'post' }
})
```

- The first argument has the [forwarded attributes](#attributes). All of
  them are optional.
- `children` is the default value, as text. It is escaped for you.
- `attrs` has other attributes for `<md-input>` itself.

Put the result in the page as it is. When the module loads in the
browser, the element keeps the nodes that are there and adds its
behavior.

Render the markup and load the client script from the same version of
this package. The markup of one version is not a promise to another: the
toolbar of version 0.0.1 was a `<span>`, for example, and a newer script
builds such an `<md-input>` again.

Server markup is not a form field until the script has run. If the form
has to work without JavaScript, write a
[fallback textarea](#with-text-or-a-fallback-textarea) instead.

CommonJS works on the server:

```js
const { MdInput } = require('@substrate-system/md-input')
```

### The `hydrate` condition

| Build | Who gets it | `MdInput.render()` | Format |
| --- | --- | --- | --- |
| Server | Node, Workers, and anything that sets no condition | yes | ESM, CommonJS |
| Client | bundlers that target the browser (`browser`) | yes | ESM |
| Hydrate | bundlers that you tell to (`hydrate`) | no | ESM |

If every `<md-input>` on your pages is rendered on the server, the
browser does not need the render code. Set the `hydrate` condition for
the browser bundle, and leave the imports as they are.

With esbuild:

```sh
esbuild ./src/app.js --bundle --conditions=hydrate --outfile=./public/app.js
```

With Vite 6 or later, list the default conditions too, because the
setting replaces them:

```js
// vite.config.js
import { defineConfig, defaultClientConditions } from 'vite'

export default defineConfig({
    resolve: {
        conditions: ['hydrate', ...defaultClientConditions]
    }
})
```

For TypeScript, add `"customConditions": ["hydrate"]` to the
`compilerOptions` of the browser code. A call to `render()` is then a
type error.

With this build an `<md-input>` that was not rendered on the server
throws a `missing refs` error, and does not work.

With no bundler, load `dist/hydrate.min.js`, or import
`@substrate-system/md-input/min/hydrate`.

## The generic entry

The element is built on
[microtags](https://github.com/nichoth/microtags), which runs a page on
one signal engine. The default entry registers Preact signals
(`@preact/signals-core`) as that engine.

On a page that runs microtags on another engine, the default entry throws
`two signal engines`. Import `/generic` there. It defines the same
element and registers no engine.

Register your engine in a module of its own:

```js
// signals.js
import * as alien from 'alien-signals'
import { signals } from 'microtags/signals/alien'

signals(alien)
```

Then import that module first:

```js
// app.js
import './signals.js'
import '@substrate-system/md-input/generic'
```

`/generic` has the same three builds, chosen by the same conditions. It
exports the toolbar too. `/toolbar/generic` is the
[toolbar alone](#import-only-the-toolbar), with no engine.

## CSS

```js
import '@substrate-system/md-input/css'
```

Or minified:

```js
import '@substrate-system/md-input/min/css'
```

The file includes the stylesheets of the toolbar and of `markdown-area`,
so do not import those as well. The toolbar's rules are also in a
[file of their own](#import-only-the-toolbar).

The element has no shadow root, so your own CSS reaches all of it:

```css
md-input {
    & md-toolbar {
        border-bottom: 1px solid currentcolor;
    }

    & [data-command="heading"] {
        display: none;
    }

    & markdown-area {
        --md-link-color: rebeccapurple;

        min-height: 6rem;
        max-height: 20rem;
    }
}
```

The icons take the text color of their button. The
[`markdown-area` README](https://github.com/substrate-system/markdown-area#css)
lists the preview's classes and color properties.

## The page guard

The stylesheet does not hide `<md-input>` before it is defined, because
that would also hide a fallback textarea when the script never arrives.
Until then the page shows the content between the tags.

If you want the components of a page to appear together, hide the page
until they are defined. Put this in the `<head>`, **before the component
script**:

```html
<html class="reduce-fouce">
<head>
    <style>
        html.reduce-fouce { opacity: 0; }
    </style>

    <script>
        setTimeout(function () {
            document.documentElement.classList.remove('reduce-fouce')
        }, 2000)
    </script>

    <noscript>
        <style>
            html.reduce-fouce { opacity: 1 !important; }
        </style>
    </noscript>
</head>
```

The script has to be inline, and it has to come before the component
script. It shows the page after two seconds, even when the component
script is lost, slow or throws. A timer inside the component script would
be lost with it. The `<noscript>` part shows the page when JavaScript is
off.

Then show the page sooner, from your own module:

```js
import '@substrate-system/md-input'

await customElements.whenDefined('md-input')
document.documentElement.classList.remove('reduce-fouce')
```

### With a Content Security Policy

The guard has an inline script and an inline style, so a strict policy
needs a nonce or a hash for each.

The element itself needs neither. On a page that enforces
[Trusted Types](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API),
there is nothing to do, unless the policy lists the names it allows. Then
add these two:

```http
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types microtags markdown-area
```

## Develop and test

```sh
npm start           # the demo page, on port 8888
npm run start:ssr   # build, then a server-rendered page on port 8889
npm run build
npm run lint
```

```sh
npm test            # types, Node and browser suites
npm run test:chaos  # property tests; starts many browsers, takes minutes
```

The browser suites run in Playwright's Chromium. Install it once:

```sh
npx playwright install chromium-headless-shell
```

The decisions behind the element are in
[`docs/adr/`](docs/adr/INDEX.md), and its terms are in
[the glossary](docs/GLOSSARY.md).
