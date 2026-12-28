/**
 * The hydrate build in the browser, on markup that the server build
 * rendered. The page comes first, so the host is there when the package
 * defines the element.
 */
import { test } from '@substrate-system/tapzero'
import {
    bareEditor,
    descendants,
    emptyHost,
    emptyToolbar,
    host,
    pageErrors,
    parsedChildren,
    parsedNodes,
    parsedToolbarNodes,
    serverValue,
    standaloneToolbar
} from './_server-page.js'
import { MdInput, MdToolbar } from '@substrate-system/md-input'
import { isCurrent, key, parts, press, select } from './browser/_helpers.js'

const { toolbar, editor } = parts(host)

// First, because later tests edit the text and so change its nodes.
test('server markup keeps its nodes when it upgrades', t => {
    const children = Array.from(host.childNodes)
    const nodes = new Set(descendants(host))

    t.ok(host instanceof MdInput, 'should be upgraded')
    t.equal(parsedChildren.length, 2, 'should be parsed as two children')
    t.equal(children.length, 2, 'should still have two children')
    t.ok(parsedChildren.every((node, i) => node === children[i]),
        'should have the children the parser made')
    t.ok(parsedNodes.every(node => nodes.has(node)),
        'should have every node the parser made')
})

test('a standalone toolbar keeps its nodes when it upgrades', t => {
    const nodes = descendants(standaloneToolbar)

    t.ok(standaloneToolbar instanceof MdToolbar, 'should be upgraded')
    t.equal(standaloneToolbar.children.length, 9,
        'should have the nine buttons')
    t.equal(nodes.length, parsedToolbarNodes.length,
        'should have no more nodes than the parser made')
    t.ok(parsedToolbarNodes.every((node, i) => node === nodes[i]),
        'should have every node the parser made')
})

test('the editor has the value the server rendered', t => {
    t.equal(editor.value, serverValue, 'should have the value')
    t.equal(editor.defaultValue, serverValue,
        'should have it as the default value')
})

test('the element has no render statics', t => {
    t.ok(!('render' in MdInput), 'should not have render')
    t.ok(!('renderParts' in MdInput), 'should not have renderParts')
})

test('the toolbar is an element with no render statics', t => {
    t.ok(toolbar instanceof MdToolbar, 'should be upgraded')
    t.ok(!('render' in MdToolbar), 'should not have render')
    t.ok(!('renderParts' in MdToolbar), 'should not have renderParts')
})

test('a click on a button formats the selection', t => {
    let inputs = 0
    const count = () => { inputs++ }
    host.addEventListener('input', count)

    editor.value = 'hello'
    select(editor, 0, 5)
    press(host, 'bold')
    host.removeEventListener('input', count)

    t.equal(editor.value, '**hello**', 'should make the text bold')
    t.equal(inputs, 1, 'should fire one input event')
})

test('Right moves focus from the first button to the second', t => {
    const [first, second] = toolbar.querySelectorAll('button')

    first.focus()
    first.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true
    }))

    t.ok(second, 'should have a second button')
    t.equal(document.activeElement, second,
        'should have the second button focused')
})

test('a changed attribute reaches the editor', t => {
    t.equal(editor.getAttribute('name'), 'body',
        'should start with the rendered name')

    host.setAttribute('name', 'changed')
    t.equal(editor.getAttribute('name'), 'changed',
        'should have the new name')
})

test('an empty host is a usage error', t => {
    t.equal(pageErrors.length, 1, 'should report one error')
    t.ok(/MD-INPUT.*missing refs/.test(pageErrors[0]),
        'should name the element and the missing refs')
    t.equal(emptyHost.childNodes.length, 0, 'should leave the host empty')
})

test('a server-rendered host works beside an empty one', t => {
    editor.value = 'hello'
    select(editor, 0, 5)
    press(host, 'italic')

    t.ok(emptyHost.isConnected, 'should have both in the page')
    t.notEqual(editor.value, 'hello', 'should format the selection')
})

test('a standalone toolbar formats the editor that for names', t => {
    let inputs = 0
    const count = () => { inputs++ }
    bareEditor.addEventListener('input', count)

    bareEditor.value = 'hello'
    select(bareEditor, 0, 5)
    standaloneToolbar
        .querySelector<HTMLElement>('[data-command="bold"]')!
        .click()
    bareEditor.removeEventListener('input', count)

    t.equal(bareEditor.value, '**hello**', 'should make the text bold')
    t.equal(inputs, 1, 'should fire one input event')
})

test('Right moves focus in a standalone toolbar', t => {
    const buttons = Array.from(standaloneToolbar.querySelectorAll('button'))

    buttons[0].focus()
    key('ArrowRight')
    isCurrent(t, buttons, 1)
})

test('an empty toolbar stays empty and is no error', t => {
    t.ok(emptyToolbar instanceof MdToolbar, 'should be upgraded')
    t.equal(emptyToolbar.childNodes.length, 0, 'should have no content')
    t.equal(pageErrors.length, 1,
        'should leave only the error of the empty md-input')
    t.ok(/MD-INPUT/.test(pageErrors[0]), 'should be from md-input')
})
