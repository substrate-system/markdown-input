import type { Context } from './element.js'

const BOOLEANS = [
    'required',
    'disabled',
    'readonly',
    'autofocus'
] as const

/**
 * The attributes a host forwards to its editor, and no others.
 */
export const FORWARDED = [
    'name',
    'required',
    'minlength',
    'maxlength',
    'disabled',
    'readonly',
    'placeholder',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
    'spellcheck',
    'autofocus',
    'input-id'
] as const

export type ForwardedName = typeof FORWARDED[number]
type BooleanName = typeof BOOLEANS[number]

/**
 * The forwarded attributes as microtags props: one coercer each. An
 * absent string attribute is null, an empty one is the empty string.
 */
export type Props = {
    [K in ForwardedName]:(raw:string|null) => K extends BooleanName ?
        boolean :
        string|null
}

/** A value for each prop. One that is missing counts as not set. */
export type PropValues = {
    [K in ForwardedName]?:ReturnType<Props[K]>
}

/**
 * A record that inherits nothing, so that a key which a page added to
 * `Object.prototype` is not taken for an attribute.
 */
function emptyRecord ():Record<string, string> {
    return Object.create(null)
}

/**
 * Lists the editor's attributes that came from the host. A cloned or
 * parsed editor is a new node, so only its markup can say which of its
 * attributes were forwarded and which are the page's own.
 */
const RECORD = 'data-forwarded'

/**
 * The editor's attributes for the host's current prop values, and the
 * record of their names when there are any.
 */
export function editorAttrs (props:PropValues):Record<string, string> {
    const attrs = emptyRecord()

    for (const name of FORWARDED) {
        const value = attrValue(name, props[name])
        if (value !== null) attrs[editorName(name)] = value
    }

    const names = Object.keys(attrs)
    if (names.length) attrs[RECORD] = names.join(' ')

    return attrs
}

/**
 * What the markup of an editor says it got from a host.
 */
function recordedAttrs (editor:Element):Record<string, string> {
    const record = editor.getAttribute(RECORD)
    if (record === null) return emptyRecord()

    const attrs = emptyRecord()
    attrs[RECORD] = record
    const names = record.split(' ')
    for (const name of FORWARDED.map(editorName)) {
        const value = editor.getAttribute(name)
        if (value !== null && names.includes(name)) attrs[name] = value
    }

    return attrs
}

/**
 * What each editor last got from its host. It outlives a disconnect, so
 * that a removal on a detached host is mirrored when it reconnects. An
 * editor that is not in here yet has only the record in its markup.
 */
const forwarded = new WeakMap<Element, Record<string, string>>()

/**
 * Keep the editor's attributes in step with the host's. Only a change
 * is written, and only an attribute that came from the host is removed,
 * so what the page or the server put on the editor stays.
 */
export function forwardAttributes (
    { effect, props }:Context,
    editor:HTMLElement
):void {
    effect(() => {
        const last = forwarded.get(editor) ?? recordedAttrs(editor)
        const next = editorAttrs(currentValues(props))

        for (const [name, value] of Object.entries(next)) {
            if (value === last[name]) continue
            if (value === editor.getAttribute(name)) continue
            editor.setAttribute(name, value)
        }

        for (const name of Object.keys(last)) {
            if (!(name in next)) editor.removeAttribute(name)
        }

        forwarded.set(editor, next)
    })
}

/** What a host gives its toolbar. */
export interface ToolbarAttrs {
    disabled:boolean;
    /** The editor's id, when the page gave it one. */
    for:string|null;
}

export function toolbarAttrs (props:PropValues):ToolbarAttrs {
    return {
        disabled: Boolean(props.disabled || props.readonly),
        for: attrValue('input-id', props['input-id'])
    }
}

/**
 * Keep the toolbar in step with the host. It gets attributes and not
 * properties, so that a clone or a parsed copy has them too. Only a
 * difference is written.
 */
export function syncToolbar (
    { effect, props }:Context,
    toolbar:HTMLElement
):void {
    effect(() => {
        const next = toolbarAttrs(currentValues(props))

        toolbar.toggleAttribute('disabled', next.disabled)
        if (next.for === null) {
            toolbar.removeAttribute('for')
        } else if (toolbar.getAttribute('for') !== next.for) {
            toolbar.setAttribute('for', next.for)
        }
    })
}

/**
 * Write each prop back to the host's attribute. microtags reads the
 * attributes again when a host reconnects, and a clone has nothing else,
 * so a property write would be lost with either. Its own `reflect`
 * option writes `undefined` as text, which would turn a boolean on.
 */
export function reflectProps ({ effect, host, props }:Context):void {
    for (const name of FORWARDED) {
        effect(() => {
            const value = attrValue(name, props[name].value)
            const current = host.getAttribute(name)
            if (value === null) {
                if (current !== null) host.removeAttribute(name)
                return
            }
            // any text in a boolean attribute means the same
            if (current !== null && isBoolean(name)) return
            if (value !== current) host.setAttribute(name, value)
        })
    }
}

/**
 * Read every prop, which subscribes the effect that calls this.
 */
function currentValues (props:Context['props']):PropValues {
    return Object.fromEntries(
        FORWARDED.map(name => [name, props[name].value])
    )
}

function editorName (name:ForwardedName):string {
    return name === 'input-id' ? 'id' : name
}

function isBoolean (name:ForwardedName):boolean {
    return (BOOLEANS as readonly string[]).includes(name)
}

/**
 * A page can assign any value to a host's property, such as a number
 * for `maxlength`, so a value that is not a string is written as one.
 */
function attrValue (name:ForwardedName, value:unknown):string|null {
    if (isBoolean(name)) {
        return value ? '' : null
    }
    return value === null || value === undefined ? null : String(value)
}
