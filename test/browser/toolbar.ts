import { test } from '@substrate-system/tapzero'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import { MdInput } from '../../src/index.js'
import { COMMANDS } from '../../src/toolbar-buttons.js'
import {
    isCurrent,
    key,
    mount,
    parts,
    press,
    select,
    twin
} from './_helpers.js'

function mountHost () {
    const container = mount('<md-input></md-input>')
    const host = container.querySelector('md-input')!
    return { container, ...parts(host) }
}

test('the toolbar holds the nine command buttons in order', t => {
    const { container, toolbar } = mountHost()
    const buttons = Array.from(toolbar.querySelectorAll('button'))

    t.deepEqual(buttons.map(button => button.dataset.command), [
        'heading',
        'bold',
        'italic',
        'quote',
        'code',
        'link',
        'unordered-list',
        'ordered-list',
        'task-list'
    ], 'should have the commands in order')
    t.equal(toolbar.children.length, buttons.length,
        'should hold nothing but buttons')
    t.ok(buttons.every(button => {
        return button.getAttribute('type') === 'button'
    }), 'should not submit a form')

    container.remove()
})

test('the toolbar and its buttons are named', t => {
    const { container, toolbar } = mountHost()
    const buttons = Array.from(toolbar.querySelectorAll('button'))

    t.ok(toolbar.getAttribute('aria-label'), 'should name the toolbar')
    t.equal(buttons.length, 9, 'should have nine buttons')
    buttons.forEach(button => {
        const label = button.getAttribute('aria-label')
        t.ok(label, `should name ${button.dataset.command}`)
        t.equal(button.title, label, 'should repeat the name as title')
    })

    container.remove()
})

test('each button holds one hidden icon', t => {
    const { container, toolbar } = mountHost()

    toolbar.querySelectorAll('button').forEach(button => {
        const command = button.dataset.command
        t.equal(button.childNodes.length, 1,
            `${command} should have one child`)
        t.equal(button.firstElementChild?.localName, 'svg',
            `${command} should have an svg icon`)
        t.equal(
            button.firstElementChild?.getAttribute('aria-hidden'),
            'true',
            `${command} should hide its icon`
        )
    })
    t.equal(toolbar.querySelectorAll('[style]').length, 0,
        'should have no style attribute')

    container.remove()
})

test('the toolbar markup is well-formed XML', t => {
    const doc = new DOMParser().parseFromString(
        '<html xmlns="http://www.w3.org/1999/xhtml"><body>' +
            MdInput.renderParts({}).html + '</body></html>',
        'application/xhtml+xml'
    )

    t.equal(doc.getElementsByTagNameNS('*', 'parsererror').length, 0,
        'should parse')

    const buttons = Array.from(doc.querySelectorAll('button'))
    t.equal(buttons.length, 9, 'should keep the nine buttons')
    t.ok(buttons.every(button => {
        return button.firstElementChild?.namespaceURI ===
            'http://www.w3.org/2000/svg'
    }), 'should have icons in the SVG namespace')
})

const TEXT = 'some plain words'

COMMANDS.forEach(({ command }) => {
    test(`a click on ${command} formats like the bare twin`, t => {
        const { host, editor, bare } = twin()
        const inputs:(EventTarget|null)[] = []
        host.addEventListener('input', ev => { inputs.push(ev.target) })

        editor.value = TEXT
        select(editor, 5, 10)
        press(host, command)

        bare.value = TEXT
        select(bare, 5, 10)
        bare.format(command)

        t.notEqual(bare.value, TEXT, 'should have a twin that is formatted')
        t.equal(editor.value, bare.value,
            'should have the value of the twin')
        t.equal(editor.selectionStart, bare.selectionStart,
            'should have the selection start of the twin')
        t.equal(editor.selectionEnd, bare.selectionEnd,
            'should have the selection end of the twin')
        t.equal(inputs.length, 1, 'should fire one input event')
        t.equal(inputs[0], editor, 'should fire it on the editor')

        host.parentElement!.remove()
    })
})

/**
 * The page's uncaught errors, which `test/index.html` collects.
 */
const { pageErrors } = window as unknown as { pageErrors:unknown[] }

test('a command that throws runs once in a host with input-id', t => {
    const { host } = twin({ attrs: { 'input-id': 'throwing' } })
    const button = parts(host).toolbar.querySelector('button')!
    const errorsBefore = pageErrors.length

    button.dataset.command = 'no-such-command'
    button.click()

    const errors = pageErrors.slice(errorsBefore)
    t.equal(errors.length, 1, 'should report one error')
    t.ok(errors[0] instanceof TypeError, 'should be the error of format()')

    host.parentElement!.remove()
})

test('a click between two buttons does nothing', t => {
    const { host, editor } = twin()
    const errors:ErrorEvent[] = []
    const onError = (ev:ErrorEvent) => { errors.push(ev) }
    let inputs = 0
    host.addEventListener('input', () => { inputs++ })
    editor.value = 'some plain words'
    select(editor, 5, 10)

    window.addEventListener('error', onError)
    parts(host).toolbar.click()
    window.removeEventListener('error', onError)

    t.equal(errors.length, 0, 'should not throw')
    t.equal(editor.value, 'some plain words', 'should keep the value')
    t.equal(editor.selectionStart, 5, 'should keep the selection start')
    t.equal(editor.selectionEnd, 10, 'should keep the selection end')
    t.equal(inputs, 0, 'should fire no input event')

    host.parentElement!.remove()
})

function stateOf (editor:MarkdownAreaElement) {
    return {
        value: editor.value,
        start: editor.selectionStart,
        end: editor.selectionEnd
    }
}

/**
 * Send the editor's undo key, or its redo key with `shiftKey`.
 */
function undoKey (editor:MarkdownAreaElement, shiftKey = false) {
    editor.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        shiftKey,
        bubbles: true,
        cancelable: true
    }))
}

test('undo and redo after a click match the bare twin', t => {
    const { host, editor, bare } = twin()

    editor.value = TEXT
    select(editor, 5, 10)
    press(host, 'bold')
    undoKey(editor)
    const undone = stateOf(editor)
    undoKey(editor, true)
    const redone = stateOf(editor)

    bare.value = TEXT
    select(bare, 5, 10)
    bare.format('bold')
    const formatted = bare.value
    undoKey(bare)
    t.equal(bare.value, TEXT, 'should have a twin that is undone')
    t.deepEqual(undone, stateOf(bare),
        'should have the state of the twin after one undo')
    undoKey(bare, true)
    t.equal(bare.value, formatted, 'should have a twin that is redone')
    t.deepEqual(redone, stateOf(bare),
        'should have the state of the twin after a redo')

    host.parentElement!.remove()
})

test('two clicks are two undo steps', t => {
    const { host, editor, bare } = twin()

    editor.value = TEXT
    select(editor, 5, 10)
    press(host, 'bold')
    press(host, 'quote')
    undoKey(editor)
    const undoneOnce = stateOf(editor)
    undoKey(editor)

    bare.value = TEXT
    select(bare, 5, 10)
    bare.format('bold')
    bare.format('quote')
    undoKey(bare)
    t.notEqual(bare.value, TEXT, 'should have a twin with a step left')
    t.deepEqual(undoneOnce, stateOf(bare),
        'should have the state of the twin after one undo')
    undoKey(bare)

    t.equal(editor.value, TEXT, 'should be back at the starting value')
    t.equal(bare.value, TEXT, 'should have a twin that is back too')
    t.deepEqual(stateOf(editor), stateOf(bare),
        'should have the state of the twin after two undos')

    host.parentElement!.remove()
})

test('a focused button formats the selection the editor kept', t => {
    const { host, editor, bare } = twin()
    const button = parts(host).toolbar
        .querySelector<HTMLElement>('[data-command="italic"]')!

    editor.value = TEXT
    select(editor, 5, 10)
    button.focus()
    t.equal(document.activeElement, button, 'should focus the button')
    button.click()

    t.equal(document.activeElement, editor,
        'should give focus back to the editor')
    const clicked = stateOf(editor)

    bare.value = TEXT
    select(bare, 5, 10)
    bare.format('italic')

    t.notEqual(bare.value, TEXT, 'should have a twin that is formatted')
    t.deepEqual(clicked, stateOf(bare),
        'should have the value and selection of the twin')

    host.parentElement!.remove()
})

function toolbarButtons (root:ParentNode):HTMLButtonElement[] {
    return Array.from(root.querySelectorAll<HTMLButtonElement>(
        'md-toolbar button'
    ))
}

function tabindexes (root:ParentNode) {
    return toolbarButtons(root).map(el => el.getAttribute('tabindex'))
}

const FIRST_IS_TAB_STOP = ['0', ...Array<string>(8).fill('-1')]

test('only the first button is in the tab order', t => {
    const { container } = mountHost()

    t.deepEqual(tabindexes(container), FIRST_IS_TAB_STOP,
        'should have one tab stop')

    container.remove()
})

test('setup keeps the tab stop of rendered markup', t => {
    const html = MdInput.render({})
    const template = document.createElement('template')
    template.innerHTML = html
    const container = mount(html)

    t.deepEqual(tabindexes(template.content), FIRST_IS_TAB_STOP,
        'should render one tab stop')
    t.deepEqual(tabindexes(container), FIRST_IS_TAB_STOP,
        'should have the same tab stop after setup')

    container.remove()
})

test('Left and Right move between the buttons', t => {
    const { container } = mountHost()
    const buttons = toolbarButtons(container)
    const last = buttons.length - 1
    buttons[0].focus()

    for (let i = 1; i <= last; i++) {
        t.ok(key('ArrowRight'), 'should handle Right')
        isCurrent(t, buttons, i)
    }
    key('ArrowRight')
    isCurrent(t, buttons, last)

    for (let i = last - 1; i >= 0; i--) {
        t.ok(key('ArrowLeft'), 'should handle Left')
        isCurrent(t, buttons, i)
    }
    key('ArrowLeft')
    isCurrent(t, buttons, 0)

    container.remove()
})

test('a button that gets focus another way is the tab stop', t => {
    const { container } = mountHost()
    const buttons = toolbarButtons(container)

    buttons[4].focus()
    isCurrent(t, buttons, 4)
    key('ArrowRight')
    isCurrent(t, buttons, 5)

    container.remove()
})

test('the toolbar leaves other keys alone', t => {
    const { container } = mountHost()
    const buttons = toolbarButtons(container)
    buttons[4].focus()

    ;['ArrowUp', 'ArrowDown', 'Tab', 'Enter', ' ', 'a'].forEach(name => {
        t.equal(key(name), false, `should not handle "${name}"`)
    })
    // browser shortcuts, such as Alt+Left for Back
    ;(['altKey', 'ctrlKey', 'metaKey'] as const).forEach(modifier => {
        t.equal(key('ArrowLeft', { [modifier]: true }), false,
            `should not handle Left with ${modifier}`)
    })
    isCurrent(t, buttons, 4)

    container.remove()
})

test('Home and End go to the first and last button', t => {
    const { container } = mountHost()
    const buttons = toolbarButtons(container)
    const last = buttons.length - 1

    buttons.forEach(button => {
        button.focus()
        t.ok(key('Home'), 'should handle Home')
        isCurrent(t, buttons, 0)

        button.focus()
        t.ok(key('End'), 'should handle End')
        isCurrent(t, buttons, last)
    })

    container.remove()
})

/**
 * An `<md-input>` with a word selected, and a count of its `input`
 * events.
 */
function selectedHost (attrs:Record<string, string> = {}) {
    const { host, editor, bare } = twin({ attrs })
    const container = host.parentElement!
    const seen = { inputs: 0 }
    host.addEventListener('input', () => { seen.inputs++ })
    editor.value = TEXT
    select(editor, 5, 10)
    return { host, editor, bare, container, seen }
}

test('a click formats once when the toolbar has a for', t => {
    const { host, editor, bare, container, seen } =
        selectedHost({ 'input-id': 'once' })
    // the bare twin has the same id, and `for` finds the first
    t.equal(document.getElementById('once'), editor,
        'should have a for that names the editor')

    press(host, 'bold')
    const clicked = stateOf(editor)
    undoKey(editor)

    bare.value = TEXT
    select(bare, 5, 10)
    bare.format('bold')
    t.notEqual(bare.value, TEXT, 'should have a twin that is formatted')
    t.deepEqual(clicked, stateOf(bare), 'should have the state of the twin')
    t.equal(seen.inputs, 2, 'should fire one input, and one for the undo')
    t.equal(editor.value, TEXT, 'should be one undo step')

    container.remove()
})

test('a click fires one md-toolbar:format event', t => {
    const { host, container } = selectedHost()
    const events:{
        target:EventTarget|null;
        command:string;
        defaultPrevented:boolean;
    }[] = []
    container.addEventListener('md-toolbar:format', ev => {
        const { target, detail, defaultPrevented } =
            ev as HTMLElementEventMap['md-toolbar:format']
        events.push({ target, command: detail.command, defaultPrevented })
    })

    press(host, 'bold')

    t.equal(events.length, 1, 'should fire one event')
    t.equal(events[0].target, parts(host).toolbar,
        'should fire it on the toolbar')
    t.equal(events[0].command, 'bold', 'should name the command')
    t.equal(events[0].defaultPrevented, true,
        'should be handled when it is above the host')

    container.remove()
})

;[
    { where: 'on the toolbar', capture: false },
    { where: 'above the toolbar, capturing', capture: true }
].forEach(({ where, capture }) => {
    test(`a listener ${where} can cancel a command`, t => {
        const { host, editor, container, seen } =
            selectedHost({ 'input-id': 'cancelled' })
        const listening = capture ? container : parts(host).toolbar
        const cancel = (ev:Event) => { ev.preventDefault() }

        listening.addEventListener('md-toolbar:format', cancel, capture)
        press(host, 'bold')
        t.equal(editor.value, TEXT, 'should keep the value')
        t.equal(seen.inputs, 0, 'should fire no input')

        listening.removeEventListener('md-toolbar:format', cancel, capture)
        press(host, 'bold')
        t.notEqual(editor.value, TEXT, 'should format without the listener')
        t.equal(seen.inputs, 1, 'should fire one input')

        container.remove()
    })
})

test('a format event from another element formats nothing', t => {
    const { host, editor, container, seen } = selectedHost()
    const format = () => new CustomEvent('md-toolbar:format', {
        bubbles: true,
        cancelable: true,
        detail: { command: 'bold' }
    })
    const other = document.createElement('md-toolbar')
    host.append(other)

    const button = parts(host).toolbar.querySelector('button')!
    for (const from of [host, editor, button, other]) {
        const isLeftAlone = from.dispatchEvent(format())
        t.ok(isLeftAlone, `should leave one from ${from.localName} alone`)
    }
    other.querySelector<HTMLElement>('[data-command="bold"]')!.click()

    t.equal(editor.value, TEXT, 'should keep the value')
    t.equal(seen.inputs, 0, 'should fire no input')

    container.remove()
})

test('the toolbar formats the editor that the host has now', t => {
    const { host, editor: old, container } = selectedHost()
    const toolbar = document.createElement('md-toolbar')
    const editor = document.createElement('markdown-area')
    host.replaceChildren(toolbar, editor)
    editor.value = TEXT
    select(editor, 5, 10)

    press(host, 'bold')

    t.notEqual(editor.value, TEXT, 'should format the new editor')
    t.equal(old.value, TEXT, 'should leave the old one alone')

    container.remove()
})
