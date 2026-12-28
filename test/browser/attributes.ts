import { test } from '@substrate-system/tapzero'
import { MdInput, type MdInputElement } from '../../src/index.js'
import { mount, parts, press, twin } from './_helpers.js'

const FORM_ATTRS = {
    name: 'body',
    required: '',
    minlength: '2',
    maxlength: '40',
    disabled: '',
    readonly: '',
    placeholder: 'Say "hi" & <wave>'
}

const BOOLEANS = ['required', 'disabled', 'readonly']

/**
 * The named attributes an element has, with their values.
 */
function pick (el:Element, names:string[]):Record<string, string> {
    return Object.fromEntries(names.flatMap(name => {
        const value = el.getAttribute(name)
        return value === null ? [] : [[name, value]]
    }))
}

test('the form attributes are on the editor at render', t => {
    const { host, editor } = twin({ attrs: FORM_ATTRS })

    t.deepEqual(pick(editor, Object.keys(FORM_ATTRS)), FORM_ATTRS,
        'should have the values of the host')

    host.parentElement!.remove()
})

BOOLEANS.forEach(name => {
    test(`${name} alone is on the editor at render`, t => {
        const { host, editor } = twin({ attrs: { [name]: '' } })

        t.deepEqual(pick(editor, Object.keys(FORM_ATTRS)), { [name]: '' },
            'should have no other form attribute')

        host.parentElement!.remove()
    })
})

test('a host with no attributes renders an editor with none', t => {
    const { host, editor } = twin()

    t.deepEqual(pick(editor, Object.keys(FORM_ATTRS)), {},
        'should have no form attribute')

    host.parentElement!.remove()
})

test('an empty string is forwarded', t => {
    const { host, editor } = twin({ attrs: { placeholder: '' } })

    t.equal(editor.getAttribute('placeholder'), '',
        'should have an empty placeholder')

    host.parentElement!.remove()
})

test('the aria attributes are on the editor at render', t => {
    const attrs = {
        'aria-label': 'Comment',
        'aria-labelledby': 'title subtitle',
        'aria-describedby': 'hint'
    }
    const { host, editor } = twin({ attrs })

    t.deepEqual(pick(editor, Object.keys(attrs)), attrs,
        'should have the values of the host')

    host.parentElement!.remove()
})

test('spellcheck="false" is on the editor at render', t => {
    const { host, editor } = twin({ attrs: { spellcheck: 'false' } })

    t.equal(editor.getAttribute('spellcheck'), 'false',
        'should have the value of the host')

    host.parentElement!.remove()
})

test('autofocus is on the editor when it is on the host', t => {
    const { host, editor } = twin({ attrs: { autofocus: '' } })
    const without = twin()

    t.ok(editor.hasAttribute('autofocus'), 'should have autofocus')
    t.equal(without.editor.hasAttribute('autofocus'), false,
        'should not have autofocus without it on the host')

    host.parentElement!.remove()
    without.host.parentElement!.remove()
})

test('input-id is the id of the editor', t => {
    const { host, editor } = twin({ attrs: { 'input-id': 'body' } })

    t.equal(editor.id, 'body', 'should have the id')
    t.equal(editor.hasAttribute('input-id'), false,
        'should not have an input-id attribute')

    host.parentElement!.remove()
})

test('the id of the host stays on the host', t => {
    const container = mount('<md-input id="mine"></md-input>')
    const host = container.querySelector('md-input')!

    t.equal(parts(host).editor.hasAttribute('id'), false,
        'should render an editor with no id')
    t.equal(host.id, 'mine', 'should keep the id of the host')

    container.remove()
})

// The thirteen, written out here so that a name missing from the source
// fails a test. Each has two values; a boolean one is only there or not.
const CHANGES:Record<string, [string, string]> = {
    name: ['one', 'two'],
    required: ['', ''],
    minlength: ['2', '3'],
    maxlength: ['40', '50'],
    disabled: ['', ''],
    readonly: ['', ''],
    placeholder: ['one', ''],
    'aria-label': ['one', 'two'],
    'aria-labelledby': ['one', 'two'],
    'aria-describedby': ['one', 'two'],
    spellcheck: ['false', 'true'],
    autofocus: ['', ''],
    'input-id': ['one', 'two']
}

Object.entries(CHANGES).forEach(([name, [first, second]]) => {
    test(`a change of ${name} reaches the editor at once`, t => {
        const { host, editor } = twin()
        const target = name === 'input-id' ? 'id' : name

        host.setAttribute(name, first)
        t.equal(editor.getAttribute(target), first, 'should set it')
        host.setAttribute(name, second)
        t.equal(editor.getAttribute(target), second, 'should change it')
        host.removeAttribute(name)
        t.equal(editor.hasAttribute(target), false, 'should remove it')

        host.parentElement!.remove()
    })

    test(`${name} from the first render can be removed`, t => {
        const { host, editor } = twin({ attrs: { [name]: first } })
        const target = name === 'input-id' ? 'id' : name

        t.ok(editor.hasAttribute(target), 'should start with it')
        host.removeAttribute(name)
        t.equal(editor.hasAttribute(target), false, 'should remove it')

        host.parentElement!.remove()
    })
})

test('a property set on the host reaches the editor', t => {
    const { host, editor } = twin()

    host.name = 'x'
    host.disabled = true
    host.spellcheck = false
    host['input-id'] = 'body'
    t.deepEqual(
        pick(editor, ['name', 'disabled', 'spellcheck', 'id']),
        { name: 'x', disabled: '', spellcheck: 'false', id: 'body' },
        'should write each one'
    )

    host.name = null
    host.disabled = false
    t.equal(editor.hasAttribute('name'), false, 'should remove the name')
    t.equal(editor.hasAttribute('disabled'), false,
        'should remove disabled')

    host.parentElement!.remove()
})

test('a change on a detached host counts when it reconnects', async t => {
    const { host, editor } = twin({
        attrs: { name: 'one', placeholder: 'one', required: '' }
    })
    const container = host.parentElement!

    host.remove()
    // microtags releases a removed host in a microtask
    await Promise.resolve()
    host.removeAttribute('name')
    host.setAttribute('placeholder', 'two')
    container.append(host)

    t.equal(parts(host).editor, editor, 'should keep the editor')
    t.deepEqual(pick(editor, Object.keys(FORM_ATTRS)),
        { placeholder: 'two', required: '' },
        'should have the attributes of the host')

    container.remove()
})

/**
 * A host in the shape the server renders, not connected yet, so that a
 * test can watch or change the editor before setup.
 */
function serverShaped (
    attrs:Record<string, string>,
    editorAttrs:Record<string, string>
) {
    const host = document.createElement('md-input')
    const toolbar = document.createElement('md-toolbar')
    const editor = document.createElement('markdown-area')
    Object.entries(attrs).forEach(([name, value]) => {
        host.setAttribute(name, value)
    })
    Object.entries(editorAttrs).forEach(([name, value]) => {
        editor.setAttribute(name, value)
    })
    host.append(toolbar, editor)

    return { host, editor }
}

test('setup writes nothing when the editor already agrees', t => {
    const attrs = Object.fromEntries(
        Object.entries(CHANGES).map(([name, [value]]) => [name, value])
    )
    const { 'input-id': id, ...rest } = attrs
    const { host, editor } = serverShaped(attrs, { ...rest, id })
    const observer = new MutationObserver(() => {})
    observer.observe(editor, {
        attributes: true,
        attributeFilter: [...Object.keys(rest), 'id']
    })

    document.body.append(host)
    const written = observer.takeRecords().map(rec => rec.attributeName)
    observer.disconnect()

    t.equal(parts(host).editor, editor, 'should keep the editor')
    t.deepEqual(written, [], 'should write no forwarded attribute')
    host.name = 'changed'
    t.equal(editor.getAttribute('name'), 'changed',
        'should be set up, and forward a change')

    host.remove()
})

test('setup writes what the editor lacks and removes nothing', t => {
    const own = { placeholder: 'own', id: 'own', 'data-x': 'own' }
    const { host, editor } = serverShaped({ name: 'body' }, own)
    const names = ['name', ...Object.keys(own)]

    document.body.append(host)
    t.deepEqual(pick(editor, names), { name: 'body', ...own },
        'should have its own attributes and those of the host')

    host.name = 'other'
    t.deepEqual(pick(editor, names), { name: 'other', ...own },
        'should keep its own when another attribute changes')

    host.remove()
})

test('a property set before the host connects counts', t => {
    const host = document.createElement('md-input')
    host.name = 'body'
    host.disabled = true
    host['input-id'] = 'field'
    document.body.append(host)

    t.deepEqual(
        pick(parts(host).editor, ['name', 'disabled', 'id']),
        { name: 'body', disabled: '', id: 'field' },
        'should render an editor with each one'
    )

    host.remove()
})

test('a property set before the element is upgraded counts', t => {
    // an element of a document with no registry is not upgraded until
    // it is adopted and connected
    const inert = document.implementation.createHTMLDocument()
    const host = inert.createElement('md-input')
    t.equal('name' in host, false,
        'should start with a plain element')
    Object.assign(host, {
        name: 'body',
        disabled: true,
        'input-id': 'field'
    })
    document.body.append(host)

    t.deepEqual(
        pick(parts(host).editor, ['name', 'disabled', 'id']),
        { name: 'body', disabled: '', id: 'field' },
        'should render an editor with each one'
    )

    host.remove()
})

test('class, id, style, lang and dir stay on the host', t => {
    const attrs = {
        class: 'one',
        id: 'one',
        style: 'margin: 0',
        lang: 'fr',
        dir: 'rtl'
    }
    const names = Object.keys(attrs)
    const container = mount('<md-input class="one" id="one"' +
        ' style="margin: 0" lang="fr" dir="rtl"></md-input>')
    const host = container.querySelector('md-input')!
    const { editor } = parts(host)

    t.deepEqual(pick(editor, names), {},
        'should render an editor with none of them')
    t.deepEqual(pick(host, names), attrs, 'should keep them on the host')

    host.className = 'two'
    host.id = 'two'
    host.setAttribute('style', 'margin: 1px')
    host.lang = 'de'
    host.dir = 'ltr'
    t.deepEqual(pick(editor, names), {},
        'should change nothing on the editor')

    container.remove()
})

test('the first markup has the forwarded attributes', t => {
    const template = document.createElement('template')
    template.innerHTML = MdInput.render({
        name: 'body',
        required: true,
        disabled: false,
        placeholder: FORM_ATTRS.placeholder,
        'input-id': 'field'
    })
    const editor = template.content.querySelector('markdown-area')!

    t.deepEqual(pick(editor, [...Object.keys(FORM_ATTRS), 'id']), {
        name: 'body',
        required: '',
        placeholder: FORM_ATTRS.placeholder,
        id: 'field'
    }, 'should have those that are set')
})

function disabledCount (host:MdInputElement):number {
    return parts(host).toolbar.querySelectorAll('button:disabled').length
}

;['disabled', 'readonly'].forEach(name => {
    test(`the buttons are disabled while the host has ${name}`, t => {
        const { host } = twin({ attrs: { [name]: '' } })
        t.equal(disabledCount(host), 9, 'should render nine disabled')

        host.removeAttribute(name)
        t.equal(disabledCount(host), 0, 'should enable them')
        host.setAttribute(name, '')
        t.equal(disabledCount(host), 9, 'should disable them again')

        host.parentElement!.remove()
    })
})

test('the buttons are enabled when neither attribute is left', t => {
    const { host } = twin({ attrs: { disabled: '', readonly: '' } })

    host.removeAttribute('disabled')
    t.equal(disabledCount(host), 9, 'should stay disabled by readonly')
    host.setAttribute('disabled', '')
    host.removeAttribute('readonly')
    t.equal(disabledCount(host), 9, 'should stay disabled by disabled')
    host.removeAttribute('disabled')
    t.equal(disabledCount(host), 0, 'should be enabled')

    host.parentElement!.remove()
})

test('a click on a disabled button does nothing', t => {
    const { host, editor } = twin()
    let inputs = 0
    editor.value = 'some plain words'
    host.addEventListener('input', () => { inputs++ })

    ;['disabled', 'readonly'].forEach(name => {
        host.setAttribute(name, '')
        press(host, 'heading')
        t.equal(inputs, 0, `should fire no input event with ${name}`)
        t.equal(editor.value, 'some plain words', 'should keep the value')
        host.removeAttribute(name)
    })
    press(host, 'heading')
    t.equal(inputs, 1, 'should fire one when enabled')

    host.parentElement!.remove()
})

test('the toolbar controls the editor when input-id is set', t => {
    const { host } = twin({ attrs: { 'input-id': 'body' } })
    const { toolbar } = parts(host)

    t.equal(toolbar.getAttribute('aria-controls'), 'body',
        'should have the id at render')
    host.removeAttribute('input-id')
    t.equal(toolbar.hasAttribute('aria-controls'), false,
        'should lose it with input-id')
    host.setAttribute('input-id', 'other')
    t.equal(toolbar.getAttribute('aria-controls'), 'other',
        'should have the new id')

    host.parentElement!.remove()
})

test('no id is generated', t => {
    const { host } = twin()

    t.equal(parts(host).toolbar.hasAttribute('aria-controls'), false,
        'should have no aria-controls')
    t.equal(host.querySelectorAll('[id]').length, 0,
        'should have no element with an id')

    host.setAttribute('input-id', 'body')
    t.deepEqual(
        Array.from(host.querySelectorAll('[id]')).map(el => el.id),
        ['body'],
        'should have only the id that was asked for'
    )

    host.parentElement!.remove()
})

test('the first markup has the state of the toolbar', t => {
    const id = 'a"b&c<d'
    const doc = new DOMParser().parseFromString(
        MdInput.render({ 'input-id': id }),
        'application/xml'
    )

    t.equal(doc.querySelectorAll('parsererror').length, 0,
        'should be well-formed')
    t.equal(doc.querySelector('md-toolbar')!.getAttribute('for'), id,
        'should have the id')

    const template = document.createElement('template')
    template.innerHTML = MdInput.render({
        readonly: true,
        'input-id': id
    })
    const toolbar = template.content.querySelector('md-toolbar')!
    t.deepEqual(
        pick(toolbar, ['for', 'aria-controls', 'disabled']),
        { for: id, 'aria-controls': id, disabled: '' },
        'should render the id and be disabled'
    )
    t.equal(toolbar.querySelectorAll('button[disabled]').length, 9,
        'should render nine disabled buttons')
})

test('input-id is the for of the toolbar', t => {
    const { host } = twin({ attrs: { 'input-id': 'body' } })
    const { toolbar } = parts(host)
    const names = ['for', 'aria-controls']

    t.deepEqual(pick(toolbar, names),
        { for: 'body', 'aria-controls': 'body' },
        'should have the id at render')
    host['input-id'] = 'other'
    t.deepEqual(pick(toolbar, names),
        { for: 'other', 'aria-controls': 'other' },
        'should have the new id')
    host.removeAttribute('input-id')
    t.deepEqual(pick(toolbar, names), {}, 'should lose both with it')

    host.parentElement!.remove()
})

test('the toolbar is disabled while the host cannot be edited', t => {
    const { host } = twin()
    const { toolbar } = parts(host)
    const isDisabled = () => toolbar.hasAttribute('disabled')

    t.equal(isDisabled(), false, 'should start enabled')
    host.setAttribute('disabled', '')
    t.equal(isDisabled(), true, 'should follow disabled')
    host.setAttribute('readonly', '')
    host.removeAttribute('disabled')
    t.equal(isDisabled(), true, 'should follow readonly')
    host.removeAttribute('readonly')
    t.equal(isDisabled(), false, 'should be enabled with neither')

    host.parentElement!.remove()
})
