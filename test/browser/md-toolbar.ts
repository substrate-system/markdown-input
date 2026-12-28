/**
 * The standalone `<md-toolbar>`. The engine must be imported first, as in
 * an entry, so that this module also runs when it is bundled alone.
 */
import '../../src/engine.js'
import { test } from '@substrate-system/tapzero'
// defines the target, and registers no signal engine
import '@substrate-system/markdown-area/generic'
import type {
    FormatCommand,
    MarkdownAreaElement
} from '@substrate-system/markdown-area'
import { buttonHtml, MdToolbar } from '../../src/toolbar-define-full.js'
import { isCurrent, key, mount, select } from './_helpers.js'

const BUILT_IN = [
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

function mountToolbar (html:string) {
    const container = mount(html)
    const toolbar = container.querySelector('md-toolbar')!
    return { container, toolbar }
}

;[
    ['an empty toolbar', '<md-toolbar></md-toolbar>'],
    ['a whitespace-only toolbar', '<md-toolbar> \n\t </md-toolbar>']
].forEach(([name, html]) => {
    test(`${name} has the nine built-in buttons`, t => {
        const { container, toolbar } = mountToolbar(html)
        const buttons = Array.from(toolbar.querySelectorAll('button'))

        t.deepEqual(buttons.map(button => button.dataset.command), BUILT_IN,
            'should have the commands in order')
        t.equal(toolbar.children.length, buttons.length,
            'should hold nothing but buttons')
        t.deepEqual(buttons.map(button => button.getAttribute('tabindex')),
            ['0', ...Array<string>(8).fill('-1')],
            'should have the first button as the tab stop')
        buttons.forEach(button => {
            const command = button.dataset.command
            const label = button.getAttribute('aria-label')
            const icon = button.firstElementChild
            t.equal(button.getAttribute('type'), 'button',
                `${command} should not submit a form`)
            t.ok(label, `${command} should have a name`)
            t.equal(button.title, label,
                `${command} should repeat the name as title`)
            t.equal(button.childNodes.length, 1,
                `${command} should have one child`)
            t.equal(icon?.localName, 'svg', `${command} should have an icon`)
            t.equal(icon?.getAttribute('aria-hidden'), 'true',
                `${command} should hide its icon`)
        })

        container.remove()
    })
})

test('a toolbar with content keeps its nodes and adds none', t => {
    const template = document.createElement('template')
    template.innerHTML = '<md-toolbar>' +
        '<button type="button" data-command="bold">B</button>' +
        ' or <span><button type="button">Mine</button></span>' +
        '</md-toolbar><md-toolbar>text</md-toolbar>' +
        '<md-toolbar><!-- a comment --></md-toolbar>'
    const toolbars = Array.from(template.content.children)
    const before = toolbars.map(el => Array.from(el.childNodes))
    const container = mount('')
    container.append(template.content)

    toolbars.forEach((toolbar, i) => {
        const after = Array.from(toolbar.childNodes)
        t.equal(after.length, before[i].length,
            `toolbar ${i} should have as many nodes`)
        t.ok(after.every((node, j) => node === before[i][j]),
            `toolbar ${i} should have the same nodes`)
    })

    container.remove()
})

const TEXT = 'some plain words'

/**
 * Click the button for a command.
 */
function press (toolbar:Element, command:string) {
    toolbar.querySelector<HTMLElement>(`[data-command="${command}"]`)!
        .click()
}

/**
 * Give an editor the text, with its second word selected.
 */
function prepare (editor:MarkdownAreaElement) {
    editor.value = TEXT
    select(editor, 5, 10)
}

/**
 * The value of a bare twin that got the same `format()` call.
 */
function formatted (command:FormatCommand):string {
    const container = mount('<markdown-area></markdown-area>')
    const bare = container.querySelector('markdown-area')!
    prepare(bare)
    bare.format(command)
    const { value } = bare
    container.remove()
    return value
}

;(BUILT_IN as FormatCommand[]).forEach(command => {
    test(`a click on ${command} formats the target`, t => {
        const { container, toolbar } = mountToolbar(
            '<md-toolbar for="notes"></md-toolbar>' +
            '<markdown-area id="notes"></markdown-area>'
        )
        const target = container.querySelector('markdown-area')!

        prepare(target)
        press(toolbar, command)
        const { value } = target

        t.notEqual(value, TEXT, 'should change the value')
        t.equal(value, formatted(command),
            'should have the value of the twin')

        container.remove()
    })
})

test('a target that is added after the toolbar is formatted', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes"></md-toolbar>'
    )
    press(toolbar, 'bold')
    container.insertAdjacentHTML(
        'beforeend',
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!

    prepare(target)
    press(toolbar, 'bold')
    const { value } = target

    t.equal(value, formatted('bold'), 'should have the value of the twin')

    container.remove()
})

test('a toolbar in a shadow root formats the target in that root', t => {
    const html = '<md-toolbar for="notes"></md-toolbar>' +
        '<markdown-area id="notes"></markdown-area>'
    const container = mount(html + '<div></div>')
    const outside = container.querySelector('markdown-area')!
    const root = container.querySelector('div')!
        .attachShadow({ mode: 'open' })
    root.innerHTML = html
    const inside = root.querySelector('markdown-area')!

    outside.value = TEXT
    prepare(inside)
    press(root.querySelector('md-toolbar')!, 'bold')
    const { value } = inside

    t.equal(value, formatted('bold'), 'should format the one in the root')
    t.equal(outside.value, TEXT, 'should leave the one in the document')

    container.remove()
})

test('a click on a command button fires one event', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes"></md-toolbar>' +
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    const seen:unknown[] = []
    // An undeclared event would be `any` here, and check nothing.
    container.addEventListener('md-toolbar:format', (
        ev:HTMLElementEventMap['md-toolbar:format']
    ) => {
        seen.push({
            command: ev.detail.command,
            isFromToolbar: ev.target === toolbar,
            bubbles: ev.bubbles,
            cancelable: ev.cancelable,
            value: target.value
        })
    })

    BUILT_IN.forEach(command => {
        prepare(target)
        press(toolbar, command)
        t.notEqual(target.value, TEXT, `${command} should format after it`)
    })

    t.deepEqual(seen, BUILT_IN.map(command => ({
        command,
        isFromToolbar: true,
        bubbles: true,
        cancelable: true,
        value: TEXT
    })), 'should fire once for each click, before the target changes')

    container.remove()
})

test('a cancelled event formats nothing', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes"></md-toolbar>' +
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    let inputs = 0
    target.addEventListener('input', () => { inputs++ })
    container.addEventListener('md-toolbar:format', ev => {
        if (ev.detail.command === 'bold') ev.preventDefault()
    })

    prepare(target)
    press(toolbar, 'bold')
    t.equal(target.value, TEXT, 'should keep the value')
    t.equal(inputs, 0, 'should fire no input event')

    press(toolbar, 'italic')
    t.equal(target.value, formatted('italic'),
        'should format for an event that is not cancelled')

    container.remove()
})

/**
 * The page's uncaught errors, which `test/index.html` collects.
 */
const { pageErrors } = window as unknown as { pageErrors:unknown[] }

/**
 * The commands of the events that fire, and the errors that reach the
 * window, while `act` runs.
 */
function watch (container:Element, act:() => void) {
    const commands:string[] = []
    const errorsBefore = pageErrors.length
    container.addEventListener('md-toolbar:format', ev => {
        commands.push(ev.detail.command)
    })
    act()
    return { commands, errors: pageErrors.slice(errorsBefore) }
}

;[
    ['no for', '<md-toolbar></md-toolbar>'],
    ['an empty for', '<md-toolbar for=""></md-toolbar>'],
    ['a for that names nothing', '<md-toolbar for="nope"></md-toolbar>'],
    [
        'a for that names an element with no format()',
        '<md-toolbar for="plain"></md-toolbar><p id="plain">text</p>'
    ]
].forEach(([name, html]) => {
    test(`with ${name}, a click only fires the event`, t => {
        const { container, toolbar } = mountToolbar(
            html + '<markdown-area id="notes"></markdown-area>'
        )
        const editor = container.querySelector('markdown-area')!
        prepare(editor)
        const { commands, errors } = watch(container, () => {
            press(toolbar, 'bold')
        })

        t.deepEqual(commands, ['bold'], 'should fire the event')
        t.equal(errors.length, 0, 'should throw nothing')
        t.equal(editor.value, TEXT, 'should format no other editor')

        container.remove()
    })
})

test('any element with a format() method can be the target', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="own"></md-toolbar><div id="own"></div>'
    )
    const calls:unknown[][] = []
    Object.assign(container.querySelector('#own')!, {
        format: (...args:unknown[]) => { calls.push(args) }
    })
    press(toolbar, 'bold')

    t.deepEqual(calls, [['bold']], 'should call it with the command')

    container.remove()
})

test('an unknown command is passed on, and the editor throws', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes">' +
        '<button type="button" data-command="no-such-command">?</button>' +
        '</md-toolbar><markdown-area id="notes"></markdown-area>'
    )
    const { commands, errors } = watch(container, () => {
        press(toolbar, 'no-such-command')
    })

    t.deepEqual(commands, ['no-such-command'], 'should fire the event')
    t.equal(errors.length, 1, 'should have one error on the window')
    t.ok(errors[0] instanceof TypeError, 'should be a TypeError')

    container.remove()
})

test('a click on anything but a command button does nothing', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes">' +
        '<button type="button" data-command="bold">B</button> ' +
        '<span data-command="italic">I</span>' +
        '<button type="button" id="own"><i>Mine</i></button>' +
        '</md-toolbar><markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    prepare(target)
    const { commands, errors } = watch(container, () => {
        toolbar.click()
        toolbar.querySelector<HTMLElement>('span')!.click()
        toolbar.querySelector<HTMLElement>('#own')!.click()
        toolbar.querySelector<HTMLElement>('#own i')!.click()
    })

    t.deepEqual(commands, [], 'should fire no event')
    t.equal(errors.length, 0, 'should throw nothing')
    t.equal(target.value, TEXT, 'should keep the value')
    t.equal(target.selectionStart, 5, 'should keep the selection start')
    t.equal(target.selectionEnd, 10, 'should keep the selection end')

    container.remove()
})

test('a click on the icon of a command button fires the event', t => {
    const { container, toolbar } = mountToolbar('<md-toolbar></md-toolbar>')
    const { commands } = watch(container, () => {
        toolbar.querySelector('[data-command="quote"] path')!
            .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    t.deepEqual(commands, ['quote'], 'should have the command')

    container.remove()
})

test('setup names a toolbar that the page did not name', t => {
    const { container, toolbar } = mountToolbar('<md-toolbar></md-toolbar>')

    t.equal(toolbar.getAttribute('role'), 'toolbar', 'should have the role')
    t.equal(toolbar.getAttribute('aria-label'), 'Formatting',
        'should have a name')

    container.remove()
})

test('setup leaves the role and the name that a page wrote', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar role="group" aria-label="Notes tools"></md-toolbar>'
    )

    t.equal(toolbar.getAttribute('role'), 'group', 'should keep the role')
    t.equal(toolbar.getAttribute('aria-label'), 'Notes tools',
        'should keep the name')

    container.remove()
})

test('aria-controls follows for', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="a"></md-toolbar>'
    )
    const controls = () => toolbar.getAttribute('aria-controls')

    t.equal(controls(), 'a', 'should have the value of for')
    toolbar.setAttribute('for', 'b')
    t.equal(controls(), 'b', 'should follow the attribute')
    toolbar.for = 'c'
    t.equal(controls(), 'c', 'should follow the property')
    toolbar.setAttribute('for', '')
    t.equal(controls(), null, 'should be gone when for is empty')
    toolbar.setAttribute('for', 'd')
    t.equal(controls(), 'd', 'should be back with a value')
    toolbar.removeAttribute('for')
    t.equal(controls(), null, 'should be gone when for is removed')

    container.remove()
})

test('aria-controls without for is removed', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar aria-controls="notes"></md-toolbar>'
    )

    t.ok(!toolbar.hasAttribute('aria-controls'), 'should not have it')

    container.remove()
})

test('the rendered markup is well-formed XML', t => {
    const html = MdToolbar.render(
        { for: 'a "b" <c> & d' },
        { attrs: { role: 'toolbar', 'aria-label': 'Q & A' } }
    )
    const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><body>${html}` +
            '</body></html>',
        'application/xhtml+xml'
    )
    const toolbar = doc.querySelector('md-toolbar')

    t.equal(doc.getElementsByTagNameNS('*', 'parsererror').length, 0,
        'should parse')
    t.equal(toolbar?.getAttribute('for'), 'a "b" <c> & d',
        'should keep the value of for')
    t.equal(toolbar?.querySelectorAll('button').length, 9,
        'should keep the nine buttons')
    t.ok(Array.from(doc.querySelectorAll('button')).every(button => {
        return button.firstElementChild?.namespaceURI ===
            'http://www.w3.org/2000/svg'
    }), 'should have icons in the SVG namespace')
    t.equal(doc.querySelectorAll('[style]').length, 0,
        'should have no style attribute')
})

test('the rendered markup does not split a paragraph', t => {
    const container = mount(`<p>${MdToolbar.render({})}</p>`)
    const paragraph = container.firstElementChild!

    t.equal(container.childNodes.length, 1, 'should have one paragraph')
    t.equal(paragraph.querySelectorAll('md-toolbar > button').length, 9,
        'should hold the toolbar with its buttons')

    container.remove()
})

function buttonsIn (toolbar:Element):HTMLButtonElement[] {
    return Array.from(toolbar.querySelectorAll('button'))
}

function tabindexes (toolbar:Element) {
    return buttonsIn(toolbar).map(el => el.getAttribute('tabindex'))
}

;[
    ['an empty toolbar', '<md-toolbar></md-toolbar>'],
    ['a rendered toolbar', MdToolbar.render({})]
].forEach(([name, html]) => {
    test(`setup writes no attribute on the buttons of ${name}`, t => {
        const template = document.createElement('template')
        template.innerHTML = html
        const container = mount('')
        const observer = new MutationObserver(() => {})
        observer.observe(container, { attributes: true, subtree: true })
        container.append(template.content)
        const written = observer.takeRecords().filter(({ target }) => {
            return target instanceof HTMLButtonElement
        })
        observer.disconnect()

        t.equal(buttonsIn(container).length, 9, 'should have the buttons')
        t.deepEqual(written.map(record => record.attributeName), [],
            'should write nothing')

        container.remove()
    })
})

// Each toolbar has a nested button and ones without `data-command`.
;([
    [
        'no button has a tabindex',
        '<button>a</button><i><button data-command="bold">b</button></i>' +
            '<button data-command="link">c</button>',
        ['0', '-1', '-1']
    ],
    [
        'the first button is nested and not a command',
        '<i><b><button>a</button></b></i>' +
            '<button data-command="bold">b</button>',
        ['0', '-1']
    ],
    [
        'a later button is the tab stop',
        '<button data-command="bold">a</button>' +
            '<i><button tabindex="0">b</button></i><button>c</button>',
        ['-1', '0', '-1']
    ],
    [
        'two buttons are tab stops',
        '<button tabindex="-1">a</button><button tabindex="0">b</button>' +
            '<i><button data-command="bold" tabindex="0">c</button></i>',
        ['-1', '0', '-1']
    ],
    [
        'every button is out of the tab order',
        '<button tabindex="-1">a</button><button tabindex="-1">b</button>',
        ['0', '-1']
    ]
] as [string, string, string[]][]).forEach(([name, html, expected]) => {
    test(`setup leaves one tab stop when ${name}`, t => {
        const { container, toolbar } = mountToolbar(
            `<md-toolbar>${html}</md-toolbar>`
        )

        t.deepEqual(tabindexes(toolbar), expected,
            'should have one tab stop')

        container.remove()
    })
})

test('a toolbar with no buttons throws nothing', t => {
    const errorsBefore = pageErrors.length
    const { container } = mountToolbar('<md-toolbar>text</md-toolbar>')

    t.equal(pageErrors.length, errorsBefore, 'should have no error')

    container.remove()
})

// Commands and a page's own buttons, two of them nested.
const MIXED = '<md-toolbar>' +
    '<button type="button" data-command="bold">a</button>' +
    '<i><button type="button">b</button></i> text ' +
    '<button type="button">c</button>' +
    '<i><b><button type="button" data-command="link">d</button></b></i>' +
    '</md-toolbar>'

test('a button that gets focus is the only tab stop', t => {
    [MIXED, '<md-toolbar></md-toolbar>'].forEach(html => {
        const { container, toolbar } = mountToolbar(html)
        const buttons = buttonsIn(toolbar)

        ;[2, 1, 3, 0].forEach(i => {
            buttons[i].focus()
            isCurrent(t, buttons, i)
        })
        buttons[1].focus()
        buttons[1].blur()
        t.equal(buttons[1].getAttribute('tabindex'), '0',
            'should stay the tab stop without focus')

        container.remove()
    })
})

test('Left and Right move between the buttons of a toolbar', t => {
    [MIXED, '<md-toolbar></md-toolbar>'].forEach(html => {
        const { container, toolbar } = mountToolbar(html)
        const buttons = buttonsIn(toolbar)
        const last = buttons.length - 1
        const { commands } = watch(container, () => {
            buttons[0].focus()
            for (let i = 1; i <= last; i++) {
                t.ok(key('ArrowRight'), 'should handle Right')
                isCurrent(t, buttons, i)
            }
            t.ok(key('ArrowRight'), 'should handle Right at the end')
            isCurrent(t, buttons, last)

            for (let i = last - 1; i >= 0; i--) {
                t.ok(key('ArrowLeft'), 'should handle Left')
                isCurrent(t, buttons, i)
            }
            t.ok(key('ArrowLeft'), 'should handle Left at the start')
            isCurrent(t, buttons, 0)
        })
        t.deepEqual(commands, [], 'should fire no event')

        container.remove()
    })
})

// Only b and e can be used. A fieldset disables the last button.
// The toolbar owns the state of its command buttons, so the disabled ones
// here have no command.
const SOME_DISABLED = '<md-toolbar>' +
    '<button type="button" disabled>a</button>' +
    '<i><button type="button">b</button></i>' +
    '<button type="button" disabled>c</button>' +
    '<i><button type="button" disabled>d</button></i>' +
    '<button type="button" data-command="code">e</button>' +
    '<fieldset disabled><button type="button">f</button></fieldset>' +
    '</md-toolbar>'

test('Left and Right skip disabled buttons', t => {
    const { container, toolbar } = mountToolbar(SOME_DISABLED)
    const buttons = buttonsIn(toolbar)

    buttons[1].focus()
    t.ok(key('ArrowLeft'), 'should handle Left with none before it')
    isCurrent(t, buttons, 1)
    key('ArrowRight')
    isCurrent(t, buttons, 4)
    t.ok(key('ArrowRight'), 'should handle Right with none after it')
    isCurrent(t, buttons, 4)
    key('ArrowLeft')
    isCurrent(t, buttons, 1)

    // the state at the time of the key counts
    buttons[2].disabled = false
    key('ArrowRight')
    isCurrent(t, buttons, 2)

    container.remove()
})

;([
    ['every button', MIXED, 0, 3],
    ['the built-in buttons', '<md-toolbar></md-toolbar>', 0, 8],
    ['the buttons that are not disabled', SOME_DISABLED, 1, 4]
] as [string, string, number, number][]).forEach(([name, html, a, z]) => {
    test(`Home and End go to the first and last of ${name}`, t => {
        const { container, toolbar } = mountToolbar(html)
        const buttons = buttonsIn(toolbar)

        buttons.filter(el => !el.matches(':disabled')).forEach(button => {
            button.focus()
            t.ok(key('Home'), 'should handle Home')
            isCurrent(t, buttons, a)

            button.focus()
            t.ok(key('End'), 'should handle End')
            isCurrent(t, buttons, z)
        })

        container.remove()
    })
})

test('a toolbar leaves other keys alone', t => {
    const { container, toolbar } = mountToolbar(MIXED)
    const buttons = buttonsIn(toolbar)
    buttons[1].focus()

    ;['ArrowUp', 'ArrowDown', 'Tab', 'Enter', ' ', 'a'].forEach(name => {
        t.equal(key(name), false, `should not handle "${name}"`)
        isCurrent(t, buttons, 1)
    })
    // browser shortcuts, such as Alt+Left for Back
    ;(['altKey', 'ctrlKey', 'metaKey'] as const).forEach(modifier => {
        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].forEach(name => {
            t.equal(key(name, { [modifier]: true }), false,
                `should not handle ${name} with ${modifier}`)
            isCurrent(t, buttons, 1)
        })
    })

    container.remove()
})

test('a toolbar leaves the keys of its other controls alone', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar><button type="button">a</button>' +
        '<input aria-label="Size"><button type="button">b</button>' +
        '</md-toolbar>'
    )
    const input = toolbar.querySelector('input')!
    input.focus()

    ;['ArrowLeft', 'ArrowRight', 'Home', 'End'].forEach(name => {
        t.equal(key(name), false, `should not handle ${name}`)
        t.equal(document.activeElement, input, 'should keep the focus')
    })
    t.deepEqual(tabindexes(toolbar), ['0', '-1'],
        'should keep the tab stop')

    container.remove()
})

;(BUILT_IN as FormatCommand[]).forEach(command => {
    test(`buttonHtml() returns the built-in button for ${command}`, t => {
        const { container, toolbar } = mountToolbar(
            '<md-toolbar></md-toolbar>'
        )
        const builtIn = toolbar.querySelector(`[data-command="${command}"]`)!
        const template = document.createElement('template')
        template.innerHTML = buttonHtml(command)
        const button = template.content.firstElementChild!

        t.equal(template.content.childNodes.length, 1,
            'should be one element')
        t.equal(button.localName, 'button', 'should be a button')
        t.ok(!button.hasAttribute('tabindex'), 'should have no tabindex')

        builtIn.removeAttribute('tabindex')
        t.ok(button.isEqualNode(builtIn),
            'should equal the built-in button in all else')

        container.remove()
    })
})

/** Three built-in buttons, not in the order of the nine. */
const PICKED:FormatCommand[] = ['link', 'bold', 'task-list']

function pickedHtml ():string {
    return PICKED.map(command => buttonHtml(command)).join('')
}

test('a toolbar with three picked buttons shows and runs those', t => {
    const { container, toolbar } = mountToolbar(
        `<md-toolbar for="notes">${pickedHtml()}</md-toolbar>` +
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    const commands = Array.from(toolbar.children, button => {
        return (button as HTMLElement).dataset.command
    })

    t.deepEqual(commands, PICKED, 'should have the three as written')
    PICKED.forEach(command => {
        prepare(target)
        press(toolbar, command)
        const { value } = target
        t.equal(value, formatted(command),
            `${command} should format the target`)
    })

    container.remove()
})

test('rendered markup with picked buttons keeps its nodes', t => {
    const template = document.createElement('template')
    template.innerHTML = MdToolbar.render(
        { for: 'notes' },
        { children: pickedHtml() }
    ) + '<markdown-area id="notes"></markdown-area>'
    const toolbar = template.content.querySelector('md-toolbar')!
    const nodesOf = () => Array.from(toolbar.querySelectorAll('*'))
    const before = nodesOf()
    const container = mount('')
    container.append(template.content)
    const after = nodesOf()

    t.equal(toolbar.children.length, 3, 'should have three buttons')
    t.equal(after.length, before.length, 'should have as many nodes')
    t.ok(after.every((node, i) => node === before[i]),
        'should have the same nodes')

    const target = container.querySelector('markdown-area')!
    prepare(target)
    press(toolbar, 'bold')
    const { value } = target
    t.equal(value, formatted('bold'), 'should format the target')

    container.remove()
})

/**
 * Three command buttons at three depths, and two of the page's own.
 */
const AUTHORED = '<button type="button" data-command="bold">B</button>' +
    '<span><button type="button" data-command="underline">U</button>' +
    '<i><button type="button" data-command="link" disabled>L</button></i>' +
    '<button type="button" id="on">On</button></span>' +
    '<button type="button" id="off" disabled>Off</button>'

/**
 * Whether each command button is disabled.
 */
function states (toolbar:Element):boolean[] {
    return Array.from(
        toolbar.querySelectorAll<HTMLButtonElement>('[data-command]'),
        button => button.disabled
    )
}

;[
    ['built-in', '', 9],
    ['authored', AUTHORED, 3]
].forEach(([name, content, count]) => {
    const all = (isDisabled:boolean) => {
        return Array<boolean>(count as number).fill(isDisabled)
    }

    test(`the disabled attribute owns the ${name} command buttons`, t => {
        const { container, toolbar } = mountToolbar(
            `<md-toolbar disabled>${content}</md-toolbar>`
        )

        t.deepEqual(states(toolbar), all(true),
            'should disable every one when it connects')
        toolbar.removeAttribute('disabled')
        t.deepEqual(states(toolbar), all(false),
            'should enable every one when it is removed')
        toolbar.setAttribute('disabled', '')
        t.deepEqual(states(toolbar), all(true),
            'should disable every one when it is set')

        container.remove()
    })
})

test('the disabled property does what the attribute does', t => {
    const { container, toolbar } = mountToolbar(
        `<md-toolbar>${AUTHORED}</md-toolbar>`
    )

    t.equal(toolbar.disabled, false, 'should be off without the attribute')
    toolbar.disabled = true
    t.deepEqual(states(toolbar), [true, true, true],
        'should disable every command button')
    toolbar.disabled = false
    t.deepEqual(states(toolbar), [false, false, false],
        'should enable every command button')
    toolbar.setAttribute('disabled', '')
    t.equal(toolbar.disabled, true, 'should follow the attribute')

    container.remove()
})

test('disabled leaves a button without a command alone', t => {
    const { container, toolbar } = mountToolbar(
        `<md-toolbar>${AUTHORED}</md-toolbar>`
    )
    const own = () => ['#on', '#off'].map(id => {
        return toolbar.querySelector<HTMLButtonElement>(id)!.disabled
    })

    t.deepEqual(own(), [false, true], 'should keep both when it connects')
    toolbar.setAttribute('disabled', '')
    t.deepEqual(own(), [false, true], 'should keep both when it is set')
    toolbar.removeAttribute('disabled')
    t.deepEqual(own(), [false, true], 'should keep both when it is removed')

    container.remove()
})

test('a button that is added later waits for the next change', async t => {
    const { container, toolbar } = mountToolbar(
        `<md-toolbar disabled>${AUTHORED}</md-toolbar>`
    )
    toolbar.insertAdjacentHTML('beforeend',
        '<button type="button" data-command="code">C</button>')
    // time for an observer to act, if there were one
    await new Promise(resolve => setTimeout(resolve, 0))

    t.deepEqual(states(toolbar), [true, true, true, false],
        'should keep its own state at first')
    toolbar.removeAttribute('disabled')
    toolbar.setAttribute('disabled', '')
    t.deepEqual(states(toolbar), [true, true, true, true],
        'should be disabled with the others')

    toolbar.insertAdjacentHTML('beforeend',
        '<button type="button" data-command="quote" disabled>Q</button>')
    toolbar.removeAttribute('disabled')
    t.deepEqual(states(toolbar), Array<boolean>(5).fill(false),
        'should be enabled with the others')

    container.remove()
})

test('a disabled command button fires no event', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes" disabled></md-toolbar>' +
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    prepare(target)
    const { commands, errors } = watch(container, () => {
        press(toolbar, 'bold')
        // a script can also click on what is inside the button
        toolbar.querySelector('[data-command="bold"] path')!
            .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    t.deepEqual(commands, [], 'should fire nothing')
    t.equal(errors.length, 0, 'should throw nothing')
    t.equal(target.value, TEXT, 'should keep the value')

    container.remove()
})

test('a command button in a disabled fieldset fires no event', t => {
    const { container, toolbar } = mountToolbar(
        '<md-toolbar for="notes"><fieldset disabled>' +
        '<button type="button" data-command="bold"><i>B</i></button>' +
        '</fieldset></md-toolbar>' +
        '<markdown-area id="notes"></markdown-area>'
    )
    const target = container.querySelector('markdown-area')!
    const icon = toolbar.querySelector('i')!
    const click = () => {
        icon.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }
    prepare(target)
    const { commands, errors } = watch(container, click)

    t.deepEqual(commands, [], 'should fire nothing')
    t.equal(errors.length, 0, 'should throw nothing')
    t.equal(target.value, TEXT, 'should keep the value')

    toolbar.querySelector('fieldset')!.disabled = false
    t.deepEqual(watch(container, click).commands, ['bold'],
        'should fire the event once the fieldset is enabled')

    container.remove()
})

;['disabled', 'readonly'].forEach(name => {
    test(`a toolbar does not follow a ${name} target`, async t => {
        const { container, toolbar } = mountToolbar(
            '<md-toolbar for="notes"></md-toolbar>' +
            `<markdown-area id="notes" ${name}></markdown-area>`
        )
        const enabled = Array<boolean>(9).fill(false)
        const target = container.querySelector('markdown-area')!

        t.deepEqual(states(toolbar), enabled, 'should start enabled')
        target.removeAttribute(name)
        target.setAttribute(name, '')
        await new Promise(resolve => setTimeout(resolve, 0))
        t.deepEqual(states(toolbar), enabled, 'should stay enabled')

        container.remove()
    })
})

test('setup writes nothing on markup rendered as disabled', t => {
    const template = document.createElement('template')
    template.innerHTML = MdToolbar.render({ disabled: true, for: 'notes' }, {
        attrs: {
            role: 'toolbar',
            'aria-label': 'Formatting',
            'aria-controls': 'notes'
        }
    })
    const container = mount('')
    const toolbar = template.content.querySelector('md-toolbar')!
    const observer = new MutationObserver(() => {})
    observer.observe(toolbar, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true
    })
    container.append(toolbar)
    const written = observer.takeRecords()
    observer.disconnect()

    t.deepEqual(states(toolbar), Array<boolean>(9).fill(true),
        'should have nine disabled buttons')
    t.equal(written.length, 0, 'should write nothing')

    container.remove()
})
