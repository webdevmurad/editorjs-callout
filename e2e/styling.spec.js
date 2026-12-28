import { expect, test } from '@playwright/test'

const variants = ['note', 'tip', 'warning', 'example', 'prohibition']

function styles(holder) {
    return holder.locator('[id-code]').evaluateAll((blocks) => blocks.map((block) => {
        const style = getComputedStyle(block)
        return {
            code: block.getAttribute('id-code'),
            padding: style.padding,
            radius: style.borderStartStartRadius,
            surface: style.backgroundColor,
            border: style.borderInlineStartColor,
            stripe: style.borderInlineStartWidth,
            icon: getComputedStyle(block.querySelector('svg')).color,
            title: getComputedStyle(block.querySelector('textarea') ?? block.querySelector('h3')).color,
            link: getComputedStyle(block.querySelector('a')).color,
        }
    }))
}

for (const scheme of ['light', 'dark']) {
    test(`scopes Minimal and Card styles to each ${scheme} editor in both modes`, async ({ page }) => {
        await page.goto('/e2e/fixtures/callout.html?secondEditor=card')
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

        const minimal = page.locator('#editorjs')
        const card = page.locator('#second-editor')
        const minimalDefaults = await styles(minimal)
        const cardDefaults = await styles(card)
        expect(cardDefaults.map(({ code }) => code)).toEqual(variants)
        expect(minimalDefaults.map(({ code }) => code)).toEqual(variants)
        for (const block of minimalDefaults) {
            expect(block).toMatchObject({ stripe: '3px', radius: '3px', title: block.icon, border: block.icon })
        }
        for (const block of cardDefaults) {
            expect(block).toMatchObject({
                stripe: '1px', radius: '15px', surface: cardDefaults[0].surface,
                title: cardDefaults[0].title, border: cardDefaults[0].border,
            })
        }

        await minimal.evaluate((holder, variants) => {
            holder.style.setProperty('--editorjs-callout-padding', '12px 20px')
            holder.style.setProperty('--editorjs-callout-border-radius', '6px')
            variants.forEach((code, i) => {
                const prefix = `--editorjs-callout-${code}`
                holder.style.setProperty(`${prefix}-accent`, `light-dark(rgb(10, 50, ${i}), rgb(200, 250, ${i}))`)
                holder.style.setProperty(`${prefix}-surface`, `light-dark(rgb(240, 250, ${i}), rgb(10, 20, ${i}))`)
            })
        }, variants)
        expect(await styles(card)).toEqual(cardDefaults)

        const expected = variants.map((code, i) => {
            const accent = scheme === 'light' ? `rgb(10, 50, ${i})` : `rgb(200, 250, ${i})`
            const surface = scheme === 'light' ? `rgb(240, 250, ${i})` : `rgb(10, 20, ${i})`
            return {
                code, padding: '12px 20px', radius: '6px', surface, stripe: '3px',
                border: accent, title: accent, link: accent, icon: accent,
            }
        })
        await card.evaluate((holder, variants) => {
            holder.style.setProperty('--editorjs-callout-padding', '8px')
            holder.style.setProperty('--editorjs-callout-border-radius', '2px')
            variants.forEach((code, i) => {
                holder.style.setProperty(`--editorjs-callout-${code}-accent`, `rgb(20, 40, ${i})`)
                holder.style.setProperty(`--editorjs-callout-${code}-surface`, `rgb(220, 230, ${i})`)
            })
        }, variants)
        const expectedCard = cardDefaults.map((block, i) => ({
            ...block, padding: '8px', radius: '2px', surface: `rgb(220, 230, ${i})`,
            link: `rgb(20, 40, ${i})`, icon: `rgb(20, 40, ${i})`,
        }))
        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => Promise.all([
                    window.editor.readOnly.toggle(true),
                    window.secondEditor.readOnly.toggle(true),
                ]))
            }
            await expect(minimal.locator('textarea')).toHaveCount(readOnly ? 0 : variants.length)
            await expect(card.locator('textarea')).toHaveCount(readOnly ? 0 : variants.length)
            expect(await styles(minimal)).toEqual(expected)
            expect(await styles(card)).toEqual(expectedCard)
        }
    })
}

test('keeps appearance out of saved blocks when changing variants and layouts', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html?appearance=card&variants=warning,tip&defaultVariant=tip')
    await page.evaluate(() => window.editor.isReady)
    const blocks = page.locator('#editorjs [id-code]')
    await expect(blocks.first()).toHaveCSS('border-radius', '15px')
    await page.evaluate(() => {
        window.editor.blocks.insert('calloutBlock', {}, undefined, 1)
    })
    await expect(blocks.last()).toHaveAttribute('id-code', 'tip')
    await expect(blocks.last()).toHaveCSS('border-radius', '15px')
    const body = blocks.last().getByRole('textbox', { name: 'Callout text' })
    await body.fill('Saved body')
    await body.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    await page.locator('[data-item-name="colored-info-warning"]').click()
    await expect(blocks.last()).toHaveAttribute('id-code', 'warning')
    await expect(blocks.last()).toHaveCSS('border-radius', '15px')

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    for (const { data } of saved) {
        expect(data).not.toHaveProperty('appearance')
    }
    for (const appearance of ['minimal', 'unknown', 'card']) {
        await page.goto(`/e2e/fixtures/callout.html?appearance=${appearance}`)
        await page.evaluate(() => window.editor.isReady)
        await expect(blocks).toHaveCount(2)
        for (const block of await blocks.all()) {
            await expect(block).toHaveCSS('border-inline-start-width', appearance === 'card' ? '1px' : '3px')
        }
        expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)
    }
})

for (const appearance of ['minimal', 'card']) {
    test(`wraps long ${appearance} content beside the icon on narrow screens`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 })
        await page.goto(`/e2e/fixtures/callout.html?appearance=${appearance}`)
        const block = page.locator('#editorjs [id-code]')
        const title = block.locator('textarea')
        const body = block.getByRole('textbox', { name: 'Callout text' })
        await title.fill('LongTitle'.repeat(12))
        await expect(title).toHaveCSS('outline-style', 'solid')
        await title.press('Enter')
        await expect(body).toHaveCSS('outline-style', 'solid')
        await body.fill('LongText'.repeat(12))

        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => window.editor.readOnly.toggle(true))
            }
            const layout = await block.evaluate((element) => {
                const heading = element.querySelector('textarea') ?? element.querySelector('h3')
                const text = element.querySelector('[contenteditable]')
                const icon = element.querySelector('svg')
                const titleRect = heading.getBoundingClientRect()
                const bodyRect = text.getBoundingClientRect()
                return {
                    iconWidth: icon.getBoundingClientRect().width,
                    tileWidth: icon.parentElement.getBoundingClientRect().width,
                    iconBeforeTitle: icon.parentElement.getBoundingClientRect().right <= titleRect.left,
                    aligned: titleRect.left === bodyRect.left,
                    gap: bodyRect.top - titleRect.bottom,
                    wraps: [heading, text].every((field) => field.clientHeight > 30 && field.scrollHeight <= field.clientHeight + 1),
                    fits: [element, heading, text].every((field) => field.scrollWidth <= field.clientWidth + 1),
                }
            })
            expect(layout).toEqual({
                iconWidth: appearance === 'card' ? 22 : 20,
                tileWidth: appearance === 'card' ? 36 : 20,
                iconBeforeTitle: true, aligned: true, gap: 4, wraps: true, fits: true,
            })
        }
    })
}
