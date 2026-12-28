import { expect, test } from '@playwright/test'

const variants = ['note', 'tip', 'warning', 'example', 'prohibition']

function styles(holder) {
    return holder.locator('[id-code]').evaluateAll((blocks) => blocks.map((block) => {
        const style = getComputedStyle(block)
        return {
            code: block.getAttribute('id-code'),
            padding: style.padding,
            radius: style.borderTopLeftRadius,
            surface: style.backgroundColor,
            border: style.borderInlineStartColor,
            title: getComputedStyle(block.querySelector('textarea') ?? block.querySelector('h3')).color,
            link: getComputedStyle(block.querySelector('a')).color,
        }
    }))
}

for (const scheme of ['light', 'dark']) {
    test(`scopes Callout style overrides to one ${scheme} editor in both modes`, async ({ page }) => {
        await page.goto('/e2e/fixtures/callout.html?secondEditor')
        await page.evaluate(async ({ scheme, variants }) => {
            document.body.style.colorScheme = scheme
            for (const editor of [window.editor, window.secondEditor]) {
                await editor.isReady
                await editor.blocks.render({
                    blocks: variants.map((code) => ({
                        type: 'calloutBlock',
                        data: { code, title: code, text: '<a href="https://example.com/">Link</a>' },
                    })),
                })
            }
        }, { scheme, variants })

        const editor = page.locator('#editorjs')
        const sibling = page.locator('#second-editor')
        const defaults = await styles(sibling)
        expect(defaults.map(({ code }) => code)).toEqual(variants)
        for (const block of defaults) {
            expect(block).toMatchObject({ padding: '14px 16px', radius: '10px' })
        }

        await editor.evaluate((holder, variants) => {
            holder.style.setProperty('--editorjs-callout-padding', '12px 20px')
            holder.style.setProperty('--editorjs-callout-border-radius', '6px')
            variants.forEach((code, i) => {
                const prefix = `--editorjs-callout-${code}`
                holder.style.setProperty(`${prefix}-accent`, `light-dark(rgb(10, 50, ${i}), rgb(200, 250, ${i}))`)
                holder.style.setProperty(`${prefix}-surface`, `light-dark(rgb(240, 250, ${i}), rgb(10, 20, ${i}))`)
            })
        }, variants)

        const expected = variants.map((code, i) => {
            const accent = scheme === 'light' ? `rgb(10, 50, ${i})` : `rgb(200, 250, ${i})`
            const surface = scheme === 'light' ? `rgb(240, 250, ${i})` : `rgb(10, 20, ${i})`
            return { code, padding: '12px 20px', radius: '6px', surface, border: accent, title: accent, link: accent }
        })
        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => Promise.all([
                    window.editor.readOnly.toggle(true),
                    window.secondEditor.readOnly.toggle(true),
                ]))
            }
            await expect(editor.locator('textarea')).toHaveCount(readOnly ? 0 : variants.length)
            expect(await styles(editor)).toEqual(expected)
            expect(await styles(sibling)).toEqual(defaults)
        }
    })
}
