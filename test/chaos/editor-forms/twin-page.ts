/**
 * In-page half of the twin test. Two forms on one page hold the same
 * content and the same forwarded attributes: one in an `<md-input>`,
 * and one in its bare twin, a `<markdown-area>`. The element that a
 * page writes is the host. Attributes and moves go to the host, and
 * everything else goes to the editor. Every operation takes the side it
 * works on, so the two sides always go through the same code.
 *
 * State is read from the live elements. Nothing is ever cloned, since
 * `cloneNode` and `outerHTML` lose what is being measured.
 */

export type Side = 'left'|'right'
export type HostTag = 'md-input'|'markdown-area'

/** The forwarded attributes, by their name on an `<md-input>`. */
export const FORWARDED = [
    'name', 'required', 'minlength', 'maxlength', 'disabled', 'readonly',
    'placeholder', 'aria-label', 'aria-labelledby', 'aria-describedby',
    'spellcheck', 'autofocus', 'input-id'
] as const

export type Forwarded = typeof FORWARDED[number]

/** Null takes the attribute off the host. */
export interface SetAttribute {
    op:'setAttribute';
    name:Forwarded;
    value:string|null;
}

/** An operation that needs no keyboard. */
export type HostOp =
    |{ op:'setValue', text:string }
    |{ op:'setDefault', text:string }
    |{ op:'setRange', text:string }
    |SetAttribute
    |{ op:'toggleFieldset' }
    |{ op:'reset' }
    |{ op:'move' }
    |{ op:'reinsert' }
    |{ op:'moveIntoFieldset' }
    |{ op:'moveBefore' }
    |{ op:'leaveAndReturn' }

/** What goes between the tags of both hosts. */
export interface Content {
    as:'text'|'fallback';
    text:string;
}

export interface Reading {
    value:string|null;
    defaultValue:string|null;
    entries:[string, string][];
    /** The forwarded attributes that the editor has. */
    attributes:Record<string, string>;
    /** What the form thinks of the editor: null before the upgrade. */
    valid:boolean|null;
}

interface Editor extends HTMLElement {
    value:string;
    defaultValue:string;
    validity?:ValidityState;
    setSelectionRange (start:number, end:number):void;
    setRangeText (text:string, s:number, e:number, mode:string):void;
}

function form (side:Side):HTMLFormElement {
    return document.getElementById(side) as HTMLFormElement
}

function host (side:Side):HTMLElement {
    return form(side).querySelector<HTMLElement>('[data-host]')!
}

/** Before the upgrade a person can only edit the fallback textarea. */
function editor (side:Side):Editor|null {
    const el = host(side)
    if (!customElements.get(el.localName)) {
        return el.querySelector<Editor>('textarea')
    }
    return el.localName === 'markdown-area' ?
        el as Editor :
        el.querySelector<Editor>(':scope > markdown-area')
}

/** The bare twin has an `id` where an `<md-input>` has an `input-id`. */
function ownName (el:Element, name:Forwarded):string {
    return name === 'input-id' && el.localName === 'markdown-area' ?
        'id' :
        name
}

/**
 * The editor restyles in an animation frame and adopts foreign writes
 * in a message task, so a reading is only taken after both.
 */
async function settle () {
    for (let i = 0; i < 2; i++) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        await new Promise<void>(resolve => {
            const { port1, port2 } = new MessageChannel()
            port1.onmessage = () => {
                port1.close()
                resolve()
            }
            port2.postMessage(null)
        })
    }
}

function setAttribute (subject:Element, step:SetAttribute) {
    const name = ownName(subject, step.name)
    if (step.value === null) subject.removeAttribute(name)
    else subject.setAttribute(name, step.value)
}

function build (
    tags:Record<Side, HostTag>,
    content:Content,
    attributes:SetAttribute[]
) {
    document.body.replaceChildren()
    for (const side of ['left', 'right'] as const) {
        const el = document.createElement('form')
        el.id = side
        for (const place of ['home', 'other']) {
            const div = document.createElement('div')
            div.dataset.place = place
            el.append(div)
        }
        const fieldset = document.createElement('fieldset')
        fieldset.dataset.place = 'fieldset'
        el.append(fieldset)
        document.body.append(el)

        const subject = document.createElement(tags[side])
        subject.dataset.host = ''
        subject.setAttribute('name', 'body')
        attributes.forEach(step => setAttribute(subject, step))
        if (content.as === 'fallback') {
            const area = document.createElement('textarea')
            area.defaultValue = content.text
            subject.append(area)
        } else {
            subject.textContent = content.text
        }
        el.querySelector('[data-place=home]')!.append(subject)
    }
}

async function apply (side:Side, step:HostOp) {
    const subject = host(side)
    const area = editor(side)
    const place = (name:string) => {
        return form(side).querySelector(`[data-place=${name}]`)!
    }
    const next = () => {
        return place(place('home').contains(subject) ? 'other' : 'home')
    }
    switch (step.op) {
        case 'setValue':
            if (area) area.value = step.text
            break
        case 'setDefault':
            if (area) area.defaultValue = step.text
            break
        case 'setRange':
            area?.setRangeText(step.text, 0, 1, 'end')
            break
        case 'setAttribute':
            setAttribute(subject, step)
            break
        case 'toggleFieldset':
            place('fieldset').toggleAttribute('disabled')
            break
        case 'reset':
            form(side).reset()
            break
        case 'move':
            next().append(subject)
            break
        case 'moveBefore':
            // WebKit has no `moveBefore`
            if ('moveBefore' in Element.prototype) {
                next().moveBefore(subject, null)
            } else {
                next().append(subject)
            }
            break
        case 'leaveAndReturn': {
            // Out for longer than a task, so that both are torn down.
            const parent = subject.parentElement!
            subject.remove()
            await settle()
            parent.append(subject)
            break
        }
        case 'reinsert': {
            const parent = subject.parentElement!
            subject.remove()
            parent.append(subject)
            break
        }
        case 'moveIntoFieldset':
            place('fieldset').append(subject)
            break
    }
}

function read (side:Side):Reading {
    const area = editor(side)
    const attributes:Record<string, string> = {}
    for (const name of FORWARDED) {
        const value = area?.getAttribute(ownName(area, name)) ?? null
        if (value !== null) attributes[name] = value
    }
    return {
        value: area ? area.value : null,
        defaultValue: area ? area.defaultValue : null,
        entries: Array.from(new FormData(form(side)))
            .map(([name, value]) => [name, String(value)]),
        attributes,
        valid: area?.validity?.valid ?? null
    }
}

/** The `<md-input>`s that are defined and lack a part, or have two. */
function broken ():number {
    if (!customElements.get('md-input')) return 0
    return Array.from(document.querySelectorAll('md-input'))
        .filter(el => !window.__chaos.rendered(el)).length
}

/** Put the caret at the end. False when the editor cannot be typed in. */
function focusEnd (side:Side):boolean {
    const area = editor(side)
    if (!area) return false
    area.focus()
    if (document.activeElement !== area) return false
    area.setSelectionRange(area.value.length, area.value.length)
    return true
}

const twin = { build, apply, read, settle, focusEnd, broken }

declare global {
    interface Window { __twin:typeof twin }
}

// Node imports this module too, for the names above
if (typeof window !== 'undefined') window.__twin = twin
