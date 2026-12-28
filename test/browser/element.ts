import { test, type Test } from '@substrate-system/tapzero'
import { MdInput, type MdInputElement } from '../../src/index.js'
import { MdToolbar } from '../../src/toolbar-define-full.js'
import { mount, parts, twin } from './_helpers.js'

test('the exported class is the registered one', t => {
    t.equal(customElements.get('md-input'), MdInput,
        'md-input should be defined as MdInput')
})

test('a host with a toolbar and an editor upgrades in place', t => {
    const errors:ErrorEvent[] = []
    const onError = (ev:ErrorEvent) => { errors.push(ev) }
    window.addEventListener('error', onError)

    const host = document.createElement('md-input')
    const toolbar = document.createElement('md-toolbar')
    const editor = document.createElement('markdown-area')
    host.append(toolbar, editor)
    document.body.append(host)

    window.removeEventListener('error', onError)

    t.ok(host instanceof MdInput, 'should be an MdInput')
    t.equal(errors.length, 0, 'should connect without an error')
    t.equal(host.childNodes.length, 2, 'should have two children')
    t.equal(host.childNodes[0], toolbar, 'should keep the toolbar node')
    t.equal(host.childNodes[1], editor, 'should keep the editor node')

    host.remove()
})

function hasToolbarAndEditor (t:Test, host:MdInputElement) {
    const { toolbar, editor } = parts(host)
    t.equal(host.childNodes.length, 2, 'should have two children')
    t.equal(toolbar?.localName, 'md-toolbar',
        'should have a toolbar first')
    t.ok(toolbar instanceof MdToolbar, 'should have an upgraded toolbar')
    t.equal(editor?.localName, 'markdown-area',
        'should have an editor second')
    t.equal(editor?.value, '', 'should have an upgraded, empty editor')
}

test('an empty host in parsed markup renders itself', t => {
    const container = mount('<md-input></md-input>')

    hasToolbarAndEditor(t, container.querySelector('md-input')!)

    container.remove()
})

test('an empty host stays in one piece inside a paragraph', t => {
    const container = mount('<p><md-input></md-input></p>')
    const host = container.querySelector('md-input')!

    t.equal(container.children.length, 1, 'should have one paragraph')
    t.equal(host.parentElement, container.firstElementChild,
        'should have the host in it')
    hasToolbarAndEditor(t, host)

    // what the host rendered has to survive the parser as well
    const copy = mount(container.innerHTML)
    t.equal(copy.children.length, 1, 'should parse as one paragraph')
    hasToolbarAndEditor(t, copy.querySelector('p > md-input')!)

    container.remove()
    copy.remove()
})

test('an empty host made with createElement renders itself', t => {
    const host = document.createElement('md-input')
    document.body.append(host)

    hasToolbarAndEditor(t, host)

    host.remove()
})

test('the client build has the render statics', t => {
    t.equal(typeof MdInput.render, 'function', 'should have render')
    t.equal(typeof MdInput.renderParts, 'function',
        'should have renderParts')
})

test('a host and its bare twin both upgrade', t => {
    const { host, editor, bare } = twin({ attrs: { name: 'body' } })

    t.equal(host.getAttribute('name'), 'body',
        'should put the attribute on the host')
    t.equal(bare.getAttribute('name'), 'body',
        'should put the attribute on the twin')
    t.equal(editor.value, '', 'should upgrade the editor of the host')
    t.equal(bare.value, '', 'should upgrade the bare twin')

    host.parentElement!.remove()
})
