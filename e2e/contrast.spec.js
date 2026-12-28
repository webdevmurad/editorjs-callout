import { expect, test } from '@playwright/test'

const variants = ['note', 'tip', 'warning', 'example', 'prohibition']

function luminance(color) {
    const [red, green, blue] = color.match(/\d+(?:\.\d+)?/g).map((value) => {
        const channel = Number(value) / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

for (const [scheme, appearance] of [
    ['light', 'minimal'], ['light', 'card'], ['dark', 'minimal'], ['dark', 'card'],
]) {
    test(`maintains ${appearance} Callout text contrast on a ${scheme} host in both editor modes`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme === 'dark' ? 'light' : 'dark' })
        await page.goto(`/e2e/fixtures/callout.html?appearance=${appearance}`)
        const callouts = page.locator('#editorjs [id-code]')
        await expect(callouts).toHaveCount(1)
        await page.evaluate(async ({ scheme, variants }) => {
            document.body.style.colorScheme = scheme
            document.body.style.color = scheme === 'dark' ? '#e5e7eb' : '#172033'
            document.body.style.backgroundColor = scheme === 'dark' ? '#111827' : '#ffffff'
            await window.editor.isReady
            await window.editor.blocks.render({
                blocks: variants.map((code) => ({
                    type: 'calloutBlock',
                    data: { code, title: code, text: 'Callout text <a href="https://example.com/">with a link</a>' },
                })),
            })
        }, { scheme, variants })

        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => window.editor.readOnly.toggle(true))
            }
            await expect(callouts).toHaveCount(variants.length)
            const editableBodies = page.getByRole('textbox', { name: 'Callout text', exact: true })
            await expect(editableBodies).toHaveCount(readOnly ? 0 : variants.length)

            const palettes = await callouts.evaluateAll((blocks) => blocks.map((block) => ({
                code: block.getAttribute('id-code'),
                surface: getComputedStyle(block).backgroundColor,
                body: getComputedStyle(block.querySelector('[contenteditable]')).color,
                link: getComputedStyle(block.querySelector('a')).color,
                title: getComputedStyle(block.querySelector('textarea') ?? block.querySelector('h3')).color,
            })))
            expect(palettes.map(({ code }) => code)).toEqual(variants)

            for (const { code, surface, body, link, title } of palettes) {
                const context = `${scheme} host, ${code}, ${readOnly ? 'read-only' : 'editing'}`
                const background = luminance(surface)
                for (const [part, color] of Object.entries({ body, link, title })) {
                    const foreground = luminance(color)
                    const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
                    expect(ratio, `${context}: ${part} contrast`).toBeGreaterThanOrEqual(4.5)
                }
                expect(luminance(body) > background, `${context}: light text on a dark surface`).toBe(scheme === 'dark')
            }
        }
    })
}
