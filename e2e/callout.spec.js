import { expect, test } from '@playwright/test'

test('saves and reloads a callout edited in Editor.js', async ({ page }) => {
    await page.goto('/e2e/fixtures/callout.html')
    const body = page.getByRole('textbox', { name: 'Callout text', exact: true })
    const title = page.getByRole('textbox', { name: 'Callout title', exact: true })

    await body.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    await page.getByText('Tip', { exact: true }).click()
    await expect(title).toHaveAttribute('placeholder', 'Tip')

    await title.fill('Edited title')
    await body.fill('First line')
    await body.press('End')
    await body.press('Enter')
    await page.keyboard.insertText('Second line')
    await expect(body).toHaveJSProperty('innerText', 'First line\nSecond line')

    const saved = await page.evaluate(async () => {
        const data = await window.editor.save()
        sessionStorage.setItem('saved-callout', JSON.stringify(data))
        return data
    })
    expect(saved.blocks).toHaveLength(1)
    expect(saved.blocks[0]).toMatchObject({
        type: 'calloutBlock',
        data: {
            code: 'tip',
            title: 'Edited title',
            text: expect.stringMatching(/^First line(?:<br>Second line|<div>Second line<\/div>)$/),
        },
    })

    await page.reload()
    await expect(title).toHaveValue('Edited title')
    await expect(title).toHaveAttribute('placeholder', 'Tip')
    await expect(body).toHaveJSProperty('innerText', 'First line\nSecond line')
})
