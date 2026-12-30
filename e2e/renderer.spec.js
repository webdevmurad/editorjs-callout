import { expect, test } from '@playwright/test'
import { renderCallout } from 'editorjs-callout/renderer'

const options = {
    customVariants: [{
        code: 'homework', title: 'Homework', icon: '📚',
        accent: 'light-dark(#512080, #eacaff)', surface: 'light-dark(#faf5ff, #302040)',
    }],
    translations: { Совет: 'Tip', Homework: 'Read & review' },
}
const data = ['note', 'tip', 'warning', 'example', 'prohibition', 'homework'].map((code) => ({
    id: 'legacy', code, title: code === 'warning' ? 'A <title> & B' : undefined,
    text: '<b>One</b><br><em>Two</em> <a href="/guide">Guide</a><div>Three</div>',
}))

for (const appearance of ['minimal', 'card']) {
    test(`matches read-only Callouts in Node and the browser for ${appearance}`, async ({ page }) => {
        await page.goto('/e2e/fixtures/renderer.html')
        const config = { ...options, appearance }
        const server = data.map((item) => renderCallout(item, config)).join('')
        await page.evaluate(({ data, config, server }) => {
            document.querySelector('#server').innerHTML = server
            document.querySelector('#browser').innerHTML = data.map((item) => window.renderCallout(item, config)).join('')
        }, { data, config, server })
        await expect(page.locator('[id-code]')).toHaveCount(data.length * 2)
        await expect(page.locator('[id-code][id], [id-code] [id], [contenteditable], textarea, button')).toHaveCount(0)
        expect(await page.evaluate(() => typeof window.EditorJS)).toBe('undefined')

        // Only load the editor tool for the reference, after checking the standalone page.
        await page.evaluate(async ({ data, config }) => {
            const { CalloutBlock } = await window.loadReference()
            const api = { i18n: { t: (key) => config.translations[key] ?? key } }
            for (const item of data) {
                const tool = new CalloutBlock({ data: item, api, config, readOnly: true, block: { id: 'reference' } })
                document.querySelector('#reference').append(tool.render())
            }
        }, { data, config })

        for (const scheme of ['light', 'dark']) {
            await page.evaluate((scheme) => { document.body.style.colorScheme = scheme }, scheme)
            const snapshot = (selector) => page.locator(selector + ' [id-code]').evaluateAll((blocks) =>
                blocks.map((block) => ({
                    code: block.getAttribute('id-code'),
                    classes: [...block.classList].sort(),
                    icon: block.querySelector('span').innerHTML,
                    heading: block.querySelector('h3').textContent,
                    body: block.lastChild.firstChild.innerHTML,
                    color: getComputedStyle(block.querySelector('span')).color,
                    surface: getComputedStyle(block).backgroundColor,
                    radius: getComputedStyle(block).borderTopLeftRadius,
                })))
            const reference = await snapshot('#reference')
            expect(await snapshot('#server')).toEqual(reference)
            expect(await snapshot('#browser')).toEqual(reference)
        }
        await page.evaluate(() => document.body.style.setProperty('--editorjs-callout-homework-accent', '#eeeeff'))
        for (const root of ['#server', '#browser']) {
            await expect(page.locator(root + ' [id-code="homework"] span')).toHaveCSS('color', 'rgb(238, 238, 255)')
        }
    })
}

test('displays untrusted labels as text and removes unsafe attributes and links', async ({ page }) => {
    await page.goto('/e2e/fixtures/renderer.html')
    const data = {
        code: 'tip',
        text: '<a href="java&#x09;script:void(0)">Bad</a><img src="x"><a href="/docs" id="dup">Good</a>',
    }
    const options = { translations: { Совет: '<b>Tip</b>' }, icons: { tip: '<i>!</i>' } }
    await page.evaluate(({ data, options, server }) => {
        document.querySelector('#server').innerHTML = server
        document.querySelector('#browser').innerHTML = window.renderCallout(data, options)
    }, { data, options, server: renderCallout(data, options) })
    await expect(page.locator('h3')).toHaveText(['<b>Tip</b>', '<b>Tip</b>'])
    await expect(page.locator('span')).toHaveText(['<i>!</i>', '<i>!</i>'])
    await expect(page.locator('b, i, img, #dup')).toHaveCount(0)
    await expect(page.getByRole('link')).toHaveText(['Good', 'Good'])
})
