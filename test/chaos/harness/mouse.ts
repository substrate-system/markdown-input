import type { Browser, Page } from 'playwright'

/**
 * Real mouse input that lands where it is aimed.
 *
 * WebKit on macOS keeps its headless window far off the screen, and on
 * some machines it reports a press at a scaled and shifted point, on any
 * page. The error is the same for every press, so it is measured once
 * per browser, on a page of its own, and taken out again. In a browser
 * without the fault the measured scale is 1 and the shift is 0.
 */

interface Axis {
    scale:number;
    shift:number;
}

interface Point {
    x:number;
    y:number;
}

const measured = new WeakMap<Browser, Promise<{ x:Axis, y:Axis }>>()

const NEAR:Point = { x: 100, y: 100 }
const FAR:Point = { x: 500, y: 500 }

async function measure (browser:Browser):Promise<{ x:Axis, y:Axis }> {
    const context = await browser.newContext()
    try {
        const page = await context.newPage()
        const press = async (at:Point):Promise<Point> => {
            await page.evaluate(() => {
                (window as any).pressed = new Promise(resolve => {
                    window.addEventListener('mousedown', ev => {
                        resolve({ x: ev.clientX, y: ev.clientY })
                    }, { once: true })
                })
            })
            await page.mouse.move(at.x, at.y)
            await page.mouse.down()
            await page.mouse.up()
            return page.evaluate(() => (window as any).pressed)
        }
        const near = await press(NEAR)
        const far = await press(FAR)
        const axis = (key:'x'|'y'):Axis => {
            const scale = (far[key] - near[key]) / (FAR[key] - NEAR[key])
            return { scale, shift: near[key] - scale * NEAR[key] }
        }
        return { x: axis('x'), y: axis('y') }
    } finally {
        await context.close()
    }
}

/** Move the mouse to the middle of the first box of an element. */
export async function pointAt (page:Page, selector:string):Promise<void> {
    const browser = page.context().browser()
    if (!browser) throw new Error('the page has no browser')
    if (!measured.has(browser)) measured.set(browser, measure(browser))
    const { x, y } = await measured.get(browser)!

    const to = await page.evaluate(selector => {
        const el = document.querySelector(selector)
        if (!el) throw new Error(`no element for ${selector}`)
        el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        const box = Array.from(el.getClientRects())
            .find(rect => rect.width > 0 && rect.height > 0)
        if (!box) throw new Error(`${selector} has no box`)
        return {
            x: box.left + box.width / 2,
            y: box.top + box.height / 2
        }
    }, selector)
    await page.mouse.move(
        (to.x - x.shift) / x.scale,
        (to.y - y.shift) / y.scale
    )
}
