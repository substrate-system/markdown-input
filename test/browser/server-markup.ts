import { test } from '@substrate-system/tapzero'
import { MdInput, type MdInputElement } from '../../src/index.js'
import { FORWARDED } from '../../src/forward.js'
import { mount, parts, press, select } from './_helpers.js'

type Props = Parameters<typeof MdInput.render>[0]

/**
 * Parse server markup in a template, where nothing upgrades, so that a
 * test can look at the host before it connects.
 */
function parseInert (html:string):MdInputElement {
    const template = document.createElement('template')
    template.innerHTML = html
    return template.content.querySelector('md-input')!
}

/**
 * A host the browser renders itself, around `text` as a text node.
 */
function browserRendered (props:Props, text:string):MdInputElement {
    const host = document.createElement('md-input')
    for (const [name, value] of Object.entries(props)) {
        host.setAttribute(name, value === true ? '' : String(value))
    }
    host.append(text)
    mount('').append(host)
    return host
}

function connect (host:MdInputElement) {
    mount('').append(host)
    return parts(host)
}

/** Remove hosts together with the containers they are in. */
function cleanUp (...hosts:MdInputElement[]) {
    hosts.forEach(host => host.parentElement!.remove())
}

const TEXTS = {
    Markdown: '# Hello **world**\n\n- one\n- two\n',
    'markup characters': '<b title="x">bold</b> & \'more\' &amp; <img src=x>'
}

Object.entries(TEXTS).forEach(([name, children]) => {
    test(`children become the default value: ${name}`, t => {
        const host = parseInert(MdInput.render({}, { children }))
        const { editor } = connect(host)
        const own = browserRendered({}, children)

        t.equal(editor.value, children, 'should have the text as its value')
        t.equal(editor.defaultValue, children,
            'should have the text as its default value')
        t.equal(host.querySelector('b, img'), null,
            'should have no element from the text')
        t.equal(editor.value, parts(own).editor.value,
            'should have the value of a host the browser rendered')

        cleanUp(host, own)
    })
})

const PROPS:Props = {
    name: 'body',
    required: true,
    minlength: '2',
    maxlength: '80',
    placeholder: 'Write',
    'aria-label': 'Body',
    'aria-labelledby': 'label',
    'aria-describedby': 'hint',
    spellcheck: 'false',
    'input-id': 'field'
}
const TEXT = 'hello **world**'

/** The names the forwarded attributes have on the editor. */
const EDITOR_NAMES = FORWARDED.map(name => {
    return name === 'input-id' ? 'id' : name
})

test('server markup stays in one piece inside a paragraph', t => {
    const children = 'some **text**'
    const container = mount(`<p>${MdInput.render({}, { children })}</p>`)
    const hosts = container.querySelectorAll('md-input')

    t.equal(hosts.length, 1, 'should have one host')
    t.equal(parts(hosts[0]).editor.value, children, 'should have the text')
    t.equal(container.querySelectorAll('md-toolbar').length, 1,
        'should have one toolbar')

    container.remove()
})

test('server markup keeps its nodes when it connects', t => {
    const host = parseInert(MdInput.render(PROPS, { children: TEXT }))
    const parsed = Array.from(host.childNodes)

    connect(host)

    t.equal(parsed.length, 2, 'should be parsed as two children')
    t.equal(host.childNodes.length, 2, 'should still have two children')
    t.ok(parsed.every((node, i) => node === host.childNodes[i]),
        'should have the nodes the parser made')

    cleanUp(host)
})

test('setup changes nothing in the toolbar of server markup', t => {
    const variants:Props[] = [
        {},
        PROPS,
        { 'input-id': 'field', disabled: true },
        { readonly: true }
    ]

    for (const props of variants) {
        const host = parseInert(MdInput.render(props))
        const { toolbar } = parts(host)
        const observer = new MutationObserver(() => {})
        observer.observe(toolbar, {
            attributes: true,
            childList: true,
            subtree: true
        })

        connect(host)
        const written = observer.takeRecords()
            .map(rec => rec.attributeName ?? rec.type)
        observer.disconnect()

        t.equal(parts(host).toolbar, toolbar, 'should keep the toolbar')
        t.deepEqual(written, [],
            `should write nothing with "${Object.keys(props)}"`)

        cleanUp(host)
    }
})

test('setup writes no attribute on the editor of server markup', t => {
    const host = parseInert(MdInput.render(PROPS, { children: TEXT }))
    const { editor } = parts(host)
    const observer = new MutationObserver(() => {})
    observer.observe(editor, {
        attributes: true,
        attributeFilter: EDITOR_NAMES
    })

    connect(host)
    const written = observer.takeRecords().map(rec => rec.attributeName)
    observer.disconnect()

    t.deepEqual(written, [], 'should write no forwarded attribute')
    host.name = 'changed'
    t.equal(editor.getAttribute('name'), 'changed',
        'should be set up, and forward a change')

    cleanUp(host)
})

test('a button works in upgraded server markup', t => {
    const host = parseInert(MdInput.render({}, { children: 'hello' }))
    const { editor } = connect(host)
    let inputs = 0
    host.addEventListener('input', () => { inputs++ })

    select(editor, 0, 5)
    press(host, 'bold')

    t.equal(inputs, 1, 'should fire one input event')
    t.equal(editor.value, '**hello**', 'should format the selection')

    cleanUp(host)
})

test('server markup upgrades to the state of a browser render', t => {
    const attrsOf = (el:Element) => {
        return EDITOR_NAMES.map(name => [name, el.getAttribute(name)])
    }
    const flags:Props = { disabled: true, readonly: true, autofocus: true }

    for (const props of [PROPS, flags]) {
        const host = parseInert(MdInput.render(props, { children: TEXT }))
        const own = browserRendered(props, TEXT)
        const { editor } = connect(host)
        const { editor: expected } = parts(own)

        t.equal(editor.value, TEXT, 'should have the text as its value')
        t.equal(editor.value, expected.value, 'should have the same value')
        t.equal(editor.defaultValue, expected.defaultValue,
            'should have the same default value')
        t.deepEqual(attrsOf(editor), attrsOf(expected),
            'should have the same forwarded attributes')

        cleanUp(host, own)
    }
})

test('a change to server markup before it connects counts', t => {
    const host = parseInert(MdInput.render({
        ...PROPS,
        disabled: true
    }))
    host.removeAttribute('disabled')
    host.removeAttribute('name')

    const { editor } = connect(host)

    t.equal(editor.hasAttribute('disabled'), false,
        'should have an enabled editor')
    t.equal(editor.hasAttribute('name'), false, 'should have no name')
    t.equal(editor.getAttribute('maxlength'), '80', 'should keep the rest')

    cleanUp(host)
})

/**
 * Add server markup to a connected parent as the parser does when the
 * element is defined early: each element goes in empty, and then gets
 * its children. A task runs before each, for the element's observer.
 */
async function stream (from:Element, to:Element) {
    for (const node of Array.from(from.childNodes)) {
        const copy = document.importNode(node, false)
        to.append(copy)
        await new Promise(resolve => setTimeout(resolve, 0))
        if (copy instanceof Element) await stream(node as Element, copy)
    }
}

test('server markup parsed after the definition is not doubled',
    async t => {
        const template = document.createElement('template')
        // plain, so that the editor's restyling moves no open element
        const children = 'hello world'
        template.innerHTML = MdInput.render(PROPS, { children })
        const container = mount('')
        Object.defineProperty(document, 'readyState', {
            configurable: true,
            value: 'loading'
        })

        await stream(template.content as unknown as Element, container)
        Reflect.deleteProperty(document, 'readyState')
        const host = container.querySelector('md-input')!
        const { toolbar, editor } = parts(host)

        t.equal(host.children.length, 2, 'should have two children')
        t.equal(toolbar.localName, 'md-toolbar',
            'should have the toolbar first')
        t.equal(toolbar.querySelectorAll('button').length, 9,
            'should have nine buttons')
        t.equal(editor.value, children, 'should have the served text')

        select(editor, 0, 5)
        press(host, 'bold')
        t.equal(editor.value, '**hello** world',
            'should format the served editor')

        container.remove()
    })
