import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as gs from '@hegeldev/hegel/generators'
import { property } from './harness/index.ts'
import { labPage } from './rerender/page.ts'
import {
    anyChild,
    attrs,
    content,
    elementChild,
    forest,
    route
} from './rerender/gen.ts'
import type { Authored, Spec } from './rerender/lab.ts'

/**
 * Properties of the first render: what was authored is the editor's
 * value, as it is in a bare twin.
 */

const page = labPage()

const reached = new Set<string>()

/** Connect a host and its bare twin with the same content. */
async function conserve (authored:Authored) {
    const seen = await page().evaluate(async authored => {
        const lab = window.__lab
        lab.reset()
        const host = lab.connect(lab.lane(), 'md-input', authored)
        const twin = lab.connect(lab.lane(), 'markdown-area', authored)
        const first = lab.read(host)
        await lab.settle()
        return {
            rendered: lab.rendered(host),
            first,
            later: lab.read(host),
            twin: lab.read(twin),
            blank: lab.blank(authored),
            errors: lab.errors()
        }
    }, authored)

    reached.add(authored.route)
    if (seen.blank) reached.add('blank')
    else if (seen.twin.value) reached.add('with a value')

    // The accepted difference: whitespace alone is an empty host.
    const want = seen.blank ?
        { ...seen.twin, value: '', defaultValue: '' } :
        seen.twin
    assert.equal(seen.rendered, true, 'one toolbar and one editor')
    assert.deepEqual(seen.first, want)
    assert.deepEqual(seen.later, want)
    assert.deepEqual(seen.errors, [])
}

/**
 * Catalog: authored-content-conserved. Text or a fallback textarea
 * between the tags is the default value that the bare twin takes from
 * the same content.
 */
property('text and a fallback textarea become the default value', {
    id: 'authored-content-conserved',
    property: 'authored-content-conserved',
    cases: 500
}, async tc => {
    await conserve({
        children: tc.draw(content, 'content'),
        attrs: tc.draw(attrs, 'attrs'),
        route: tc.draw(route, 'route')
    })
})

/**
 * Same entry, over content that is not supported. The editor reads it
 * as text, the same text as the bare twin.
 */
property('other content is read as the bare twin reads it', {
    id: 'authored-content-conserved--elements',
    property: 'authored-content-conserved',
    cases: 300
}, async tc => {
    await conserve({
        children: tc.draw(forest(anyChild), 'children'),
        route: tc.draw(route, 'route')
    })
})

test('anchor: every route and both kinds of content were reached', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!reached.size) return t.skip('the properties did not run')
    assert.deepEqual([...reached].sort(), [
        'blank',
        'detached',
        'html',
        'template',
        'upgrade',
        'with a value'
    ])
})

type Act = 'move'|'remove'|'remove-append'

const acts = gs.sampledFrom<Act>(['move', 'remove', 'remove-append'])
const actsReached = new Set<string>()

/**
 * Same entry, with a custom element among the children that moves,
 * removes, or removes and re-appends the element around it once, from
 * the first of its own lifecycle callbacks. For an `<md-input>` that
 * is in the middle of the render.
 *
 * The child of the bare twin does not act, and the page makes the same
 * move once the twin is set up. A child that acts reaches a bare
 * `<markdown-area>` in the middle of the editor's own setup, which is
 * another moment, and there the editor drops its value.
 */
property('a child that moves its host on connect loses nothing', {
    id: 'authored-content-conserved--moving-child',
    property: 'authored-content-conserved',
    cases: 300
}, async tc => {
    const act = tc.draw(acts, 'act')
    const children:Spec[] = [
        ...tc.draw(forest(elementChild), 'before'),
        { kind: 'element', tag: 'x-actor', note: null, kids: [] },
        ...tc.draw(forest(elementChild), 'after'),
        // So that no host is blank.
        { kind: 'text', text: 'end' }
    ]
    const authored = { children, route: tc.draw(route, 'route') }
    const seen = await page().evaluate(async ({ act, authored }) => {
        const lab = window.__lab
        const w = window as any
        if (!customElements.get('x-actor')) {
            const run = () => {
                if (!w.__act) return
                const { act, lane } = w.__act
                const el = lane.a.firstElementChild
                if (!el) return
                w.__act = null
                w.__host = el
                w.__acted.push(act)
                if (act !== 'move') el.remove()
                if (act !== 'remove') lane.b.append(el)
            }
            customElements.define('x-actor', class extends HTMLElement {
                connectedCallback () { run() }
                disconnectedCallback () { run() }
            })
        }
        lab.reset()
        w.__acted = []
        const go = async (tag:'md-input'|'markdown-area') => {
            const lane = lab.lane()
            const acts = tag === 'md-input'
            w.__act = acts ? { act, lane } : null
            const made = lab.connect(lane, tag, authored)
            w.__act = null
            // On some routes the element has left its first place.
            const el = made ?? w.__host as HTMLElement
            if (!acts) {
                if (act !== 'move') el.remove()
                if (act !== 'remove') lane.b.append(el)
            }
            await lab.settle()
            lane.b.append(el)
            await lab.settle()
            return el
        }
        const host = await go('md-input')
        const twin = await go('markdown-area')
        return {
            acted: w.__acted as string[],
            rendered: lab.rendered(host),
            editor: lab.read(host),
            twin: lab.read(twin),
            errors: lab.errors()
        }
    }, { act, authored })

    seen.acted.forEach(what => actsReached.add(what))
    assert.equal(seen.rendered, true, 'one toolbar and one editor')
    assert.deepEqual(seen.editor, seen.twin)
    assert.deepEqual(seen.errors, [])
})

test('anchor: a child acted on its host in each way', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!actsReached.size) return t.skip('the property did not run')
    for (const act of ['move', 'remove', 'remove-append']) {
        assert.ok(actsReached.has(act), act)
    }
})
