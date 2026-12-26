import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as gs from '@hegeldev/hegel/generators'
import type { TestCase } from '@hegeldev/hegel'
import { property } from './harness/index.ts'
import { labPage } from './rerender/page.ts'

/**
 * The page's HTML after rendering, stored and parsed again, as a
 * prerenderer, a CMS or "save page" would.
 */

const page = labPage()

/** Elements that can hold flow or phrasing content somewhere. */
const WRAPPERS = [
    'p', 'div', 'section', 'article', 'blockquote', 'address', 'pre',
    'form', 'fieldset', 'details', 'summary', 'figure', 'figcaption',
    'center', 'ul', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'tbody',
    'tr', 'td', 'th', 'span', 'a', 'em', 'b', 'nobr', 'font', 'label',
    'button', 'h1', 'h2', 'object', 'ruby', 'rt', 'select', 'option',
    'svg', 'foreignObject', 'math', 'mtext', 'dialog', 'slot'
]

/** Elements that can stand between a `p` and the host. */
const PHRASING = [
    'span', 'a', 'em', 'b', 'nobr', 'font', 'label', 'object', 'ruby',
    'rt', 'slot'
]

/**
 * Markdown of the kinds that the editor highlights. It starts with a
 * letter, because an editor takes a newline at the start for
 * formatting.
 */
const markdown = gs.composite(tc => {
    const pieces = tc.draw(gs.arrays(gs.oneOf(
        gs.sampledFrom([
            '\n# Title', '\n- item', '\n1. item', '\n> quote', '**bold**',
            '*it*', '`code`', '\n```js\nlet a = 1\n```\n',
            '[a](http://b.c)', '![a](b.png)', '<b>', '</p>', '&amp;',
            '\n\n', '\n---\n', '~~no~~', '| a | b |\n|---|---|'
        ]),
        gs.text({ maxSize: 6, excludeCharacters: '\r\0' })
    ), { maxSize: 5 }))
    return 'a' + pieces.join('')
})

const wrapperReached = new Set<string>()

/**
 * Parse the wrappers with the host innermost and render. Then parse
 * the page's own HTML and put the result on the page, which upgrades
 * the host in it.
 *
 * `control` says whether the wrappers can hold the content at all: the
 * same markup has to round-trip with an undefined element around a
 * button, since a toolbar is made of buttons. A chain that HTML cannot
 * express is not blamed on the component. The undefined element also
 * keeps Chromium off its fast parser, which nests buttons.
 */
async function roundTrip (tc:TestCase, wrappers:string[]) {
    const input = { wrappers, value: tc.draw(markdown, 'value') }
    const seen = await page().evaluate(async ({ wrappers, value }) => {
        const lab = window.__lab
        lab.reset()
        const wrap = (inner:string) => {
            return wrappers.map(tag => `<${tag}>`).join('') +
                inner +
                [...wrappers].reverse().map(tag => `</${tag}>`).join('')
        }
        const parse = (html:string) => {
            return new DOMParser().parseFromString(html, 'text/html').body
        }
        const plain = document.createElement('div')
        plain.innerHTML = wrap('<x-control></x-control>')
        // The button comes after the parse, as it does in a host.
        const inner = plain.querySelector('x-control')
        inner?.append(document.createElement('button'))
        const control = inner !== null &&
            parse(plain.innerHTML).innerHTML === plain.innerHTML

        const { a, b } = lab.lane()
        a.innerHTML = wrap('<md-input></md-input>')
        const host = a.querySelector('md-input')
        if (!control || !(host instanceof HTMLElement)) return null
        lab.editor(host).value = value
        await lab.settle()

        const html = a.innerHTML
        const parsed = parse(html)
        const reparsed = parsed.innerHTML
        const nodes = Array.from(parsed.querySelectorAll('md-input'))
            .flatMap(el => [...el.childNodes])
        b.append(...parsed.childNodes)
        await lab.settle()

        const hosts = Array.from(b.querySelectorAll('md-input'))
        return {
            html,
            reparsed,
            hosts: hosts.length,
            rendered: hosts.every(lab.rendered),
            inPlace: nodes.length === 2 && nodes.every((node, i) => {
                return node === hosts[0].childNodes[i]
            }),
            // Nothing of the toolbar or the editor is elsewhere.
            toolbars: b.querySelectorAll('[role="toolbar"]').length,
            editors: b.querySelectorAll('markdown-area').length,
            values: hosts.map(el => lab.read(el).value),
            errors: lab.errors()
        }
    }, input)

    tc.assume(seen !== null)
    for (const tag of wrappers) wrapperReached.add(tag)
    const { html, reparsed, values, ...rest } = seen!
    assert.deepEqual(values, [input.value])
    assert.deepEqual(rest, {
        hosts: 1,
        rendered: true,
        inPlace: true,
        toolbars: 1,
        editors: 1,
        errors: []
    })
    assert.equal(reparsed, html)
}

const chain = (tags:string[]) => {
    return gs.arrays(gs.sampledFrom(tags), { maxSize: 4 })
}

/**
 * Catalog: rendered-markup-html-round-trip. Wherever the element can
 * be authored, the HTML of the rendered page parses to the same tree
 * and upgrades in place with the same value.
 */
property('rendered markup survives an HTML round trip', {
    id: 'rendered-markup-html-round-trip',
    property: 'rendered-markup-html-round-trip',
    cases: 500
}, async tc => {
    await roundTrip(tc, tc.draw(chain(WRAPPERS), 'wrappers'))
})

/**
 * Same entry, always inside an open paragraph. The start tag of a
 * block element closes the paragraph and everything in it, so that no
 * block element may be in the rendered markup.
 */
property('rendered markup round-trips inside an open paragraph', {
    id: 'rendered-markup-html-round-trip--paragraph',
    property: 'rendered-markup-html-round-trip',
    cases: 300
}, async tc => {
    await roundTrip(tc, ['p', ...tc.draw(chain(PHRASING), 'inner')])
})

test('anchor: hosts were rendered under many wrappers', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!wrapperReached.size) return t.skip('the properties did not run')
    t.diagnostic(`wrappers: ${[...wrapperReached].sort().join(' ')}`)
    assert.ok(wrapperReached.has('p'))
    assert.ok(wrapperReached.has('td'))
    assert.ok(wrapperReached.size > 20)
})
