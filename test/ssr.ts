/**
 * The server build in Node, where there is no DOM. The element classes
 * are the only imports from the package, as in a page's server code.
 */
import { test } from '@substrate-system/tapzero'
import type { FormatCommand } from '@substrate-system/markdown-area'
import { MdInput } from '../src/server.js'
import {
    buttonHtml,
    COMMANDS as BUILT_IN,
    MdToolbar
} from '../src/toolbar-define-full.js'

const COMMANDS = [
    'heading',
    'bold',
    'italic',
    'quote',
    'code',
    'link',
    'unordered-list',
    'ordered-list',
    'task-list'
]

test('render() returns a host with a toolbar and an editor', t => {
    const html = MdInput.render({})

    t.equal(typeof html, 'string', 'should return a string')
    t.equal(count(html, /<md-input[\s>]/g), 1, 'should have one host')
    t.equal(count(html, /role="toolbar"/g), 1, 'should have one toolbar')
    t.equal(count(html, /<markdown-area[\s>]/g), 1,
        'should have one editor')
})

test('render() writes a named md-toolbar before the editor', t => {
    const { html } = MdInput.renderParts({})
    const toolbar = attrsOf(html, 'md-toolbar')

    t.ok(/^<md-toolbar[\s>]/.test(html), 'should start with the toolbar')
    t.ok(/<\/md-toolbar><markdown-area[\s>]/.test(html),
        'should have the editor right after it')
    t.equal(count(html, /<button\s/g), COMMANDS.length,
        'should have the nine buttons')
    t.equal(toolbar.role, 'toolbar', 'should have the role')
    t.ok(toolbar['aria-label'], 'should have a name')
    t.deepEqual(Object.keys(toolbar).sort(), ['aria-label', 'role'],
        'should have no other attribute')
})

test('render() writes input-id as the for of the toolbar', t => {
    const toolbar = attrsOf(
        MdInput.render({ 'input-id': 'field' }),
        'md-toolbar'
    )

    t.equal(toolbar.for, 'field', 'should have it as for')
    t.equal(toolbar['aria-controls'], 'field',
        'should have it as aria-controls')
})

test('render() disables the toolbar for disabled and readonly', t => {
    for (const name of ['disabled', 'readonly']) {
        const html = MdInput.render({ [name]: true })
        t.ok('disabled' in attrsOf(html, 'md-toolbar'),
            `should have disabled with ${name}`)
        t.equal(count(html, /<button\s[^>]*\sdisabled[\s=>]/g),
            COMMANDS.length, `should disable every button with ${name}`)
    }
})

test('render() writes the nine buttons in order', t => {
    const commands = Array.from(
        MdInput.render({}).matchAll(/data-command="([^"]*)"/g),
        match => match[1]
    )

    t.deepEqual(commands, COMMANDS, 'should have the commands in order')
})

test('render() writes the props on the host and the editor', t => {
    const html = MdInput.render({ name: 'body', required: true })

    for (const tag of ['md-input', 'markdown-area']) {
        const attrs = attrsOf(html, tag)
        t.equal(attrs.name, 'body', `should have the name on ${tag}`)
        t.ok('required' in attrs, `should have required on ${tag}`)
    }
})

test('render() writes input-id as the id of the editor', t => {
    const html = MdInput.render({ 'input-id': 'field' })
    const host = attrsOf(html, 'md-input')
    const editor = attrsOf(html, 'markdown-area')

    t.equal(host['input-id'], 'field', 'should keep its name on the host')
    t.ok(!('id' in host), 'should give the host no id')
    t.equal(editor.id, 'field', 'should be the id of the editor')
    t.ok(!('input-id' in editor), 'should give the editor no input-id')
})

test('render() disables every button when disabled', t => {
    const disabled = (html:string) => {
        return count(html, /<button\s[^>]*\sdisabled[\s=>]/g)
    }

    t.equal(disabled(MdInput.render({ disabled: true })), COMMANDS.length,
        'should have every button disabled')
    t.equal(disabled(MdInput.render({})), 0,
        'should have none disabled without the prop')
})

test('render() leaves out a prop that is false or absent', t => {
    const html = MdInput.render({ required: false, readonly: false })

    t.deepEqual(attrsOf(html, 'md-input'), {},
        'should have no attribute on the host')
    t.deepEqual(attrsOf(html, 'markdown-area'), {},
        'should have no attribute on the editor')
})

test('render() writes attrs on the host only', t => {
    const html = MdInput.render({}, { attrs: { class: 'a', id: 'b' } })

    t.deepEqual(attrsOf(html, 'md-input'), { class: 'a', id: 'b' },
        'should have both on the host')
    t.deepEqual(attrsOf(html, 'markdown-area'), {},
        'should have neither on the editor')
})

test('render() escapes the value of an attribute', t => {
    const html = MdInput.render({}, { attrs: { title: 'a "b" <c' } })

    t.deepEqual(
        attrsOf(html, 'md-input'),
        { title: 'a &quot;b&quot; &lt;c' },
        'should have the quotes and the < escaped'
    )
})

test('renderParts() returns the parts of what render() returns', t => {
    const props = { name: 'body' }
    const options = { children: 'some **text**', attrs: { class: 'a' } }
    const { tag, attrs, html } = MdInput.renderParts(props, options)
    const whole = MdInput.render(props, options)
    const [hostTag] = openingTag(whole, 'md-input')

    t.equal(tag, 'md-input', 'should return the tag name')
    t.equal(attrs.name, 'body', 'should return the prop as an attribute')
    t.equal(attrs.class, 'a', 'should return the other attributes')
    t.ok(html, 'should return the inner HTML')
    t.ok(whole.startsWith(hostTag), 'should start with the host tag')
    t.equal(whole, `${hostTag}${html}</md-input>`,
        'should have exactly the inner HTML in the host tag')
})

test('MdToolbar.render() returns a host with the nine buttons', t => {
    const html = MdToolbar.render({})
    const commands = Array.from(
        html.matchAll(/<button\s[^>]*data-command="([^"]*)"/g),
        match => match[1]
    )

    t.equal(count(html, /<md-toolbar[\s>]/g), 1, 'should have one host')
    t.ok(html.endsWith('</md-toolbar>'), 'should hold everything in it')
    t.deepEqual(commands, COMMANDS, 'should have the commands in order')
    t.deepEqual(attrsOf(html, 'md-toolbar'), {},
        'should have no role, name or other attribute on the host')
})

test('MdToolbar.render() writes for and attrs on the host', t => {
    t.deepEqual(
        attrsOf(MdToolbar.render({ for: 'notes' }), 'md-toolbar'),
        { for: 'notes' },
        'should have for'
    )

    const attrs = { role: 'toolbar', 'aria-label': 'Notes', class: 'a' }
    t.deepEqual(
        attrsOf(MdToolbar.render({ for: 'notes' }, { attrs }), 'md-toolbar'),
        { for: 'notes', ...attrs },
        'should have for and the other attributes'
    )
})

test('COMMANDS lists the built-in buttons in order', t => {
    t.deepEqual(BUILT_IN.map(({ command }) => command), COMMANDS,
        'should have the commands in order')

    const html = MdToolbar.render({})
    BUILT_IN.forEach(({ command, label, icon }) => {
        const [button] = html.match(
            new RegExp(`<button\\s[^>]*data-command="${command}".*?</button>`)
        ) ?? ['']
        t.ok(label && button.includes(`aria-label="${label}"`),
            `should have the label of ${command}`)
        t.ok(icon && button.includes(` d="${icon}"`),
            `should have the icon path of ${command}`)
    })
})

test('buttonHtml() throws on a command with no built-in button', t => {
    ;['underline', '', 'toString'].forEach(command => {
        let error:unknown
        try {
            buttonHtml(command as FormatCommand)
        } catch (err) {
            error = err
        }
        t.ok(error instanceof TypeError,
            `should throw a TypeError for "${command}"`)
    })
})

test('MdToolbar.render() writes children in place of the nine', t => {
    const children = buttonHtml('link') + buttonHtml('bold') +
        '<button type="button">A &amp; B</button>'

    t.equal(MdToolbar.render({}, { children }),
        `<md-toolbar>${children}</md-toolbar>`,
        'should have the children as they are, and nothing else')

    const html = MdToolbar.render({ for: 'notes' }, { children })
    t.deepEqual(attrsOf(html, 'md-toolbar'), { for: 'notes' },
        'should have for on the host')
    t.equal(count(html, /<button\s/g), 3, 'should have three buttons')
})

test('MdToolbar.render() writes the nine for empty children', t => {
    t.equal(
        count(MdToolbar.render({}, { children: '' }), /<button\s/g),
        COMMANDS.length,
        'should have every built-in button'
    )
})

test('MdToolbar.render() writes disabled on the host and buttons', t => {
    const buttons = (html:string) => {
        return Array.from(html.matchAll(/<button\s[^>]*>/g), match => {
            return 'disabled' in attrsOf(match[0], 'button')
        })
    }
    const html = MdToolbar.render({ disabled: true })

    t.ok('disabled' in attrsOf(html, 'md-toolbar'),
        'should have it on the host')
    t.deepEqual(buttons(html), Array<boolean>(9).fill(true),
        'should have it on each of the nine')

    const enabled = MdToolbar.render({ disabled: false })
    t.ok(!('disabled' in attrsOf(enabled, 'md-toolbar')),
        'should not have it on an enabled host')
    t.deepEqual(buttons(enabled), Array<boolean>(9).fill(false),
        'should not have it on the buttons of an enabled one')
})

test('MdToolbar.render() writes children as given when disabled', t => {
    const children = '<button type="button" data-command="bold">B</button>' +
        ' &amp; <button type="button">Mine</button>'
    const html = MdToolbar.render({ disabled: true }, { children })

    t.ok('disabled' in attrsOf(html, 'md-toolbar'),
        'should have it on the host')
    t.equal(
        html.slice(html.indexOf('>') + 1, html.lastIndexOf('</md-toolbar>')),
        children,
        'should have exactly the children in the host'
    )
})

function count (html:string, pattern:RegExp):number {
    return Array.from(html.matchAll(pattern)).length
}

/**
 * The first opening tag of an element, and the attributes in it as they
 * are written.
 */
function openingTag (html:string, tag:string):RegExpMatchArray {
    const match = html.match(
        new RegExp(`<${tag}((?:\\s+[^\\s=>]+(?:="[^"]*")?)*)\\s*>`)
    )
    if (!match) throw new Error(`No <${tag}> in the markup`)
    return match
}

function attrsOf (html:string, tag:string):Record<string, string> {
    const written = openingTag(html, tag)[1]
        .matchAll(/([^\s=]+)(?:="([^"]*)")?/g)
    return Object.fromEntries(
        Array.from(written, ([, name, value = '']) => [name, value])
    )
}
