import { test } from '@substrate-system/tapzero'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
// a value import, so that this module defines the element by itself
import '../../src/index.js'
import type { MdInputElement } from '../../src/index.js'
import { mount, parts, press, select, twin, typeText } from './_helpers.js'

const DEFAULT = 'some text'
const TYPED = 'some text and more'

/**
 * Mount an `<md-input>` and its bare twin, with the same default value
 * and the same text typed into both.
 */
function typedTwin () {
    const twins = twin({ content: DEFAULT })
    typeText(twins.editor, ' and more')
    typeText(twins.bare, ' and more')
    return { ...twins, container: twins.host.parentElement! }
}

/**
 * Wait until microtags has torn down a host that is still disconnected.
 */
function settle ():Promise<void> {
    return new Promise(resolve => { setTimeout(resolve, 0) })
}

/**
 * Click Bold with a word selected. Returns how many `input` events
 * reached the host.
 */
function boldInputs (host:MdInputElement):number {
    let inputs = 0
    const count = () => { inputs++ }
    select(parts(host).editor, 0, 4)
    host.addEventListener('input', count)
    press(host, 'bold')
    host.removeEventListener('input', count)
    return inputs
}

/**
 * A place to move elements to, with siblings already in it.
 */
function mountTarget ():HTMLElement {
    return mount('<p></p><p></p>')
}

const MOVES:Record<string, (el:Element, to:HTMLElement) => void> = {
    'appendChild to another parent': (el, to) => { to.appendChild(el) },
    'insertBefore among siblings': el => {
        const parent = el.parentElement!
        parent.insertBefore(el, parent.firstChild)
        parent.insertBefore(el, null)
    }
}

if ('moveBefore' in Element.prototype) {
    MOVES['moveBefore to another parent'] = (el, to) => {
        to.moveBefore(el, to.lastChild)
    }
    MOVES['moveBefore among siblings'] = el => {
        const parent = el.parentElement!
        parent.moveBefore(el, parent.firstChild)
        parent.moveBefore(el, null)
    }
}

Object.entries(MOVES).forEach(([name, move]) => {
    test(`${name} keeps the toolbar and the editor`, async t => {
        const { host, container } = typedTwin()
        const target = mountTarget()
        const before = Array.from(host.children)

        move(host, target)
        await settle()

        t.equal(before.length, 2, 'should start with two children')
        t.equal(host.children.length, 2, 'should have two children')
        t.ok(before.every((el, i) => el === host.children[i]),
            'should have the same children')

        container.remove()
        target.remove()
    })

    test(`${name} keeps the typed text like the bare twin`, async t => {
        const { host, editor, bare, container } = typedTwin()
        const target = mountTarget()

        move(host, target)
        move(bare, target)
        await settle()

        t.equal(bare.value, TYPED, 'should have a twin with the text')
        t.equal(editor.value, bare.value,
            'should have the value of the twin')

        container.remove()
        target.remove()
    })

    test(`a click after ${name} fires one input`, async t => {
        const { host, container } = typedTwin()
        const target = mountTarget()

        move(host, target)
        t.equal(boldInputs(host), 1, 'should fire one right away')
        await settle()
        t.equal(boldInputs(host), 1, 'should fire one later on')

        container.remove()
        target.remove()
    })
})

/**
 * Take an element out, wait until it is torn down, and put it back
 * where it was.
 */
async function roundTrip (el:Element, whileOut = () => {}) {
    const parent = el.parentElement!
    const next = el.nextSibling
    el.remove()
    await settle()
    whileOut()
    parent.insertBefore(el, next)
}

test('a reinsert keeps the toolbar and the editor', async t => {
    const { host, editor, bare, container } = typedTwin()
    const before = Array.from(host.children)

    await roundTrip(host)
    await roundTrip(bare)

    t.equal(before.length, 2, 'should start with two children')
    t.equal(host.children.length, 2, 'should have two children')
    t.ok(before.every((el, i) => el === host.children[i]),
        'should have the same children')
    t.equal(bare.value, TYPED, 'should have a twin with the text')
    t.equal(editor.value, bare.value, 'should have the value of the twin')

    container.remove()
})

test('a click after each reinsert fires one input', async t => {
    const { host, container } = typedTwin()

    for (let i = 1; i <= 3; i++) {
        await roundTrip(host, () => {
            t.equal(boldInputs(host), 0,
                `should have no listeners while out, trip ${i}`)
        })
        t.equal(boldInputs(host), 1, `should fire one after trip ${i}`)
    }

    container.remove()
})

test('a change on a removed host is on the editor later', async t => {
    const { host, editor } = twin({
        attrs: { name: 'one', placeholder: 'Write' }
    })
    const container = host.parentElement!

    await roundTrip(host, () => {
        host.setAttribute('name', 'two')
        host.setAttribute('maxlength', '40')
        host.setAttribute('input-id', 'body')
        host.removeAttribute('placeholder')
    })

    t.equal(editor.getAttribute('name'), 'two', 'should change a value')
    t.equal(editor.getAttribute('maxlength'), '40', 'should add one')
    t.equal(editor.id, 'body', 'should add the id')
    t.equal(editor.hasAttribute('placeholder'), false,
        'should remove one')

    container.remove()
})

test('the arrow keys move one button after a reinsert', async t => {
    const { host, container } = typedTwin()
    const buttons = Array.from(
        parts(host).toolbar.querySelectorAll('button')
    )
    const focusAfter = (key:string) => {
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true
        }))
        return buttons.indexOf(document.activeElement as HTMLButtonElement)
    }

    await roundTrip(host)
    await roundTrip(host)
    buttons[0].focus()

    t.equal(focusAfter('ArrowRight'), 1, 'should go to the second')
    t.equal(focusAfter('ArrowRight'), 2, 'should go to the third')
    t.equal(focusAfter('ArrowLeft'), 1, 'should go back one')

    container.remove()
})

test('a clone of a rendered host is not rendered again', async t => {
    const { host, container } = typedTwin()
    const clone = host.cloneNode(true) as MdInputElement
    const before = Array.from(clone.children)

    container.append(clone)
    await settle()

    t.equal(before.length, 2, 'should be cloned with two children')
    t.equal(clone.children.length, 2, 'should have two children')
    t.ok(before.every((el, i) => el === clone.children[i]),
        'should have the children it was cloned with')

    container.remove()
})

test('a click in a clone leaves the original alone', t => {
    const { host, editor, container } = typedTwin()
    const clone = host.cloneNode(true) as MdInputElement
    container.append(clone)
    let inputs = 0
    host.addEventListener('input', () => { inputs++ })

    t.equal(boldInputs(clone), 1, 'should fire one input on the clone')
    t.equal(inputs, 0, 'should fire none on the original')
    t.equal(editor.value, TYPED, 'should keep the original value')

    container.remove()
})

test('a clone has the value of a clone of the bare twin', t => {
    const { host, bare, container } = typedTwin()
    const clone = host.cloneNode(true) as MdInputElement
    const bareClone = bare.cloneNode(true) as MarkdownAreaElement

    container.append(clone, bareClone)

    t.ok(bareClone.value, 'should have a twin clone with a value')
    t.equal(parts(clone).editor.value, bareClone.value,
        'should have the value of the twin clone')

    container.remove()
})

/**
 * Whether a host has one toolbar and one editor, and nothing else.
 */
function isWhole (host:MdInputElement):boolean {
    return host.children.length === 2 &&
        parts(host).toolbar.matches('md-toolbar') &&
        parts(host).editor.matches('markdown-area')
}

/**
 * Serialize what is in a container and parse it again. Returns the new
 * elements. The bare twin comes last.
 */
function reparse (container:HTMLElement) {
    const html = container.innerHTML
    container.innerHTML = html
    return {
        hosts: Array.from(container.querySelectorAll('md-input')),
        bare: container.lastElementChild as MarkdownAreaElement
    }
}

test('each reparsed host has one toolbar and one editor', async t => {
    const { host, container } = typedTwin()
    const empty = document.createElement('md-input')
    container.prepend(empty)

    const { hosts } = reparse(container)
    await settle()

    t.equal(hosts.length, 2, 'should have both hosts')
    t.ok(hosts.every(el => el !== host && el !== empty),
        'should have new hosts')
    t.ok(hosts.every(isWhole), 'should have both parts in each host')

    container.remove()
})

test('a reparsed editor has the value of the bare twin', t => {
    const { container } = typedTwin()

    const { hosts, bare } = reparse(container)

    t.ok(bare.value, 'should have a twin with a value')
    t.equal(parts(hosts[0]).editor.value, bare.value,
        'should have the value of the twin')

    container.remove()
})

test('reparsing three times does not grow the host', async t => {
    const { container } = typedTwin()

    for (let i = 1; i <= 3; i++) {
        const { hosts, bare } = reparse(container)
        await settle()

        t.ok(isWhole(hosts[0]), `should have two children, trip ${i}`)
        t.equal(parts(hosts[0]).editor.value, bare.value,
            `should have the value of the twin, trip ${i}`)
    }

    container.remove()
})

test('a click in a reparsed host fires one input', t => {
    const { container } = typedTwin()

    const { hosts } = reparse(container)

    t.equal(boldInputs(hosts[0]), 1, 'should fire one input')

    container.remove()
})

test('outerHTML parsed somewhere else upgrades in place', t => {
    const { host, bare, container } = typedTwin()
    const elsewhere = mount(host.outerHTML + bare.outerHTML)
    const copy = elsewhere.querySelector('md-input')!
    const bareCopy = elsewhere.lastElementChild as MarkdownAreaElement

    t.ok(isWhole(copy), 'should have one toolbar and one editor')
    t.ok(bareCopy.value, 'should have a twin copy with a value')
    t.equal(parts(copy).editor.value, bareCopy.value,
        'should have the value of the twin copy')
    t.equal(boldInputs(copy), 1, 'should fire one input on a click')

    container.remove()
    elsewhere.remove()
})

/** The forwarded attributes, by their name on the editor. */
const EDITOR_ATTRS = [
    'name',
    'required',
    'minlength',
    'maxlength',
    'disabled',
    'readonly',
    'placeholder',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
    'spellcheck',
    'autofocus',
    'id'
]

function attrsOf (editor:MarkdownAreaElement) {
    return EDITOR_ATTRS.map(name => [name, editor.getAttribute(name)])
}

/**
 * One step of the sequence. `el` is the element to move or write to, and
 * `editor` is the one to type into. For the bare twin they are the same.
 */
type Step = (
    el:HTMLElement,
    editor:MarkdownAreaElement,
    target:HTMLElement
) => void|Promise<void>

const STEPS:[string, Step][] = [
    ['type', (_, editor) => typeText(editor, ' one')],
    ['move', (el, _, target) => { target.append(el) }],
    ['change attributes', el => {
        el.setAttribute('name', 'two')
        el.setAttribute('aria-label', 'Comment')
        el.setAttribute('spellcheck', 'false')
        el.removeAttribute('placeholder')
    }],
    ['remove and reinsert', el => roundTrip(el)],
    ['type again', (_, editor) => typeText(editor, ' two')],
    ['change attributes while out', el => roundTrip(el, () => {
        el.setAttribute('maxlength', '80')
        el.setAttribute('required', '')
        el.removeAttribute('minlength')
    })],
    ['reorder', el => {
        const parent = el.parentElement!
        parent.insertBefore(el, parent.firstChild)
    }],
    ['disable', el => { el.setAttribute('disabled', '') }],
    ['move while disabled', el => { document.body.append(el) }],
    ['enable', el => { el.removeAttribute('disabled') }],
    ['type after the moves', (_, editor) => typeText(editor, ' three')],
    ['move again', (el, _, target) => { target.prepend(el) }]
]

test('a sequence of steps ends where the bare twin ends', async t => {
    const { host, editor, bare } = twin({
        content: DEFAULT,
        attrs: { name: 'one', placeholder: 'Write', minlength: '2' }
    })
    const container = host.parentElement!
    const target = mountTarget()

    for (const [name, step] of STEPS) {
        await step(host, editor, target)
        await step(bare, bare, target)

        t.ok(isWhole(host), `should have both parts after: ${name}`)
        t.equal(parts(host).editor, editor,
            `should have the same editor after: ${name}`)
    }

    t.equal(bare.value, 'some text one two three',
        'should have a twin with all that was typed')
    t.equal(editor.value, bare.value, 'should have the value of the twin')
    t.equal(editor.defaultValue, bare.defaultValue,
        'should have the default value of the twin')
    t.equal(bare.getAttribute('name'), 'two',
        'should have a twin with the changes')
    t.deepEqual(attrsOf(editor), attrsOf(bare),
        'should have the forwarded attributes of the twin')

    host.remove()
    bare.remove()
    container.remove()
    target.remove()
})

/**
 * An `<md-input>` changed through its properties, and its bare twin
 * changed the same way. A bare editor has a property for `name` alone,
 * so the rest of its changes are written as attributes. The first three
 * start out set, and the page sets the others.
 */
function propertyTwin () {
    const twins = twin({
        content: DEFAULT,
        attrs: { name: 'one', disabled: '', placeholder: 'Write' }
    })
    const { host, bare } = twins

    host.name = 'two'
    host.disabled = false
    host.placeholder = null
    host.required = true
    host.maxlength = '80'
    host.spellcheck = false
    host['input-id'] = 'body'

    bare.name = 'two'
    bare.removeAttribute('disabled')
    bare.removeAttribute('placeholder')
    bare.setAttribute('required', '')
    bare.setAttribute('maxlength', '80')
    bare.setAttribute('spellcheck', 'false')
    bare.id = 'body'

    return { ...twins, container: host.parentElement! }
}

function disabledButtons (host:MdInputElement):number {
    return parts(host).toolbar.querySelectorAll('button:disabled').length
}

test('a property write outlasts a reinsert', async t => {
    const { host, editor, bare, container } = propertyTwin()

    await roundTrip(host)
    await roundTrip(bare)

    t.equal(bare.getAttribute('name'), 'two',
        'should have a twin with the new name')
    t.deepEqual(attrsOf(editor), attrsOf(bare),
        'should have the forwarded attributes of the twin')
    t.equal(host.name, 'two', 'should keep the property')
    t.equal(disabledButtons(host), 0, 'should keep the buttons enabled')

    container.remove()
})

const COPIES:Record<string, (el:Element) => Element> = {
    clone: el => el.cloneNode(true) as Element,
    'reparsed copy': el => {
        const template = document.createElement('template')
        template.innerHTML = el.outerHTML
        return template.content.firstElementChild!
    }
}

Object.entries(COPIES).forEach(([name, copy]) => {
    test(`a ${name} has the property writes of the original`, t => {
        const { host, bare, container } = propertyTwin()
        const copied = copy(host) as MdInputElement
        const bareCopy = copy(bare) as MarkdownAreaElement

        container.append(copied, bareCopy)

        t.deepEqual(attrsOf(parts(copied).editor), attrsOf(bareCopy),
            'should have the forwarded attributes of the twin')
        t.equal(copied.name, 'two', 'should have the property')
        t.equal(disabledButtons(copied), 0, 'should have enabled buttons')
        t.equal(parts(copied).toolbar.hasAttribute('disabled'), false,
            'should have an enabled toolbar')
        t.equal(parts(copied).toolbar.getAttribute('for'), 'body',
            'should have the new input-id as for')

        container.remove()
    })

    test(`a ${name} of a host disabled by property is disabled`, t => {
        const { host } = twin({ content: DEFAULT })
        const container = host.parentElement!
        host.disabled = true
        const copied = copy(host) as MdInputElement

        container.append(copied)

        t.ok(parts(copied).editor.hasAttribute('disabled'),
            'should have a disabled editor')
        t.equal(disabledButtons(copied), 9, 'should have disabled buttons')
        t.ok(parts(copied).toolbar.hasAttribute('disabled'),
            'should have a disabled toolbar')

        container.remove()
    })
})

test('a property set to nothing takes its attribute away', t => {
    for (const nothing of [null, undefined]) {
        const { host, editor } = twin({
            attrs: { name: 'one', disabled: '' }
        })

        // a page in plain JavaScript can assign either to any property
        Object.assign(host, { name: nothing, disabled: nothing })

        t.equal(host.hasAttribute('name'), false, 'should have no name')
        t.equal(host.hasAttribute('disabled'), false,
            'should not be disabled')
        t.equal(editor.hasAttribute('name'), false,
            'should have an editor with no name')
        t.equal(editor.hasAttribute('disabled'), false,
            'should have an enabled editor')

        host.parentElement!.remove()
    }
})

Object.entries(COPIES).forEach(([name, copy]) => {
    test(`an attribute taken off a ${name} is off its editor`, t => {
        const { host, bare } = twin({
            content: DEFAULT,
            attrs: {
                name: 'one',
                disabled: '',
                placeholder: 'Write',
                'input-id': 'body'
            }
        })
        const container = host.parentElement!
        const copied = copy(host) as MdInputElement
        const bareCopy = copy(bare) as MarkdownAreaElement

        for (const el of [copied, bareCopy]) {
            el.removeAttribute('name')
            el.removeAttribute('disabled')
        }
        copied.removeAttribute('input-id')
        bareCopy.removeAttribute('id')
        container.append(copied, bareCopy)

        t.equal(bareCopy.getAttribute('placeholder'), 'Write',
            'should have a twin that keeps the rest')
        t.deepEqual(attrsOf(parts(copied).editor), attrsOf(bareCopy),
            'should have the forwarded attributes of the twin')
        t.equal(disabledButtons(copied), 0, 'should have enabled buttons')
        t.equal(parts(copied).toolbar.hasAttribute('disabled'), false,
            'should have an enabled toolbar')
        t.equal(parts(copied).toolbar.hasAttribute('for'), false,
            'should have a toolbar with no for')

        container.remove()
    })
})

test('a copy of a changed host follows the last change', t => {
    const { host } = twin({ attrs: { name: 'one' } })
    const container = host.parentElement!
    host.removeAttribute('name')
    host.setAttribute('maxlength', '80')
    const copied = host.cloneNode(true) as MdInputElement
    // the page's own, set where the host forwards nothing
    parts(copied).editor.setAttribute('name', 'own')
    copied.removeAttribute('maxlength')

    container.append(copied)

    const { editor } = parts(copied)
    t.equal(editor.hasAttribute('maxlength'), false,
        'should lose what the original forwarded')
    t.equal(editor.getAttribute('name'), 'own',
        'should keep what the page put on the editor')

    container.remove()
})

// A page that takes a part out of the host is unsupported. A bare twin
// has no parts to lose, so there is no twin for the host itself here.
const TAKEN_OUT:[string, (host:MdInputElement) => Element[]][] = [
    ['the toolbar', host => [parts(host).toolbar]],
    ['the editor', host => [parts(host).editor]],
    ['both parts', host => Array.from(host.children)]
]

/**
 * Collect the errors that reach the window until `stop()` is called. An
 * error thrown while an element connects goes there.
 */
function windowErrors () {
    const errors:string[] = []
    const onError = (ev:ErrorEvent) => { errors.push(ev.message) }
    window.addEventListener('error', onError)
    return {
        errors,
        stop: () => window.removeEventListener('error', onError)
    }
}

/**
 * What Bold on the first word makes of a text in a bare editor.
 */
function boldTwin (text:string):string {
    const container = mount('<markdown-area></markdown-area>')
    const bare = container.firstElementChild as MarkdownAreaElement
    typeText(bare, text)
    select(bare, 0, 4)
    bare.format('bold')
    const { value } = bare
    container.remove()
    return value
}

TAKEN_OUT.forEach(([what, partsOf]) => {
    Object.entries(MOVES).forEach(([name, move]) => {
        test(`${name} renders nothing without ${what}`, async t => {
            const { host, container } = typedTwin()
            const target = mountTarget()
            partsOf(host).forEach(part => part.remove())
            const left = Array.from(host.childNodes)
            const { errors, stop } = windowErrors()

            move(host, target)
            const moved = Array.from(host.childNodes)
            await settle()
            const settled = Array.from(host.childNodes)
            stop()

            for (const nodes of [moved, settled]) {
                t.equal(nodes.length, left.length,
                    'should have as many children as the page left')
                t.ok(left.every((node, i) => node === nodes[i]),
                    'should have the children the page left')
            }
            t.deepEqual(errors, [], 'should cause no error')

            container.remove()
            target.remove()
        })
    })

    test(`a reinsert without ${what} builds a working host`, async t => {
        const { host, bare } = twin({
            content: DEFAULT,
            attrs: {
                name: 'body',
                placeholder: 'Write',
                maxlength: '80',
                'aria-label': 'Comment',
                'input-id': 'rebuilt'
            }
        })
        const container = host.parentElement!
        partsOf(host).forEach(part => part.remove())
        const { errors, stop } = windowErrors()

        await roundTrip(host)
        await settle()
        stop()

        t.deepEqual(errors, [], 'should cause no error')
        t.equal(host.childNodes.length, 2, 'should have two children')
        t.ok(isWhole(host), 'should have one toolbar and one editor')
        const { editor } = parts(host)
        t.equal(bare.getAttribute('name'), 'body',
            'should have a twin with the attributes')
        t.deepEqual(attrsOf(editor), attrsOf(bare),
            'should have the forwarded attributes of the twin')

        editor.value = ''
        typeText(editor, TYPED)
        t.equal(boldInputs(host), 1, 'should fire one input on a click')
        t.equal(editor.value, boldTwin(TYPED),
            'should format the new editor')

        container.remove()
    })
})

TAKEN_OUT.slice(1).forEach(([what, partsOf]) => {
    test(`a reinsert without ${what} has an empty editor`, async t => {
        const { host, editor: old, container } = typedTwin()
        partsOf(host).forEach(part => part.remove())

        await roundTrip(host)

        const { editor } = parts(host)
        t.equal(old.value, TYPED, 'should start with a text')
        t.ok(editor !== old, 'should have a new editor')
        t.equal(editor.value, '', 'should have an empty value')
        t.equal(editor.defaultValue, '',
            'should have an empty default value')

        container.remove()
    })
})

test('a reinsert without the toolbar keeps only the text', async t => {
    const { host, editor: old, container } = typedTwin()
    const oldDefault = old.defaultValue
    parts(host).toolbar.remove()

    await roundTrip(host)

    const { editor } = parts(host)
    t.equal(oldDefault, DEFAULT, 'should start with the authored default')
    t.ok(editor !== old, 'should have a new editor')
    t.equal(editor.value, TYPED, 'should have the typed text')
    t.equal(editor.defaultValue, TYPED,
        'should have the typed text as its default value')

    container.remove()
})

test('an editor moved elsewhere in the form is a second field',
    async t => {
        const container = mount(
            `<form><md-input name="body">${DEFAULT}</md-input>` +
            '<p></p></form>'
        )
        const form = container.querySelector('form')!
        const host = container.querySelector('md-input')!
        form.querySelector('p')!.append(parts(host).editor)
        t.deepEqual(new FormData(form).getAll('body'), [DEFAULT],
            'should start with one field')

        await roundTrip(host)

        // the rebuilt editor comes first in the document
        t.deepEqual(new FormData(form).getAll('body'), ['', DEFAULT],
            'should submit the name twice')

        container.remove()
    })
