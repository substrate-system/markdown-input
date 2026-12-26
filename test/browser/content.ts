import { test, type Test } from '@substrate-system/tapzero'
import type {
    MarkdownAreaElement
} from '@substrate-system/markdown-area'
import { MdInput } from '../../src/index.js'
import { mount, parts, twin } from './_helpers.js'

/**
 * Check an editor against its bare twin. The twin must have a value, so
 * that two empty editors do not count as agreement.
 */
function sameDefault (
    t:Test,
    editor:MarkdownAreaElement,
    bare:MarkdownAreaElement
) {
    t.ok(bare.value, 'the bare twin should have a value')
    t.equal(editor.value, bare.value, 'should have the value of the twin')
    t.equal(editor.defaultValue, bare.defaultValue,
        'should have the default value of the twin')
}

const TEXTS = {
    'plain text': 'hello world',
    'Markdown syntax': '# Title with **bold**, `code` and [a](http://b.c)',
    'several lines': 'one\ntwo\n\n- three\n- four',
    'a newline at the start': '\nhello',
    'two newlines at the start': '\n\nhello',
    'a newline at the end': 'hello\n'
}

Object.entries(TEXTS).forEach(([name, content]) => {
    test(`text between the tags: ${name}`, t => {
        const { host, editor, bare } = twin({ content })

        sameDefault(t, editor, bare)
        t.equal(host.childNodes.length, 2, 'should have two children')
        t.ok(host.children[0].matches('[role="toolbar"]'),
            'should have the toolbar first')
        t.ok(host.children[1].matches('markdown-area'),
            'should have the editor second')

        host.parentElement!.remove()
    })
})

test('children given to render() are the default value', t => {
    const children = '# Hi <b>there</b> & **bold**\n\nbye'
    const container = mount(MdInput.render({}, { children }))
    const { editor } = parts(container.querySelector('md-input')!)

    t.equal(editor.value, children, 'should have the text as its value')
    t.equal(editor.defaultValue, children,
        'should have the text as its default value')

    container.remove()
})

const TEXTAREAS = {
    'one line': '<textarea>hello **world**</textarea>',
    // the parser drops the first newline of a textarea
    'a newline at the start': '<textarea>\n\nhello\nbye</textarea>'
}

Object.entries(TEXTAREAS).forEach(([name, content]) => {
    test(`a fallback textarea: ${name}`, t => {
        const { host, editor, bare } = twin({ content })

        sameDefault(t, editor, bare)
        t.equal(host.querySelector('textarea'), null,
            'should have no textarea left')

        host.parentElement!.remove()
    })
})

const FLAG = '__contentRan'

const MARKUP_AS_TEXT = {
    img: `<img src="data:," onerror="window.${FLAG} = true">`,
    script: `<script>window.${FLAG} = true</script>`
}

const escaped = (text:string) => {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
}

Object.entries(MARKUP_AS_TEXT).forEach(([tag, text]) => {
    const check = async (
        t:Test,
        host:HTMLElement,
        editor:MarkdownAreaElement,
        bare:MarkdownAreaElement
    ) => {
        t.equal(host.querySelector(tag), null, `should have no ${tag}`)
        sameDefault(t, editor, bare)

        await new Promise(resolve => setTimeout(resolve, 100))

        t.equal(host.querySelector(tag), null,
            `should have no ${tag} after a wait`)
        t.ok(!(FLAG in window), 'should not have run the code')

        host.parentElement!.remove()
        Reflect.deleteProperty(window, FLAG)
    }

    test(`entities that spell <${tag}> stay text`, async t => {
        const { host, editor, bare } = twin({ content: escaped(text) })

        await check(t, host, editor, bare)
    })

    test(`a text node that spells <${tag}> stays text`, async t => {
        const container = mount('')
        const host = document.createElement('md-input')
        const bare = document.createElement('markdown-area')
        host.append(text)
        bare.append(text)
        container.append(host, bare)

        await check(t, host, parts(host).editor, bare)
    })
})

test('unsupported children go into the editor as text', t => {
    const errors:string[] = []
    const onError = (ev:ErrorEvent) => errors.push(ev.message)
    window.addEventListener('error', onError)

    const { host, editor, bare } = twin({
        content: 'before <input value="x"><u>inline</u> after'
    })

    window.removeEventListener('error', onError)

    sameDefault(t, editor, bare)
    t.equal(host.childNodes.length, 2, 'should have two children')
    t.ok(host.children[0].matches('[role="toolbar"]'),
        'should have the toolbar first')
    t.ok(host.children[1].matches('markdown-area'),
        'should have the editor second')
    t.equal(host.querySelector('input, u'), null,
        'should have none of the authored elements')
    t.deepEqual(errors, [], 'should cause no error')

    host.parentElement!.remove()
})

// A bare `<markdown-area>` keeps the whitespace as its default value.
// microtags takes such a host for an empty one and drops it. This
// difference from the bare twin is accepted, so there is no twin here.
test('a host with only whitespace renders as an empty one', t => {
    const container = mount('<md-input>  \n\n    \n</md-input>')
    const host = container.querySelector('md-input')!
    const { toolbar, editor } = parts(host)

    t.equal(host.childNodes.length, 2, 'should have two children')
    t.ok(toolbar.matches('[role="toolbar"]'),
        'should have the toolbar first')
    t.ok(editor.matches('markdown-area'), 'should have the editor second')
    t.equal(editor.value, '', 'should have an empty value')
    t.equal(editor.defaultValue, '', 'should have an empty default value')

    container.remove()
})
