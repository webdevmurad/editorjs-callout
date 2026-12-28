import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { checkBudget, measureOutput } from '../scripts/size/measure.mjs'

test('the 18 KiB gzip budget is inclusive and checked in bytes', () => {
    checkBudget(18432)
    assert.throws(() => checkBudget(18433), /exceeds the gzip budget/)
})

const entry = { type: 'chunk', fileName: 'entry.js', code: 'new EditorJS()' }
const styles = { type: 'asset', fileName: 'style.css', source: '.callout{display:flex}' }

test('each JS and CSS file is compressed separately and other assets are ignored', () => {
    const chunk = { type: 'chunk', fileName: 'async.js', code: 'export const value = 42' }
    const theme = { type: 'asset', fileName: 'theme.css', source: Buffer.from('body{color:red}') }
    const output = [
        entry, chunk, styles, theme,
        { type: 'asset', fileName: 'entry.js.map', source: '{}' },
        { type: 'asset', fileName: 'demo.gif', source: 'ignored' },
    ]
    const gzip = source => gzipSync(source, { level: 9 }).length
    const js = gzip(entry.code) + gzip(chunk.code)
    const css = gzip(styles.source) + gzip(theme.source)
    assert.deepEqual(measureOutput(output), { js, css, total: js + css })
})

test('both builds need JavaScript and the Callout build also needs CSS', () => {
    assert.equal(measureOutput([entry]).css, 0)
    assert.throws(() => measureOutput([styles]), /Missing JavaScript/)
    assert.throws(() => measureOutput([{ ...entry, code: '' }]), /Missing JavaScript/)
    assert.throws(() => measureOutput([entry], { requireCss: true }), /Missing Callout CSS/)
    assert.throws(() => measureOutput([entry, { ...styles, source: '' }], { requireCss: true }), /Missing Callout CSS/)
})
