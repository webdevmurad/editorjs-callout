import { createRenderer, safeLink } from './render.js'
import { sanitizeBlockHtml } from './sanitize.js'

export const renderCallout = createRenderer((text) => {
    const fragment = sanitizeBlockHtml(text, 'stored')
    if (!fragment) {
        return ''
    }
    for (const link of fragment.querySelectorAll('a[href]')) {
        const href = link.getAttribute('href')
        if (!href || !safeLink(href)) {
            link.removeAttribute('href')
        }
    }
    const body = document.createElement('div')
    body.append(fragment)
    return body.innerHTML
})
