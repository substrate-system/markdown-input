import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    launch,
    newContext,
    property
} from './harness/index.ts'

/**
 * editing-surface-is-reachable
 *
 * `<md-input>` is a Markdown editor, so somebody who only has a
 * keyboard can get into one, type, and change its value. On the way
 * the toolbar is a single tab stop, whichever button had focus last.
 *
 * The first claim is about reachability: one success is enough. The
 * exploring property tries many routes and records successes without
 * failing. The check at the end fails when no route ever succeeded. A
 * control drives the same routes against elements that are known to be
 * editable, so a failure is not the driver's fault.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page

before(async () => {
    server = await ChaosServer.start()
    server.route('/surface.html', {
        body: '<!DOCTYPE html><meta charset="utf-8">' +
            '<script type="module" src="/sut.js"></script><body></body>'
    })
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/surface.html'))
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/** Letters only, so list handling cannot change the token. */
const token = gs.text({
    alphabet: 'abcdefghijklmnopqrstuvwxyz',
    minSize: 4,
    maxSize: 8
})

interface Route {
    /** `null` leaves the attribute out. */
    placeholder:string|null;
    moves:number;
    /** Start before the element and Tab, or after it and Shift+Tab. */
    from:'before'|'after';
    tabs:number;
    /** A key a person might press to start editing. */
    activate:'none'|'Enter'|'Space'|'F2';
}

const route = gs.record<Route>({
    placeholder: gs.optional(gs.text({ maxSize: 10 })),
    moves: gs.integers({ minValue: 0, maxValue: 2 }),
    from: gs.sampledFrom(['before', 'after'] as const),
    tabs: gs.integers({ minValue: 1, maxValue: 4 }),
    activate: gs.sampledFrom(['none', 'Enter', 'Space', 'F2'] as const)
})

/** Follow one route and report whether the token ended up inside. */
async function follow (tag:string, way:Route, text:string) {
    await page.evaluate(({ tag, way }) => {
        document.body.replaceChildren()
        const start = document.createElement('input')
        start.id = 'before'
        const end = document.createElement('input')
        end.id = 'after'
        const el = document.createElement(tag)
        el.id = 'subject'
        if (way.placeholder !== null) {
            el.setAttribute('placeholder', way.placeholder)
        }
        document.body.append(start, el, end)
        for (let i = 0; i < way.moves; i++) end.before(el)
        document.getElementById(way.from)!.focus()
    }, { tag, way })

    let entered = false
    for (let i = 0; i < way.tabs; i++) {
        await page.keyboard.press(way.from === 'before' ? 'Tab' : 'Shift+Tab')
        entered ||= await page.evaluate(() => {
            return document.getElementById('subject')!
                .contains(document.activeElement)
        })
        // Type wherever focus landed, not only inside the element:
        // the component might listen on the document.
        if (way.activate !== 'none') await page.keyboard.press(way.activate)
        await page.keyboard.type(text)
    }
    const changed = await page.evaluate(async text => {
        await new Promise(resolve => requestAnimationFrame(resolve))
        const el = document.getElementById('subject')!
        const editor = el.localName === 'md-input' ?
            el.querySelector(':scope > markdown-area') :
            el
        const { value } = editor as HTMLTextAreaElement
        return value.includes(text)
    }, text)
    return { entered, changed }
}

let attempts = 0
let successes = 0

// The driver itself: on an element that can be edited, every route
// gets the token in.
property('the driver reaches a known editing surface (control)', {
    id: 'editing-surface-is-reachable-control',
    property: 'editing-surface-is-reachable'
}, async tc => {
    const tag = tc.draw(
        gs.sampledFrom(['textarea', 'markdown-area']),
        'tag'
    )
    const way = tc.draw(route, 'route')
    const text = tc.draw(token, 'token')
    const seen = await follow(tag, way, text)
    assert.ok(seen.entered, 'focus entered the element')
    assert.ok(seen.changed, 'the token arrived')
})

// Explores. Records what happened and never fails by itself. The host
// is empty, so whatever the editor holds was typed.
property('look for a keyboard route into md-input', {
    id: 'editing-surface-is-reachable-explore',
    property: 'editing-surface-is-reachable'
}, async tc => {
    const way = tc.draw(route, 'route')
    const text = tc.draw(token, 'token')
    const seen = await follow('md-input', way, text)
    attempts++
    if (seen.changed) successes++
    tc.event(seen.entered ? 'focus entered' : 'focus never entered')
    tc.event(seen.changed ? 'token arrived' : 'token never arrived')
})

const arrows = gs.arrays(gs.sampledFrom([
    'ArrowRight', 'ArrowLeft', 'Home', 'End'
]), { maxSize: 5 })

type Stop = 'before'|'toolbar'|'editor'|'after'

// Both ways through the element, with the arrow keys pressed at the
// toolbar, so that any of the buttons can be the tab stop.
property('the toolbar is one tab stop beside the editor', {
    id: 'editing-surface-is-reachable-one-stop',
    property: 'editing-surface-is-reachable'
}, async tc => {
    const visits = tc.draw(gs.arrays(arrows, {
        minSize: 1,
        maxSize: 3
    }), 'arrow presses at each visit')

    await page.evaluate(() => {
        const field = (id:string) => {
            const el = document.createElement('input')
            el.id = id
            return el
        }
        const subject = document.createElement('md-input')
        document.body.replaceChildren(
            field('before'),
            subject,
            field('after')
        )
        document.getElementById('before')!.focus()
    })
    const stop = () => page.evaluate(() => {
        const at = document.activeElement
        if (at?.closest('md-input > [role="toolbar"]')) return 'toolbar'
        if (at?.matches('md-input > markdown-area')) return 'editor'
        return at?.id ?? ''
    })
    const way:Stop[] = ['toolbar', 'editor', 'after']
    const back:Stop[] = ['editor', 'toolbar', 'before']

    for (const [i, presses] of visits.entries()) {
        const forward = i % 2 === 0
        for (const want of forward ? way : back) {
            await page.keyboard.press(forward ? 'Tab' : 'Shift+Tab')
            assert.equal(await stop(), want, `visit ${i + 1}`)
            if (want !== 'toolbar') continue
            for (const arrow of presses) {
                await page.keyboard.press(arrow)
                assert.equal(await stop(), 'toolbar', `after ${arrow}`)
            }
        }
    }
})

test('editing-surface-is-reachable-reached', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.ok(attempts > 0, 'the exploring property ran')
    assert.ok(
        successes > 0,
        `no keyboard route changed an md-input in ${attempts} attempts`
    )
})
