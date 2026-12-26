import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as hegel from '@hegeldev/hegel'
import * as gs from '@hegeldev/hegel/generators'
import { property } from './harness/index.ts'
import { labPage } from './rerender/page.ts'
import {
    attribute,
    attrs,
    content,
    FLAGS,
    move,
    MOVES,
    route,
    VALUED
} from './rerender/gen.ts'
import type { Authored, Lane, Move, Spec } from './rerender/lab.ts'

/**
 * Properties of connecting again: the same instance moved, a new
 * instance built from rendered output, and page changes made between
 * two connects.
 *
 * Pattern used throughout: Hegel draws a plain description of a case
 * in Node, `page.evaluate` runs it in the page, and the observations
 * come back as JSON to be judged in Node.
 */

const page = labPage()

/** Text that a person types into the editor. */
const typed = gs.text({ alphabet: 'abc *_`#-1.<&', minSize: 1, maxSize: 6 })

/**
 * No content, or content that ends in a word. With whitespace alone
 * the host differs from its twin by design.
 */
const notBlank = gs.composite<Spec[]>(tc => {
    if (tc.draw(gs.integers({ minValue: 0, maxValue: 3 })) === 0) return []
    return [...tc.draw(content), { kind: 'text', text: 'end' }]
})

const authored = gs.composite<Authored>(tc => {
    return {
        children: tc.draw(notBlank),
        attrs: tc.draw(attrs),
        route: tc.draw(route)
    }
})

type Step =
    { step:'move', how:Move, wait:boolean } |
    { step:'type', text:string }

const moveStep = gs.record({
    step: gs.just('move' as const),
    how: move,
    wait: gs.booleans()
})
const typeStep = gs.record({ step: gs.just('type' as const), text: typed })

const movesReached = new Set<string>()
let typedReached = false

/**
 * Put a host and its bare twin through the same steps, and read both
 * after each one.
 */
async function reconnect (authored:Authored, steps:Step[]) {
    const { seen, errors } = await page().evaluate(async input => {
        const { authored, steps } = input
        const lab = window.__lab
        lab.reset()
        const sides = (['md-input', 'markdown-area'] as const).map(tag => {
            const lane = lab.lane()
            return { lane, el: lab.connect(lane, tag, authored) }
        })
        const [host, twin] = sides.map(({ el }) => el)
        const parts = [...host.childNodes]
        const look = () => ({
            rendered: lab.rendered(host),
            same: parts.every((node, i) => node === host.childNodes[i]),
            editor: lab.read(host),
            twin: lab.read(twin)
        })

        const seen = [look()]
        for (const step of steps) {
            for (const { lane, el } of sides) {
                if (step.step === 'type') lab.type(el, step.text)
                else await lab.move(lane, el, step.how, step.wait)
            }
            seen.push(look())
        }
        await lab.settle()
        seen.push(look())
        return { seen, errors: lab.errors() }
    }, { authored, steps })

    for (const step of steps) {
        if (step.step === 'move') movesReached.add(step.how)
    }
    seen.forEach(({ rendered, same, editor, twin }, i) => {
        assert.equal(rendered, true, `toolbar and editor, reading ${i}`)
        assert.equal(same, true, `the same two objects, reading ${i}`)
        assert.deepEqual(editor, twin, `reading ${i}`)
        if (twin.value !== twin.defaultValue) typedReached = true
    })
    assert.deepEqual(errors, [])
}

/**
 * Catalog: reconnect-render-fixed-point. Connecting the same instance
 * again renders nothing: the toolbar and the editor are the same
 * objects, and the editor is in the state of the bare twin.
 */
property('moving an instance keeps its toolbar and editor', {
    id: 'reconnect-render-fixed-point',
    property: 'reconnect-render-fixed-point',
    cases: 300
}, async tc => {
    await reconnect(
        tc.draw(authored, 'authored'),
        tc.draw(gs.arrays(moveStep, { minSize: 1, maxSize: 6 }), 'moves')
    )
})

/**
 * As above, with text typed between the moves, so that the value and
 * the default value differ.
 */
property('moving an instance keeps what was typed', {
    id: 'reconnect-render-fixed-point--typed',
    property: 'reconnect-render-fixed-point',
    cases: 300
}, async tc => {
    await reconnect(tc.draw(authored, 'authored'), [
        tc.draw(typeStep, 'first'),
        ...tc.draw(gs.arrays(gs.oneOf<Step>(moveStep, typeStep), {
            minSize: 1,
            maxSize: 6
        }), 'steps')
    ])
})

test('anchor: every kind of move was made, and text was typed', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!movesReached.size) return t.skip('the properties did not run')
    assert.deepEqual([...movesReached].sort(), [...MOVES].sort())
    assert.equal(typedReached, true)
})

type Rebuild = 'clone'|'import'|'reparse'|'ancestor'|'template'|'upgrade'

const REBUILDS:Rebuild[] = [
    'clone',
    'import',
    'reparse',
    'ancestor',
    'template',
    'upgrade'
]

const rebuilds = gs.arrays(gs.sampledFrom(REBUILDS), {
    minSize: 1,
    maxSize: 6
})

/**
 * Whether output can carry this text at all. The HTML parser drops or
 * replaces NUL and folds CR into LF, and an editor takes one newline
 * at the start of its content for formatting. Where output cannot
 * carry the text, the twin alone says what is right.
 */
function carried (text:string|null):boolean {
    return !/^\n|[\0\r]/.test(text ?? '')
}

const rebuildsReached = new Set<string>()

/**
 * Type into a host and its twin, then build a new instance of each
 * from the last one's output, once per rebuild.
 */
async function rebuild (
    authored:Authored,
    text:string|null,
    rebuilds:Rebuild[]
) {
    const { seen, errors } = await page().evaluate(async input => {
        const { authored, text, rebuilds } = input
        const lab = window.__lab
        lab.reset()
        const lanes = (['md-input', 'markdown-area'] as const).map(tag => {
            const lane = lab.lane()
            const el = lab.connect(lane, tag, authored)
            if (text !== null) lab.type(el, text)
            return lane
        })
        await lab.settle()

        /**
         * Returns whether the new instance kept the child nodes it was
         * built with. `null` where the page never holds the instance
         * before its upgrade.
         */
        const build = ({ a }:Lane, how:Rebuild):boolean|null => {
            const old = a.firstElementChild!
            const put = (next:Element) => {
                const nodes = [...next.childNodes]
                old.replaceWith(next)
                return nodes.length > 0 &&
                    nodes.length === next.childNodes.length &&
                    nodes.every((node, i) => node === next.childNodes[i])
            }
            if (how === 'clone') return put(old.cloneNode(true) as Element)
            if (how === 'import') return put(document.importNode(old, true))
            if (how === 'reparse') {
                const html = old.outerHTML
                old.outerHTML = html
                return null
            }
            if (how === 'ancestor') {
                a.innerHTML += '<i></i>'
                return null
            }
            if (how === 'template') {
                const template = document.createElement('template')
                template.innerHTML = old.outerHTML
                return put(template.content.firstElementChild!)
            }
            // What a browser does with prerendered markup whose
            // definition arrives after the markup.
            const parsed = new DOMParser()
                .parseFromString(old.outerHTML, 'text/html')
            return put(parsed.body.firstElementChild!)
        }

        const look = (inPlace:boolean|null) => {
            const [host, twin] = lanes.map(({ a }) => a.firstElementChild!)
            return {
                inPlace,
                rendered: lab.rendered(host),
                editor: lab.read(host),
                twin: lab.read(twin)
            }
        }
        const seen = [look(null)]
        for (const how of rebuilds) {
            const [inPlace] = lanes.map(lane => build(lane, how))
            await lab.settle()
            seen.push(look(inPlace))
        }
        return { seen, errors: lab.errors() }
    }, { authored, text, rebuilds })

    seen.forEach(({ inPlace, rendered, editor, twin }, i) => {
        assert.equal(rendered, true, `toolbar and editor, generation ${i}`)
        assert.notEqual(inPlace, false, `in place, generation ${i}`)
        assert.deepEqual(editor, twin, `generation ${i}`)
    })

    const [first, ...later] = seen.map(({ editor }) => editor)
    if (carried(first.value)) {
        later.forEach(({ value }, i) => {
            assert.equal(value, first.value, `value, generation ${i + 1}`)
        })
        if (first.value) rebuilds.forEach(how => rebuildsReached.add(how))
    }
    if (Object.values(first.attrs).every(carried)) {
        later.forEach(({ attrs }, i) => {
            assert.deepEqual(attrs, first.attrs,
                `attributes, generation ${i + 1}`)
        })
    }
    assert.deepEqual(errors, [])
}

/**
 * Catalog: rendered-output-rerender-fixed-point. A fresh instance
 * built from a rendered one upgrades in place, with the same value.
 */
property('an instance rebuilt from its output upgrades in place', {
    id: 'rendered-output-rerender-fixed-point',
    property: 'rendered-output-rerender-fixed-point',
    cases: 300
}, async tc => {
    await rebuild(
        tc.draw(authored, 'authored'),
        null,
        tc.draw(rebuilds, 'rebuilds')
    )
})

/** Same entry, with typed text, which is in the output as well. */
property('an instance rebuilt after typing keeps the text', {
    id: 'rendered-output-rerender-fixed-point--typed',
    property: 'rendered-output-rerender-fixed-point',
    cases: 300
}, async tc => {
    await rebuild(
        tc.draw(authored, 'authored'),
        tc.draw(typed, 'typed'),
        tc.draw(rebuilds, 'rebuilds')
    )
})

test('anchor: a value was compared through every rebuild', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!rebuildsReached.size) return t.skip('the properties did not run')
    assert.deepEqual([...rebuildsReached].sort(), [...REBUILDS].sort())
})

/**
 * Same entry, over a list. Appending to a list with `innerHTML +=`
 * rebuilds every instance already in it. An instance that was rebuilt
 * many times is equal to one that never was.
 */
property('a list grown by innerHTML += holds equal instances', {
    id: 'rendered-output-rerender-fixed-point--growth',
    property: 'rendered-output-rerender-fixed-point'
}, async tc => {
    const count = tc.draw(gs.integers({ minValue: 1, maxValue: 40 }), 'count')
    const input = {
        count,
        authored: { ...tc.draw(authored, 'authored'), route: 'html' as const }
    }
    // Only what a rebuild can carry can be equal afterwards.
    const texts = JSON.stringify(input.authored)
    tc.assume(!/\\[nr]|\\u0000/.test(texts))

    const seen = await page().evaluate(async ({ count, authored }) => {
        const lab = window.__lab
        lab.reset()
        // The markup as the page wrote it, before any upgrade.
        const inert = document.implementation.createHTMLDocument('')
        const plain = inert.createElement('md-input')
        lab.build(authored.children, plain)
        for (const [name, value] of Object.entries(authored.attrs ?? {})) {
            plain.setAttribute(name, value)
        }
        const { a } = lab.lane()
        for (let i = 0; i < count; i++) a.innerHTML += plain.outerHTML
        await lab.settle()
        return {
            hosts: Array.from(a.children, el => ({
                html: el.outerHTML,
                rendered: lab.rendered(el),
                value: lab.read(el).value
            })),
            errors: lab.errors()
        }
    }, input)

    assert.equal(seen.hosts.length, count)
    // The last one appended was never rebuilt.
    const last = seen.hosts.at(-1)!
    assert.equal(last.rendered, true)
    seen.hosts.forEach((host, i) => {
        assert.deepEqual(host, last, `instance ${i} of ${count}`)
    })
    assert.deepEqual(seen.errors, [])
})

/** What the page did to a host, as the page would remember it. */
interface Left {
    /** Forwarded attributes on the host. */
    forwarded:Map<string, string>;
    /** Attributes on the host that are not forwarded. */
    other:Map<string, string>;
    /** The editor's value. */
    value:string;
    /** The accessible name of the first button. */
    label:string|null;
}

const NAMES = [...VALUED, ...FLAGS]
const OTHERS = ['class', 'data-host', 'lang']
const wait = gs.booleans()

/** Connect the host that the rules below work on. */
async function start (tc:hegel.TestCase):Promise<Left> {
    const input = tc.draw(authored, 'authored')
    const { forwarded, value, label } = await page().evaluate(authored => {
        const lab = window.__lab
        lab.reset()
        const lane = lab.lane()
        const el = lab.connect(lane, 'md-input', authored)
        // The page has the element, wherever the element is.
        ;(window as any).__case = { lane, el }
        return {
            // As the host has them: a parser changes some values.
            forwarded: Object.keys(authored.attrs ?? {}).map(name => {
                return [name, el.getAttribute(name)] as [string, string]
            }),
            value: lab.read(el).value,
            label: el.querySelector('button')!.getAttribute('aria-label')
        }
    }, input)
    return {
        forwarded: new Map(forwarded),
        other: new Map(),
        value,
        label
    }
}

/** Write an attribute on the host, or remove it with `null`. */
async function write (name:string, value:string|null, away = false) {
    await page().evaluate(async ({ name, value, away }) => {
        const { lane, el } = (window as any).__case
        // With `away`, while the host is torn down.
        if (away) {
            el.remove()
            await window.__lab.settle()
        }
        if (value === null) el.removeAttribute(name)
        else el.setAttribute(name, value)
        if (away) lane.a.append(el)
    }, { name, value, away })
}

const changesReached = new Set<string>()

const writeForwarded:hegel.stateful.RuleFn<Left> = async (tc, left) => {
    const [name, value] = tc.draw(attribute, 'attribute')
    await write(name, value, tc.draw(wait, 'away'))
    left.forwarded.set(name, value)
    changesReached.add('write')
}

const removeForwarded:hegel.stateful.RuleFn<Left> = async (tc, left) => {
    // One that is there, when there is one.
    const names = [...left.forwarded.keys()]
    const name = tc.draw(gs.sampledFrom(names.length ? names : NAMES), 'name')
    await write(name, null, tc.draw(wait, 'away'))
    if (left.forwarded.delete(name)) changesReached.add('remove')
}

const moveHost:hegel.stateful.RuleFn<Left> = async tc => {
    const input = { how: tc.draw(move, 'move'), wait: tc.draw(wait, 'wait') }
    await page().evaluate(async ({ how, wait }) => {
        const { lane, el } = (window as any).__case
        await window.__lab.move(lane, el, how, wait)
    }, input)
}

/** The host and the editor are as the page left them. */
const asLeft:hegel.stateful.Invariant<Left> = {
    alwaysCheck: true,
    check: async (_, left) => {
        const seen = await page().evaluate(names => {
            const lab = window.__lab
            const { el } = (window as any).__case
            return {
                rendered: lab.rendered(el),
                host: names.map(name => el.getAttribute(name)),
                editor: lab.read(el),
                label: el.querySelector('button')!
                    .getAttribute('aria-label'),
                errors: lab.errors()
            }
        }, [...NAMES, ...OTHERS])

        const get = (name:string) => left.forwarded.get(name) ?? null
        assert.equal(seen.rendered, true, 'one toolbar and one editor')
        assert.deepEqual(seen.host, [
            ...NAMES.map(get),
            ...OTHERS.map(name => left.other.get(name) ?? null)
        ])
        assert.deepEqual(seen.editor.attrs, Object.fromEntries(
            NAMES.map(name => {
                return [name === 'input-id' ? 'id' : name, get(name)]
            })
        ))
        assert.equal(seen.editor.value, left.value)
        assert.equal(seen.label, left.label)
        assert.deepEqual(seen.errors, [])
    }
}

/**
 * Catalog: post-capture-changes-survive-rerender. What the page
 * changed after the first render survives a move: the attributes of
 * the host, the editor's value, and the name it gave a button.
 */
property('what the page changed survives a move', {
    id: 'post-capture-changes-survive-rerender',
    property: 'post-capture-changes-survive-rerender'
}, async tc => {
    await hegel.stateful.runAsync(tc, {
        rules: {
            writeForwarded,
            removeForwarded,
            writeOther: async (tc, left) => {
                const name = tc.draw(gs.sampledFrom(OTHERS), 'name')
                const value = tc.draw(gs.text({ maxSize: 8 }), 'value')
                await write(name, value)
                left.other.set(name, value)
            },
            setValue: async (tc, left) => {
                left.value = tc.draw(typed, 'value')
                await page().evaluate(value => {
                    const { el } = (window as any).__case
                    window.__lab.editor(el).value = value
                }, left.value)
            },
            renameButton: async (tc, left) => {
                left.label = tc.draw(gs.text({ maxSize: 8 }), 'label')
                await page().evaluate(label => {
                    const { el } = (window as any).__case
                    el.querySelector('button').setAttribute(
                        'aria-label',
                        label
                    )
                }, left.label)
            },
            move: moveHost
        },
        invariants: { asLeft }
    }, await start(tc), { stepCount: 12 })
})

/**
 * Same entry, removals only. A lost write and a returned removal have
 * different consequences, so the second gets its own search.
 */
property('an attribute the page removed stays removed', {
    id: 'post-capture-changes-survive-rerender--removed',
    property: 'post-capture-changes-survive-rerender'
}, async tc => {
    await hegel.stateful.runAsync(tc, {
        rules: { removeForwarded, move: moveHost },
        invariants: { asLeft }
    }, await start(tc), { stepCount: 8 })
})

/** Same entry, over the forwarded attributes alone. */
property('attribute writes on the host survive a move', {
    id: 'post-capture-changes-survive-rerender--attributes',
    property: 'post-capture-changes-survive-rerender'
}, async tc => {
    await hegel.stateful.runAsync(tc, {
        rules: { writeForwarded, removeForwarded, move: moveHost },
        invariants: { asLeft }
    }, await start(tc), { stepCount: 12 })
})

test('anchor: attributes were written and removed', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!changesReached.size) return t.skip('the properties did not run')
    assert.deepEqual([...changesReached].sort(), ['remove', 'write'])
})

type Part = 'toolbar'|'editor'|'both'

const PARTS:Part[] = ['toolbar', 'editor', 'both']

/**
 * Moves that leave the host in no document while they wait. The others
 * wait in another document or in a shadow root, where the host is still
 * connected and is not torn down.
 */
const LASTING:Move[] = [
    'remove-append',
    'fragment',
    'adopt-only',
    'inert-template'
]

/** Any move, and more often one that is a lasting removal. */
const partialMove = gs.oneOf(moveStep, gs.record({
    step: gs.just('move' as const),
    how: gs.sampledFrom(LASTING),
    wait: gs.just(true)
}))

const partsReached = new Set<string>()

/**
 * A host that lost its toolbar, its editor or both. It stays as the
 * page left it until it is connected again after a lasting removal.
 * Then microtags renders what is missing. A bare twin has no parts to
 * lose, so the host is compared with what the page left.
 */
property('a host that lost a part is rebuilt when it returns', {
    id: 'missing-part-is-rebuilt',
    property: 'wrapped-editor-matches-bare-twin'
}, async tc => {
    const drawn = tc.draw(authored, 'authored')
    const input = {
        authored: tc.draw(gs.booleans(), 'named') ?
            { ...drawn, attrs: { ...drawn.attrs, name: 'body' } } :
            drawn,
        text: tc.draw(gs.optional(typed), 'typed'),
        part: tc.draw(gs.sampledFrom(PARTS), 'part'),
        elsewhere: tc.draw(gs.booleans(), 'elsewhere'),
        moves: tc.draw(gs.arrays(partialMove, {
            minSize: 1,
            maxSize: 4
        }), 'moves')
    }

    const { before, after, isTyped, isSubmitted, seen } = await page()
        .evaluate(async ({ authored, text, part, elsewhere, moves }) => {
            const lab = window.__lab
            lab.reset()
            const form = document.createElement('form')
            const lane = lab.lane()
            const other = document.createElement('p')
            form.append(lane.a, lane.b, other)
            document.body.append(form)
            const host = lab.connect(lane, 'md-input', authored)
            const authoredValue = lab.read(host).value
            if (text !== null) lab.type(host, text)
            await lab.settle()

            const [toolbar, editor] = [...host.children]
            const before = lab.read(host).value
            const taken = {
                toolbar: [toolbar],
                editor: [editor],
                both: [toolbar, editor]
            }[part]
            let children = [...host.childNodes].filter(node => {
                return !taken.includes(node as Element)
            })
            for (const node of taken) {
                if (elsewhere) other.append(node)
                else node.remove()
            }

            const name = host.getAttribute('name')
            const look = async () => {
                // Policy violations are queued as tasks.
                await lab.settle()
                const last = children
                children = [...host.childNodes]
                return {
                    same: children.length === last.length &&
                        children.every((node, i) => node === last[i]),
                    rendered: lab.rendered(host),
                    value: lab.editor(host)?.value ?? null,
                    fields: name ?
                        new FormData(form).getAll(name).length :
                        0,
                    errors: lab.errors()
                }
            }
            const after = await look()
            const seen:Awaited<ReturnType<typeof look>>[] = []
            for (const { how, wait } of moves) {
                await lab.move(lane, host, how, wait)
                // `ancestor-move` takes a lane out of the form.
                if (how === 'ancestor-move') form.prepend(lane.a, lane.b)
                seen.push(await look())
            }
            return {
                before,
                after,
                isTyped: before !== authoredValue,
                isSubmitted: !!name && !host.hasAttribute('disabled'),
                seen
            }
        }, input)

    const { part, elsewhere, moves } = input
    const lostEditor = part !== 'toolbar'
    let isRebuilt = false
    const check = (
        { same, rendered, value, fields, errors }:typeof after,
        isNew:boolean,
        at:string
    ) => {
        assert.deepEqual(errors, [], `errors, ${at}`)
        assert.equal(same, !isNew, `the same children, ${at}`)
        assert.equal(rendered, isRebuilt, `toolbar and editor, ${at}`)
        const left = lostEditor ? null : before
        const rebuilt = lostEditor ? '' : before
        assert.equal(value, isRebuilt ? rebuilt : left, `value, ${at}`)
        const inHost = !lostEditor || isRebuilt ? 1 : 0
        const outside = lostEditor && elsewhere ? 1 : 0
        assert.equal(
            fields,
            isSubmitted ? inHost + outside : 0,
            `fields with the name, ${at}`
        )
    }

    check(after, false, 'before any move')
    moves.forEach(({ how, wait }, i) => {
        const isNew = !isRebuilt && wait && LASTING.includes(how)
        isRebuilt ||= isNew
        check(seen[i], isNew, `after move ${i}`)
        partsReached.add(wait ? 'waited' : 'did not wait')
    })

    partsReached.add(`took ${part}`)
    if (isRebuilt) partsReached.add(`rebuilt ${part}`)
    if (isTyped) partsReached.add('typed')
    if (isSubmitted && isRebuilt && lostEditor && elsewhere) {
        partsReached.add('submitted twice')
    }
})

test('anchor: each part was taken out and rebuilt', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!partsReached.size) return t.skip('the property did not run')
    assert.deepEqual([...partsReached].sort(), [
        'did not wait',
        ...PARTS.flatMap(part => [`took ${part}`, `rebuilt ${part}`]),
        'submitted twice',
        'typed',
        'waited'
    ].sort())
})
