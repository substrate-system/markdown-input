/**
 * The server build in Node, where there is no DOM. `MdInput` is the
 * only import from the package, as in a page's server code.
 */
import { test } from '@substrate-system/tapzero'
import { MdInput } from '../src/server.js'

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
