/**
 * In-page half of the form control properties. A form holds native
 * controls on both sides of a host. The host is an `<md-input>` in one
 * form and its bare twin, a `<markdown-area>`, in the other. The live
 * state of both forms is read after the same operations.
 */

export type Side = 'left'|'right'
export type HostTag = 'md-input'|'markdown-area'

export type Kind =
    |'text'
    |'textarea'
    |'number'
    |'range'
    |'checkbox'
    |'radio'
    |'select'
    |'multiple'
    |'file'

/** `pick` is a number that each kind reads in its own way. */
export interface Edit {
    control:number;
    text:string;
    pick:number;
}

export type Move =
    |'move'
    |'reinsert'
    |'leaveAndReturn'
    |'adopt-and-back'
    |'moveBefore'

export interface State {
    kind:string;
    value:string;
    checked:boolean;
    indeterminate:boolean;
    selectedIndex:number;
    selected:number[];
    files:string[];
    error:string;
}

/** The editor, or the fallback textarea before the upgrade. */
export interface EditorState {
    value:string;
    defaultValue:string;
}

export interface FormState {
    controls:State[];
    editor:EditorState|null;
}

/** The native controls before and after the host. */
export interface Around {
    before:Kind[];
    after:Kind[];
}

/** What `focused` returns for the editor or its fallback textarea. */
export const EDITOR = -2

const OPTIONS = '<option value="o0">0</option>' +
    '<option value="o1" selected>1</option>' +
    '<option value="o2">2</option>'

/**
 * Markup of one control. Every control has an authored default that is
 * not the empty state, and an index that is unique within its side.
 */
export function markup (kind:Kind, i:number):string {
    const id = `data-c="${i}" name="n${i}"`
    switch (kind) {
        case 'textarea':
            return `<textarea ${id}>authored</textarea>`
        case 'select':
            return `<select ${id}>${OPTIONS}</select>`
        case 'multiple':
            return `<select multiple ${id}>${OPTIONS}</select>`
        case 'checkbox':
            return `<input type="checkbox" ${id} value="v">`
        case 'radio':
            return `<input type="radio" ${id} value="v">`
        case 'file':
            return `<input type="file" ${id}>`
        case 'number':
        case 'range':
            return `<input type="${kind}" ${id} value="7">`
        case 'text':
            return `<input type="text" ${id} value="authored">`
    }
}

/** A host with a fallback textarea, which is its default value. */
export function hostMarkup (tag:HostTag):string {
    return `<${tag} data-host name="body">` +
        `<textarea>authored</textarea></${tag}>`
}

export function formMarkup (
    side:Side,
    { before, after }:Around,
    host:string
):string {
    const all = [...before, ...after].map(markup)
    // On a return to the page the browser tells forms apart by their
    // action and their first few names, so the actions differ.
    return `<form id="${side}" action="/${side}"><div data-place="a">` +
        all.slice(0, before.length).join('') + host +
        all.slice(before.length).join('') +
        '</div><div data-place="b"></div></form>'
}

interface Editor extends HTMLElement {
    value:string;
    defaultValue:string;
    setSelectionRange (start:number, end:number):void;
}

function host (side:Side):HTMLElement {
    return document.querySelector<HTMLElement>(`#${side} [data-host]`)!
}

function editor (side:Side):Editor|null {
    const el = host(side)
    const area = el.localName === 'markdown-area' ?
        el :
        el.querySelector(':scope > markdown-area')
    return area && customElements.get('markdown-area') ?
        area as Editor :
        el.querySelector('textarea')
}

interface Control extends HTMLElement {
    type:string;
    value:string;
    checked?:boolean;
    indeterminate?:boolean;
    multiple?:boolean;
    options?:HTMLOptionsCollection;
    selectedIndex?:number;
    files?:FileList|null;
    validity:ValidityState;
    validationMessage:string;
}

function controls (root:ParentNode):Control[] {
    return Array.from(root.querySelectorAll<Control>('[data-c]'))
}

function edit (root:ParentNode, step:Edit) {
    const all = controls(root)
    if (!all.length) return
    const el = all[step.control % all.length]
    if (el.localName === 'select') {
        if (el.multiple) {
            Array.from(el.options!).forEach((option, i) => {
                option.selected = !!(step.pick >> i & 1)
            })
        } else {
            el.selectedIndex = step.pick % 4 - 1
        }
    } else if (el.type === 'checkbox') {
        el.checked = !!(step.pick & 1)
        el.indeterminate = !!(step.pick & 2)
    } else if (el.type === 'radio') {
        el.checked = !!(step.pick & 1)
    } else if (el.type === 'number' || el.type === 'range') {
        el.value = String(step.pick)
    } else if (el.type === 'file') {
        const data = new DataTransfer()
        for (let i = 0; i < step.pick % 3; i++) {
            data.items.add(new File(['x'], `f${i}`))
        }
        el.files = data.files
    } else {
        el.value = step.text
    }
}

function state (el:Control):State {
    return {
        kind: el.localName === 'input' ? el.type : el.localName,
        value: el.type === 'file' ? '' : el.value,
        checked: !!el.checked,
        indeterminate: !!el.indeterminate,
        selectedIndex: el.selectedIndex ?? -1,
        selected: el.options ?
            Array.from(el.options)
                .flatMap((option, i) => option.selected ? [i] : []) :
            [],
        files: el.files ? Array.from(el.files, file => file.name) : [],
        error: el.validity.customError ? el.validationMessage : ''
    }
}

function read (side:Side):FormState {
    const area = editor(side)
    return {
        controls: controls(document.getElementById(side)!).map(state),
        editor: area && {
            value: area.value,
            defaultValue: area.defaultValue
        }
    }
}

/** Which control has keyboard focus: its index, `EDITOR`, or -1. */
function focused (side:Side):number {
    const active = document.activeElement
    if (active && active === editor(side)) return EDITOR
    return document.getElementById(side)!.contains(active) ?
        Number(active!.getAttribute('data-c') ?? -1) :
        -1
}

/** Focus a control or the editor, with the caret after its text. */
function focus (side:Side, index:number) {
    const el = index === EDITOR ?
        editor(side)! :
        controls(document.getElementById(side)!)[index]
    el.focus()
    if (index === EDITOR || el.matches('textarea, [type="text"]')) {
        const { value } = el
        ;(el as Editor).setSelectionRange(value.length, value.length)
    }
}

/**
 * Create both forms without connecting them yet, let `prepare` work on
 * the detached form, then connect it.
 */
function build (
    left:HostTag,
    around:Around,
    prepare?:(form:Element)=>void
) {
    document.body.replaceChildren()
    for (const side of ['left', 'right'] as const) {
        const tag = side === 'left' ? left : 'markdown-area'
        const holder = document.createElement('div')
        holder.innerHTML = formMarkup(side, around, hostMarkup(tag))
        const form = holder.firstElementChild!
        prepare?.(form)
        document.body.append(form)
    }
}

/**
 * The editor restyles in an animation frame and adopts foreign writes
 * in a message task, so a reading is only taken after both.
 */
async function settle () {
    for (let i = 0; i < 2; i++) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        await new Promise(resolve => setTimeout(resolve, 0))
    }
}

async function move (side:Side, how:Move) {
    const el = host(side)
    const at = (name:string) => {
        return document.querySelector(`#${side} [data-place=${name}]`)!
    }
    const next = at(at('a').contains(el) ? 'b' : 'a')
    if (how === 'move') {
        next.append(el)
    } else if (how === 'moveBefore') {
        next.moveBefore(el, null)
    } else if (how === 'adopt-and-back') {
        const other = document.implementation.createHTMLDocument('')
        other.body.append(el)
        next.append(el)
    } else {
        const parent = el.parentElement!
        el.remove()
        // out for longer than a task, so that both are torn down
        if (how === 'leaveAndReturn') await settle()
        parent.append(el)
    }
}

const controlsPage = {
    build,
    edit: (side:Side, step:Edit) => {
        edit(document.getElementById(side)!, step)
    },
    editIn: edit,
    editor,
    read,
    focus,
    focused,
    move,
    settle
}

declare global {
    interface Window { __controls:typeof controlsPage }
}

if (typeof window !== 'undefined') window.__controls = controlsPage
