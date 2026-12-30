import { expect, test } from '@playwright/test'

const fixture = '/e2e/fixtures/callout.html?custom'

test('switches custom variants in Editor.js and reloads only the saved content and code', async ({ page }) => {
    await page.goto(fixture + '&variants=note,homework,success&defaultVariant=homework')
    await page.evaluate(async () => {
        await window.editor.isReady
        await window.editor.blocks.insert('calloutBlock', {}, undefined, 1)
    })
    const blocks = page.locator('#editorjs [id-code]')
    const block = blocks.last()
    const title = block.getByRole('textbox', { name: 'Callout title' })
    const body = block.getByRole('textbox', { name: 'Callout text' })
    await expect(blocks.first().locator('span')).toHaveText('📝')
    await expect(block).toHaveAttribute('id-code', 'homework')
    await expect(title).toHaveAttribute('placeholder', 'Read & review')
    const text = '<b>Read</b><br><i>Practice</i>'
    await page.evaluate(async (text) => {
        const block = window.editor.blocks.getBlockByIndex(1)
        await window.editor.blocks.update(block.id, { text })
    }, text)
    await expect(body).toHaveJSProperty('innerHTML', text)
    await title.fill('Chapter 1')

    for (const [code, icon] of [['success', '✓'], ['note', '📝'], ['homework', '📚']]) {
        await body.click()
        await page.locator('.ce-toolbar__settings-btn').click()
        const items = page.locator('[data-item-name^="colored-info-"]')
        await expect(items).toHaveText(['📝Заметка', '📚Read & review', '✓Done <b>today</b>'])
        await expect(items.locator('b')).toHaveCount(0)
        await page.locator(`[data-item-name="colored-info-${code}"]`).click()
        await expect(block).toHaveAttribute('id-code', code)
        await expect(block.locator('span')).toHaveText(icon)
        await expect(title).toHaveValue('Chapter 1')
        await expect(body).toHaveJSProperty('innerHTML', text)
        if (code === 'note') {
            await expect(block).toHaveCSS('background-color', 'rgb(242, 246, 254)')
        }
    }

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toHaveLength(2)
    expect(saved[1].data).toEqual({ id: saved[1].id, code: 'homework', title: 'Chapter 1', text })
    await page.goto(fixture + '&variants=tip')
    await page.evaluate(() => window.editor.isReady)
    await expect(block.locator('span')).toHaveText('📚')
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)

    await page.goto('/e2e/fixtures/callout.html')
    await page.evaluate(() => window.editor.isReady)
    await expect(block).toHaveAttribute('id-code', 'note')
    await expect(block.locator('svg')).toHaveCount(1)
    expect(await page.evaluate(async () => (await window.editor.save()).blocks[1].data))
        .toEqual({ ...saved[1].data, code: 'note' })
})

for (const appearance of ['minimal', 'card']) {
    test(`scopes custom variants and theme colors to one ${appearance} editor in both modes`, async ({ page }) => {
        await page.goto(fixture + `&appearance=${appearance}&secondEditor=${appearance}`)
        await page.evaluate(async () => {
            for (const editor of [window.editor, window.secondEditor]) {
                await editor.isReady
                await editor.blocks.render({
                    blocks: [{ type: 'calloutBlock', data: { code: 'homework', text: '<i>Practice</i>' } }],
                })
            }
        })
        const custom = page.locator('#editorjs [id-code]')
        const plain = page.locator('#second-editor [id-code]')
        for (const readOnly of [false, true]) {
            if (readOnly) {
                await page.evaluate(() => Promise.all([
                    window.editor.readOnly.toggle(true), window.secondEditor.readOnly.toggle(true),
                ]))
                await expect(custom.locator('h3')).toHaveText('Read & review')
            } else {
                await expect(custom.locator('textarea')).toHaveAttribute('placeholder', 'Read & review')
            }
            await expect(custom).toHaveAttribute('id-code', 'homework')
            await expect(custom.locator('span')).toHaveText('📚')
            await expect(custom.locator('i')).toHaveText('Practice')
            await expect(custom).toHaveCSS('border-top-left-radius', appearance === 'card' ? '15px' : '3px')
            await expect(plain).toHaveAttribute('id-code', 'note')
            await expect(plain.locator('svg')).toHaveCount(1)
            for (const scheme of ['light', 'dark']) {
                await page.evaluate((scheme) => { document.body.style.colorScheme = scheme }, scheme)
                const dark = scheme === 'dark'
                await expect(custom.locator('span')).toHaveCSS('color', dark ? 'rgb(234, 202, 255)' : 'rgb(81, 32, 128)')
                await expect(custom).toHaveCSS('background-color', dark ? 'rgb(48, 32, 64)' : 'rgb(250, 245, 255)')
            }
        }
        await page.locator('#editorjs').evaluate((holder) => {
            holder.style.setProperty('--editorjs-callout-homework-accent', '#eeeeff')
            holder.style.setProperty('--editorjs-callout-homework-surface', '#112233')
        })
        await expect(custom.locator('span')).toHaveCSS('color', 'rgb(238, 238, 255)')
        await expect(custom).toHaveCSS('background-color', 'rgb(17, 34, 51)')
    })
}
