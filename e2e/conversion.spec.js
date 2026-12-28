import { expect, test } from '@playwright/test'

async function convert(page, source, target) {
    await source.click({ position: { x: 4, y: 4 } })
    await page.locator('.ce-toolbar__settings-btn').click()
    const menu = page.locator('.ce-settings')
    await menu.locator('[data-item-name="convert-to"]').click()
    await menu.locator(`[data-item-name="${target}"]`).click()
    await expect(source).toHaveCount(0)
}

async function saveAndReload(page, expected) {
    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data.blocks
    })
    expect(saved).toMatchObject([expected])
    await page.reload()
    await page.evaluate(() => window.editor.isReady)
    expect(await page.evaluate(async () => (await window.editor.save()).blocks)).toEqual(saved)
}

for (const { scenario, title, prefix } of [
    { scenario: 'without a custom title', title: '', prefix: '' },
    { scenario: 'with a plain-text title', title: 'Review <b>this</b> & more', prefix: 'Review &lt;b&gt;this&lt;/b&gt; &amp; more<br>' },
]) {
    test(`converts a paragraph to a Callout and back ${scenario} through the settings menu`, async ({ page }) => {
        await page.goto('/e2e/fixtures/callout.html?variants=tip,warning&defaultVariant=warning')
        const text = '<b>Save</b> an <i>extra</i> copy<br>Read the <a href="https://example.com/guide">guide</a>.'
        await page.evaluate(async (text) => {
            await window.editor.isReady
            await window.editor.blocks.render({ blocks: [{ type: 'paragraph', data: { text } }] })
        }, text)

        const paragraph = page.locator('.ce-paragraph')
        const body = page.getByRole('textbox', { name: 'Callout text' })
        const heading = page.getByRole('textbox', { name: 'Callout title' })
        await convert(page, paragraph, 'calloutBlock')
        await expect(heading).toHaveValue('')
        await expect(heading).toHaveAttribute('placeholder', 'Важно')
        if (title) {
            await heading.fill(title)
        }
        await saveAndReload(page, { type: 'calloutBlock', data: { code: 'warning', text, ...(title ? { title } : {}) } })
        await expect(heading).toHaveValue(title)
        await expect(body).toHaveJSProperty('innerHTML', text)

        await convert(page, body, 'paragraph')
        await saveAndReload(page, { type: 'paragraph', data: { text: prefix + text } })
        await expect(paragraph).toHaveJSProperty('innerHTML', prefix + text)
        await expect(paragraph.locator('a')).toHaveAttribute('href', 'https://example.com/guide')
    })
}
