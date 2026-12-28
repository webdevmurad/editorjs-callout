import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'

export const budget = 18 * 1024

export function measureOutput(output, { requireCss = false } = {}) {
    let js = 0
    let css = 0
    for (const file of output) {
        if (file.type === 'chunk' && file.code.trim()) {
            js += gzipSync(file.code, { level: 9 }).length
        } else if (file.fileName.endsWith('.css') && file.source.length) {
            css += gzipSync(file.source, { level: 9 }).length
        }
    }

    assert(js > 0, 'Missing JavaScript output')
    assert(!requireCss || css > 0, 'Missing Callout CSS output')
    return { js, css, total: js + css }
}

export function checkBudget(increase) {
    assert(increase <= budget, `Callout exceeds the gzip budget by ${increase - budget} bytes`)
}
