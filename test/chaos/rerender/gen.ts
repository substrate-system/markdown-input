import * as gs from '@hegeldev/hegel/generators'
import type { PrintableGenerator } from '@hegeldev/hegel/generators'
import type { Attrs, Move, Route, Spec } from './lab.ts'

/**
 * Generators for authored children.
 *
 * Trees are built so that they survive an HTML round trip on their
 * own: phrasing elements hold phrasing content, `p` holds phrasing
 * content, comments hold neither `-` nor `>`. A failure is then about
 * the element, not about a child that HTML cannot express.
 */

type Gen = PrintableGenerator<Spec>

const text:Gen = gs.record({
    kind: gs.just('text' as const),
    text: gs.text({ maxSize: 12 })
}) as Gen

const comment:Gen = gs.record({
    kind: gs.just('comment' as const),
    text: gs.text({ maxSize: 8, excludeCharacters: '->' })
}) as Gen

const note = gs.optional(gs.text({ maxSize: 8 }))

function element (tags:string[], kids:Gen):Gen {
    return gs.record({
        kind: gs.just('element' as const),
        tag: gs.sampledFrom(tags),
        note,
        kids: gs.arrays(kids, { maxSize: 3 })
    }) as Gen
}

const leaf = gs.oneOf<Spec>(text, comment)
const phrasing = gs.recursive<Spec>(leaf, kids => {
    return element(['span', 'em', 'b'], kids)
}, { maxDepth: 3, maxLeaves: 8 })

const paragraph = element(['p'], phrasing)

function flow (leaves:Gen):Gen {
    return gs.recursive<Spec>(leaves, kids => {
        return element(['div', 'section'], kids)
    }, { maxDepth: 3, maxLeaves: 8 })
}

const inlineElement = element(['span', 'em', 'b'], phrasing)

/** Element children only. */
export const elementChild:Gen = gs.oneOf<Spec>(
    inlineElement,
    paragraph,
    element(['div', 'section'], flow(gs.oneOf(phrasing, paragraph)))
)

/** Any child: element, text or comment. */
export const anyChild:Gen = gs.oneOf<Spec>(text, elementChild, comment)

export const forest = (
    child:Gen,
    minSize = 0
) => gs.arrays(child, { minSize, maxSize: 4 })

/** Text as an author writes it: Markdown, markup, newlines, any other. */
const contentText = gs.oneOf(
    gs.text({ maxSize: 12 }),
    gs.text({ alphabet: 'ab *_`#<>&"\'\n\r\t-1.\0\u00a0', maxSize: 12 })
)

/** A fallback textarea and what may stand around it. */
const textareaContent:PrintableGenerator<Spec[]> = gs.composite(tc => {
    const space = gs.text({ alphabet: ' \n', maxSize: 3 })
    return [
        { kind: 'text', text: tc.draw(space) },
        {
            kind: 'element',
            tag: 'textarea',
            note: null,
            kids: [{ kind: 'text', text: tc.draw(contentText) }]
        },
        { kind: 'text', text: tc.draw(space) }
    ]
})

/** The supported content: text, or a fallback textarea. */
export const content:PrintableGenerator<Spec[]> = gs.oneOf<Spec[]>(
    gs.arrays(gs.record({
        kind: gs.just('text' as const),
        text: contentText
    }), { maxSize: 2 }),
    textareaContent
)

/** Forwarded attributes that take any value, and those that are flags. */
export const VALUED = [
    'name', 'minlength', 'maxlength', 'placeholder', 'aria-label',
    'aria-labelledby', 'aria-describedby', 'spellcheck', 'input-id'
]
export const FLAGS = ['required', 'disabled', 'readonly', 'autofocus']

/** One forwarded attribute and a value for it. */
export const attribute = gs.oneOf<[string, string]>(
    gs.tuples(gs.sampledFrom(VALUED), gs.oneOf(
        gs.text({ maxSize: 6 }),
        gs.sampledFrom(['', '0', '3', '40', 'true', 'false', '"<&>'])
    )),
    gs.tuples(gs.sampledFrom(FLAGS), gs.just(''))
)

export const attrs:PrintableGenerator<Attrs> = gs.composite(tc => {
    return Object.fromEntries(
        tc.draw(gs.arrays(attribute, { maxSize: 4 }))
    )
})

export const route = gs.sampledFrom<Route>([
    'detached',
    'html',
    'upgrade',
    'template'
])

export const MOVES:Move[] = [
    'reappend',
    'remove-append',
    'other-parent',
    'insert-before',
    'replace-with',
    'fragment',
    'ancestor-move',
    'move-before',
    'created-document',
    'parsed-document',
    'iframe-document',
    'adopt-only',
    'shadow-root',
    'inert-template'
]

export const move = gs.sampledFrom(MOVES)
