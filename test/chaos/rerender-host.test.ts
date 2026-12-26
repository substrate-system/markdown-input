import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as gs from '@hegeldev/hegel/generators'
import { property } from './harness/index.ts'
import { labPage } from './rerender/page.ts'
import { content, route } from './rerender/gen.ts'
import type { Authored } from './rerender/lab.ts'

/**
 * A page that adds nodes to a rendered host, as application code or a
 * keyed framework does, holds a reference to each and works through it.
 * The document has loaded by then, so the host leaves them alone.
 *
 * There are two oracles. The same operations run on a `<div>` with two
 * stand-ins for the toolbar and the editor, and are compared on the
 * order of the children, which listeners ran, and what was thrown. The
 * editor is compared with a bare twin that nobody touched.
 */

const page = labPage()

type Op =
    { op:'insert', text:string, before:number } |
    { op:'remove', at:number } |
    { op:'reorder', at:number, before:number } |
    { op:'text', at:number, text:string } |
    { op:'click', at:number } |
    { op:'reconnect' }

const words = gs.text({ maxSize: 6 })
const at = gs.integers({ minValue: 0, maxValue: 7 })

const kinds = {
    click: gs.record({ op: gs.just('click' as const), at }),
    text: gs.record({ op: gs.just('text' as const), at, text: words }),
    remove: gs.record({ op: gs.just('remove' as const), at }),
    insert: gs.record({
        op: gs.just('insert' as const),
        text: words,
        before: at
    }),
    reorder: gs.record({ op: gs.just('reorder' as const), at, before: at })
}

const op = gs.oneOf<Op>(
    ...Object.values(kinds) as gs.PrintableGenerator<Op>[],
    gs.just({ op: 'reconnect' as const })
)

const ops = gs.arrays(op, { minSize: 1, maxSize: 8 })

interface Input {
    authored:Authored;
    /** Nodes added at the end before the operations start. */
    added:string[];
    ops:Op[];
}

/** Run the operations on the host and on the plain `<div>`. */
async function manage (input:Input) {
    const seen = await page().evaluate(async ({ authored, added, ops }) => {
        const lab = window.__lab
        lab.reset()
        const host = lab.connect(lab.lane(), 'md-input', authored)
        const twin = lab.connect(lab.lane(), 'markdown-area', authored)
        const plain = document.createElement('div')
        plain.append(
            document.createElement('i'),
            document.createElement('i')
        )
        lab.lane().a.append(plain)
        const own = [...host.children]

        const run = async (el:HTMLElement) => {
            const fixed = [...el.children]
            const held:HTMLElement[] = []
            const clicks:number[] = []
            const keys = new Map<Node, number>()
            const make = (text:string) => {
                const node = document.createElement('span')
                const key = keys.size
                keys.set(node, key)
                node.textContent = text
                node.addEventListener('click', () => { clicks.push(key) })
                held.push(node)
                return node
            }
            const look = () => Array.from(el.childNodes, node => {
                const part = fixed.indexOf(node as Element)
                return part >= 0 ?
                    `part ${part}` :
                    [keys.get(node), node.textContent]
            })
            // Any place among the children, also around the parts.
            const place = (n:number) => {
                return el.childNodes[n % (el.childNodes.length + 1)] ?? null
            }

            el.append(...added.map(make))
            const steps:unknown[] = [look()]
            for (const op of ops) {
                let threw:string|null = null
                try {
                    if (op.op === 'insert') {
                        el.insertBefore(make(op.text), place(op.before))
                    } else if (op.op === 'reconnect') {
                        const parent = el.parentNode!
                        el.remove()
                        await lab.settle()
                        parent.append(el)
                    } else if (!held.length) {
                        continue
                    } else {
                        const node = held[op.at % held.length]
                        if (op.op === 'remove') {
                            held.splice(held.indexOf(node), 1)
                            el.removeChild(node)
                        } else if (op.op === 'reorder') {
                            el.insertBefore(node, place(op.before))
                        } else if (op.op === 'text') {
                            node.textContent = op.text
                        } else {
                            node.click()
                        }
                    }
                } catch (err) {
                    threw = (err as Error).name
                }
                const now = look()
                await lab.settle()
                steps.push({
                    op: op.op,
                    threw,
                    now,
                    later: look(),
                    clicks: [...clicks]
                })
            }
            return steps
        }

        const wrapped = await run(host)
        return {
            wrapped,
            plain: await run(plain),
            same: own.length === 2 && own.every(el => {
                return el.parentNode === host
            }) && lab.editor(host) === own[1],
            editor: lab.read(host),
            twin: lab.read(twin),
            blank: lab.blank(authored),
            errors: lab.errors()
        }
    }, input)

    assert.deepEqual(seen.wrapped, seen.plain)
    assert.equal(seen.same, true, 'the toolbar and the editor stay')
    assert.deepEqual(seen.editor, seen.blank ?
        { ...seen.twin, value: '', defaultValue: '' } :
        seen.twin)
    assert.deepEqual(seen.errors, [])
}

const someWords = gs.arrays(words, { minSize: 1, maxSize: 4 })

/**
 * Catalog: authored-content-conserved. The page keeps control of what
 * it adds, as in any element, and the editor does not change.
 */
property('a host keeps control of the nodes it adds', {
    id: 'authored-content-conserved--host-held-references',
    property: 'authored-content-conserved'
}, async tc => {
    await manage({
        authored: {
            children: tc.draw(content, 'content'),
            route: tc.draw(route, 'route')
        },
        added: tc.draw(someWords, 'added'),
        ops: tc.draw(ops, 'ops')
    })
})

/**
 * The same, one kind of operation at a time, so that each consequence
 * is searched for and not only the one Hegel shrinks to.
 */
for (const [kind, one] of Object.entries(kinds)) {
    property(`a host keeps control of its nodes: ${kind}`, {
        id: `authored-content-conserved--host-held-${kind}`,
        property: 'authored-content-conserved'
    }, async tc => {
        await manage({
            authored: {
                children: tc.draw(content, 'content'),
                route: 'detached'
            },
            added: tc.draw(someWords, 'added'),
            ops: tc.draw(gs.arrays(one as typeof op, {
                minSize: 1,
                maxSize: 4
            }), 'ops')
        })
    })
}

const lateOps = new Set<string>()

/**
 * Same entry, for a host that was authored empty and gets all of its
 * nodes later.
 */
property('a host controls nodes it added to an empty element', {
    id: 'authored-content-conserved--host-late-children',
    property: 'authored-content-conserved',
    cases: 300
}, async tc => {
    const drawn = tc.draw(ops, 'ops')
    drawn.forEach(({ op }) => lateOps.add(op))
    await manage({
        authored: { children: [], route: tc.draw(route, 'route') },
        added: [],
        ops: drawn
    })
})

test('anchor: every kind of operation ran on late children', {
    skip: !!process.env.CHAOS_REPRO
}, t => {
    if (!lateOps.size) return t.skip('the property did not run')
    assert.equal(lateOps.size, 6)
})
