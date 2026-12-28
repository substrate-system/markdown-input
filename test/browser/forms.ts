import { test } from '@substrate-system/tapzero'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
// a value import, so that this module defines the element by itself
import '../../src/index.js'
import type { MdInputElement } from '../../src/index.js'
import { MdToolbar } from '../../src/toolbar-define-full.js'
import { mount, parts, select } from './_helpers.js'

interface FormTwinOptions {
    /** Attributes for both elements, as markup. */
    attrs?:string;
    /** The default value of both editors. */
    content?:string;
    /** Attributes of a `<fieldset>` around each element, as markup. */
    fieldset?:string;
}

/**
 * Mount an `<md-input>` in one form and its bare twin in another. A
 * default value is authored in rendered markup, inside the editor. That
 * editor has none of the attributes, so they have to come from the host.
 */
function formTwin (options:FormTwinOptions = {}) {
    const { attrs = '', content = '', fieldset = '' } = options
    const inside = content ?
        `${MdToolbar.render({})}<markdown-area>${content}</markdown-area>` :
        ''
    const container = mount(
        `<form><fieldset ${fieldset}>` +
            `<md-input ${attrs}>${inside}</md-input>` +
        '</fieldset></form>' +
        `<form><fieldset ${fieldset}>` +
            `<markdown-area ${attrs}>${content}</markdown-area>` +
        '</fieldset></form>'
    )
    const [form, bareForm] = container.querySelectorAll('form')
    const host = form.querySelector('md-input')!

    return {
        container,
        form,
        bareForm,
        host,
        editor: parts(host).editor,
        bare: bareForm.querySelector<MarkdownAreaElement>('markdown-area')!
    }
}

/**
 * Type at the end of an editor, as a user edit.
 */
function type (editor:MarkdownAreaElement, text:string) {
    select(editor, editor.value.length, editor.value.length)
    document.execCommand('insertText', false, text)
}

function entries (form:HTMLFormElement) {
    return Array.from(new FormData(form).entries())
}

test('a default value submits like the bare twin', t => {
    const { container, form, bareForm } = formTwin({
        attrs: 'name="body"',
        content: 'some *default* text'
    })

    t.deepEqual(entries(bareForm), [['body', 'some *default* text']],
        'should have a twin that submits its default value')
    t.deepEqual(entries(form), entries(bareForm),
        'should have the entries of the twin')

    container.remove()
})

test('typed text submits like the bare twin', t => {
    const { container, form, bareForm, editor, bare } = formTwin({
        attrs: 'name="body"',
        content: 'some text'
    })

    type(editor, ' and more')
    type(bare, ' and more')

    t.deepEqual(entries(bareForm), [['body', 'some text and more']],
        'should have a twin that submits what was typed')
    t.deepEqual(entries(form), entries(bareForm),
        'should have the entries of the twin')

    container.remove()
})

test('a host with no name submits nothing', t => {
    const { container, form, bareForm, editor, bare } = formTwin({
        content: 'some text'
    })

    type(editor, ' and more')
    type(bare, ' and more')

    t.equal(editor.value, 'some text and more', 'should have a value')
    t.deepEqual(entries(bareForm), [], 'should have a twin with no entry')
    t.deepEqual(entries(form), [], 'should have no entry')

    container.remove()
})

test('a valid form submits once, with the data of the twin', t => {
    const { container, form, bareForm, editor, bare } = formTwin({
        attrs: 'name="body" required'
    })
    const submitted:unknown[] = []
    const bareSubmitted:unknown[] = []
    form.addEventListener('submit', ev => {
        ev.preventDefault()
        submitted.push(entries(form))
    })
    bareForm.addEventListener('submit', ev => {
        ev.preventDefault()
        bareSubmitted.push(entries(bareForm))
    })

    form.requestSubmit()
    t.equal(submitted.length, 0, 'should not submit while it is invalid')

    type(editor, 'typed')
    type(bare, 'typed')
    form.requestSubmit()
    bareForm.requestSubmit()

    t.equal(submitted.length, 1, 'should fire one submit event')
    t.deepEqual(submitted, bareSubmitted,
        'should submit what the twin submits')

    container.remove()
})

/**
 * Two forms that were typed into and then reset.
 */
function resetTwin () {
    const twins = formTwin({
        attrs: 'name="body"',
        content: 'some text'
    })
    const { form, bareForm, editor, bare } = twins

    type(editor, ' and more')
    type(bare, ' and more')
    const typed = editor.value
    form.reset()
    bareForm.reset()

    return { ...twins, typed }
}

test('a reset restores the value of the bare twin', t => {
    const { container, editor, bare, typed } = resetTwin()

    t.equal(typed, 'some text and more', 'should have been typed into')
    t.equal(bare.value, 'some text', 'should have a twin that is reset')
    t.equal(editor.value, bare.value, 'should have the value of the twin')

    container.remove()
})

test('a reset keeps the default value of the bare twin', t => {
    const { container, editor, bare } = resetTwin()

    t.equal(bare.defaultValue, 'some text',
        'should have a twin with its default value')
    t.equal(editor.defaultValue, bare.defaultValue,
        'should have the default value of the twin')

    container.remove()
})

test('the form data after a reset is that of the bare twin', t => {
    const { container, form, bareForm } = resetTwin()

    t.deepEqual(entries(bareForm), [['body', 'some text']],
        'should have a twin that submits its default value')
    t.deepEqual(entries(form), entries(bareForm),
        'should have the entries of the twin')

    container.remove()
})

test('an empty required field is invalid like the bare twin', t => {
    const { container, form, bareForm, editor, bare } = formTwin({
        attrs: 'name="body" required'
    })

    t.equal(bare.validity.valueMissing, true,
        'should have a twin that misses a value')
    t.equal(editor.validity.valueMissing, bare.validity.valueMissing,
        'should miss a value')
    t.equal(editor.checkValidity(), bare.checkValidity(),
        'should have the validity of the twin')
    t.equal(bareForm.checkValidity(), false,
        'should have a twin form that is invalid')
    t.equal(form.checkValidity(), bareForm.checkValidity(),
        'should have the form validity of the twin')

    container.remove()
})

test('text below minlength is too short like the bare twin', t => {
    const { container, editor, bare } = formTwin({
        attrs: 'name="body" minlength="5"'
    })

    type(editor, 'abc')
    type(bare, 'abc')
    t.equal(bare.validity.tooShort, true,
        'should have a twin that is too short')
    t.equal(editor.validity.tooShort, bare.validity.tooShort,
        'should be too short')

    type(editor, 'def')
    type(bare, 'def')
    t.equal(bare.validity.tooShort, false,
        'should have a twin that is long enough')
    t.equal(editor.validity.tooShort, bare.validity.tooShort,
        'should be long enough')

    container.remove()
})

test('maxlength limits typing like the bare twin', t => {
    const { container, editor, bare } = formTwin({
        attrs: 'name="body" maxlength="5"'
    })

    type(editor, 'abc')
    type(bare, 'abc')
    type(editor, 'defgh')
    type(bare, 'defgh')

    t.equal(bare.value, 'abcde', 'should have a twin that is limited')
    t.equal(editor.value, bare.value, 'should have the value of the twin')

    container.remove()
})

test('removing required makes the editor valid again', t => {
    const { container, form, host, editor, bare } = formTwin({
        attrs: 'name="body" required'
    })
    t.equal(editor.checkValidity(), false, 'should start out invalid')

    host.removeAttribute('required')
    bare.removeAttribute('required')

    t.equal(bare.checkValidity(), true, 'should have a twin that is valid')
    t.equal(editor.checkValidity(), bare.checkValidity(),
        'should be valid like the twin')
    t.equal(form.checkValidity(), true, 'should have a valid form')

    container.remove()
})

/**
 * How many of a host's buttons match `:disabled`.
 */
function disabledButtons (host:MdInputElement):number {
    return parts(host).toolbar.querySelectorAll('button:disabled').length
}

test('a disabled fieldset disables the nine buttons', t => {
    const { container, host } = formTwin({ fieldset: 'disabled' })

    t.equal(disabledButtons(host), 9, 'should disable every button')
    t.equal(host.hasAttribute('disabled'), false,
        'should put no attribute on the host')

    container.remove()
})

test('a disabled fieldset disables the editor like the twin', t => {
    const { container, editor, bare } = formTwin({ fieldset: 'disabled' })

    t.equal(bare.matches(':disabled'), true,
        'should have a twin that is disabled')
    t.equal(editor.matches(':disabled'), bare.matches(':disabled'),
        'should be disabled like the twin')

    container.remove()
})

test('a disabled fieldset leaves the field out like the twin', t => {
    const { container, form, bareForm } = formTwin({
        attrs: 'name="body"',
        content: 'some text',
        fieldset: 'disabled'
    })

    t.deepEqual(entries(bareForm), [], 'should have a twin with no entry')
    t.deepEqual(entries(form), entries(bareForm), 'should have no entry')

    container.remove()
})

test('enabling the fieldset enables the element again', t => {
    const { container, form, bareForm, host, editor, bare } = formTwin({
        attrs: 'name="body"',
        content: 'some text',
        fieldset: 'disabled'
    })

    container.querySelectorAll('fieldset').forEach(fieldset => {
        fieldset.disabled = false
    })

    t.equal(disabledButtons(host), 0, 'should enable every button')
    t.equal(bare.matches(':disabled'), false,
        'should have a twin that is enabled')
    t.equal(editor.matches(':disabled'), bare.matches(':disabled'),
        'should enable the editor')

    type(editor, ' and more')
    type(bare, ' and more')
    t.deepEqual(entries(bareForm), [['body', 'some text and more']],
        'should have a twin that takes typing and submits')
    t.deepEqual(entries(form), entries(bareForm),
        'should have the entries of the twin')

    container.remove()
})

/**
 * Mount a labelled `<md-input>` and a labelled bare twin. Two elements
 * in one page cannot share an id, so the twin has its own.
 */
function labelTwin () {
    const container = mount(
        '<label for="body">Body</label>' +
        '<md-input input-id="body"></md-input>' +
        '<label for="bare-body">Body</label>' +
        '<markdown-area id="bare-body"></markdown-area>'
    )
    const [label, bareLabel] = container.querySelectorAll('label')
    const host = container.querySelector('md-input')!

    return {
        container,
        label,
        bareLabel,
        host,
        editor: parts(host).editor,
        bare: container.lastElementChild as MarkdownAreaElement
    }
}

test('a label for input-id labels the editor', t => {
    const { container, label, bareLabel, editor, bare } = labelTwin()

    t.equal(bare.labels.length, 1, 'should have a twin with one label')
    t.equal(bare.labels[0], bareLabel, 'should have a twin with its label')
    t.equal(editor.labels.length, 1, 'should have one label')
    t.equal(editor.labels[0], label, 'should have the label')

    container.remove()
})

test('a click on the label moves focus like the bare twin', t => {
    const { container, label, bareLabel, editor, bare } = labelTwin()

    bareLabel.click()
    const twinFocused = document.activeElement === bare
    bare.blur()
    label.click()

    t.equal(document.activeElement === editor, twinFocused,
        'should focus the editor when the twin gets focus')

    container.remove()
})

test('the label points at the editor, not at the host', t => {
    const { container, label, host, editor } = labelTwin()

    t.equal(host.id, '', 'should have no id on the host')
    t.equal(label.control, editor, 'should label the editor')

    container.remove()
})
