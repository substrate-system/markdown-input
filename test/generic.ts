/**
 * The generic entry on alien-signals. It is a bundle of its own, because
 * the signal engine is global to a page.
 */
import { test } from '@substrate-system/tapzero'
import './_alien-engine.js'
import { MdInput } from '../src/generic.js'
import { MdToolbar } from '../src/toolbar-generic.js'
import { mount, parts, press, select } from './browser/_helpers.js'

test('an empty host renders on another signal engine', t => {
    const container = mount('<md-input></md-input>')
    const host = container.querySelector('md-input')!
    const { toolbar, editor } = parts(host)

    t.ok(host instanceof MdInput, 'should be upgraded')
    t.equal(host.children.length, 2, 'should have two children')
    t.equal(toolbar.localName, 'md-toolbar', 'should have a toolbar')
    t.equal(toolbar.querySelectorAll('button').length, 9,
        'should have nine buttons')
    t.equal(editor.localName, 'markdown-area', 'should have an editor')

    container.remove()
})

test('a forwarded attribute that changes reaches the editor', t => {
    const container = mount('<md-input name="a"></md-input>')
    const host = container.querySelector('md-input')!
    const { editor } = parts(host)

    host.setAttribute('name', 'b')
    host.setAttribute('placeholder', 'Say hi')
    t.equal(editor.getAttribute('name'), 'b', 'should have the change')
    t.equal(editor.getAttribute('placeholder'), 'Say hi',
        'should have the attribute that was added')

    host.removeAttribute('name')
    t.ok(!editor.hasAttribute('name'), 'should lose a removed attribute')
    t.ok(editor.hasAttribute('placeholder'), 'should keep the other')

    container.remove()
})

test('the buttons follow disabled', t => {
    const container = mount('<md-input></md-input>')
    const host = container.querySelector('md-input')!
    const buttons = Array.from(
        parts(host).toolbar.querySelectorAll('button')
    )

    t.equal(buttons.length, 9, 'should have nine buttons')
    t.ok(buttons.every(button => !button.disabled), 'should be enabled')

    host.setAttribute('disabled', '')
    t.ok(buttons.every(button => button.disabled),
        'should be disabled with the host')

    host.removeAttribute('disabled')
    t.ok(buttons.every(button => !button.disabled),
        'should be enabled again')

    container.remove()
})

test('a click on Bold fires one input', t => {
    const container = mount('<md-input>hello</md-input>')
    const host = container.querySelector('md-input')!
    const { editor } = parts(host)
    let inputs = 0
    host.addEventListener('input', () => { inputs++ })

    select(editor, 0, 5)
    press(host, 'bold')

    t.equal(editor.value, '**hello**', 'should make the text bold')
    t.equal(inputs, 1, 'should fire one input event')

    container.remove()
})

test('a standalone toolbar renders and formats its target', t => {
    const container = mount('<md-toolbar for="notes"></md-toolbar>' +
        '<markdown-area id="notes">hello</markdown-area>')
    const toolbar = container.querySelector('md-toolbar')!
    const editor = container.querySelector('markdown-area')!

    t.ok(toolbar instanceof MdToolbar, 'should be upgraded')
    t.equal(toolbar.querySelectorAll('button').length, 9,
        'should have nine buttons')

    select(editor, 0, 5)
    toolbar.querySelector<HTMLElement>('[data-command="bold"]')!.click()
    t.equal(editor.value, '**hello**', 'should make the text bold')

    container.remove()
})
