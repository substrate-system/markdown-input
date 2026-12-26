/**
 * In-page half of the properties about radio groups around the element,
 * and about control state other than the value.
 */
import type { HostTag, Side } from './controls-page.ts'

export type Where = 'before'|'after'
export type Aspect = 'file'|'indeterminate'|'validity'|'caret'
export type EditorAspect = 'validity'|'caret'
export type Op = 'move'|'reinsert'|'leaveAndReturn'

export interface Radio {
    where:Where;
    checked:boolean;
}

/**
 * The markup of one side: the host with its fallback textarea, and the
 * page's own controls before and after it. The host is named like the
 * radio group, so that the form has one name for both.
 */
export function sideMarkup (side:Side, tag:HostTag, controls:{
    before?:string;
    after?:string;
}):string {
    return `<form id="${side}"><div data-place="a">` +
        `${controls.before ?? ''}<${tag} data-host name="g">` +
        `<textarea>authored</textarea></${tag}>` +
        `${controls.after ?? ''}</div><div data-place="b"></div></form>`
}

export function radioMarkup (radios:Radio[], where:Where):string {
    return radios.map((radio, i) => {
        return radio.where === where ?
            `<input type="radio" name="g" value="${where}-${i}" ` +
                `data-r="${i}"${radio.checked ? ' checked' : ''}>` :
            ''
    }).join('')
}

/** One control per aspect. Nothing here ever changes its value. */
export const ASPECT_MARKUP =
    '<input type="file" name="file" data-a="file">' +
    '<input type="checkbox" name="box" data-a="indeterminate">' +
    '<input type="text" name="v" value="authored" data-a="validity">' +
    '<textarea name="t" data-a="caret">authored</textarea>'

function form (side:Side):HTMLFormElement {
    return document.getElementById(side) as HTMLFormElement
}

function host (side:Side):HTMLElement {
    return form(side).querySelector<HTMLElement>('[data-host]')!
}

interface Editor extends HTMLElement {
    selectionStart:number;
    selectionEnd:number;
    validity:ValidityState;
    setSelectionRange (start:number, end:number):void;
    setCustomValidity (message:string):void;
}

/** The editor, or the fallback textarea before the upgrade. */
function editor (side:Side):Editor {
    const el = host(side)
    const found = el.querySelector('textarea') ??
        el.querySelector(':scope > markdown-area') ??
        el
    return found as Editor
}

async function run (side:Side, op:Op) {
    const el = host(side)
    const at = (name:string) => {
        return form(side).querySelector(`[data-place=${name}]`)!
    }
    if (op === 'move') {
        at(at('a').contains(el) ? 'b' : 'a').append(el)
        return
    }
    const parent = el.parentElement!
    el.remove()
    if (op === 'leaveAndReturn') {
        // out for longer than a task, so that both are torn down
        await new Promise(resolve => setTimeout(resolve, 0))
    }
    parent.append(el)
}

function readRadios (side:Side) {
    const all = form(side).querySelectorAll<HTMLInputElement>('[data-r]')
    return {
        radios: Array.from(all, radio => [radio.value, radio.checked]),
        entries: Array.from(
            new FormData(form(side)),
            ([name, value]) => [name, String(value)]
        )
    }
}

function control<T extends HTMLElement> (side:Side, aspect:Aspect):T {
    return form(side).querySelector<T>(`[data-a=${aspect}]`)!
}

function setAspect (side:Side, aspect:Aspect) {
    if (aspect === 'file') {
        const data = new DataTransfer()
        data.items.add(new File(['x'], 'chosen.txt'))
        control<HTMLInputElement>(side, aspect).files = data.files
    } else if (aspect === 'indeterminate') {
        control<HTMLInputElement>(side, aspect).indeterminate = true
    } else if (aspect === 'validity') {
        control<HTMLInputElement>(side, aspect).setCustomValidity('no')
    } else {
        control<HTMLTextAreaElement>(side, aspect).setSelectionRange(2, 5)
    }
}

function setEditorAspect (side:Side, aspect:EditorAspect) {
    if (aspect === 'validity') editor(side).setCustomValidity('no')
    else editor(side).setSelectionRange(2, 5)
}

function readAspects (side:Side) {
    const files = control<HTMLInputElement>(side, 'file').files!
    const area = control<HTMLTextAreaElement>(side, 'caret')
    const own = editor(side)
    return {
        controls: {
            file: Array.from(files, file => file.name),
            indeterminate: control<HTMLInputElement>(
                side,
                'indeterminate'
            ).indeterminate,
            validity: control<HTMLInputElement>(
                side,
                'validity'
            ).validity.valid,
            caret: [area.selectionStart, area.selectionEnd]
        },
        editor: {
            validity: own.validity.valid,
            caret: [own.selectionStart, own.selectionEnd]
        }
    }
}

const beyond = {
    run,
    readRadios,
    setAspect,
    setEditorAspect,
    readAspects
}

declare global {
    interface Window { __beyond:typeof beyond }
}

if (typeof window !== 'undefined') window.__beyond = beyond
