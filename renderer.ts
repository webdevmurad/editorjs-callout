import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'
import { createRenderer, safeLink } from './render.js'
import { escapeText, textSanitizerRules } from './shared.js'

export type { RenderCalloutOptions } from './render.js'
export type { CalloutBlockData, CalloutVariant } from './shared.js'

const rules = textSanitizerRules()
const discard = new Set(['script', 'style', 'template', 'iframe', 'object', 'noscript', 'textarea', 'title'])

// Parse entities and malformed HTML before filtering. Never copy raw markup or attributes.
function inlineHtml(text: string): string {
    const stack: (DefaultTreeAdapterTypes.ChildNode | string)[] = parseFragment(text).childNodes.reverse()
    let html = ''
    while (stack.length) {
        const node = stack.pop()!
        if (typeof node === 'string') {
            html += node
            continue
        }
        if ('value' in node) {
            html += escapeText(node.value)
            continue
        }
        if (!('tagName' in node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || discard.has(node.tagName)) {
            continue
        }
        const tag = node.tagName
        if (tag === 'br') {
            html += '<br>'
            continue
        }
        if (Object.hasOwn(rules, tag)) {
            const href = tag === 'a' && node.attrs.find(({ name }) => name === 'href')?.value
            const attr = href && safeLink(href) ? ` href="${escapeText(href).replaceAll('"', '&quot;')}"` : ''
            html += `<${tag}${attr}>`
            stack.push(`</${tag}>`)
        }
        // Visit children in document order without relying on the call stack.
        for (let i = node.childNodes.length - 1; i >= 0; i--) {
            stack.push(node.childNodes[i])
        }
    }
    return html
}

export const renderCallout = createRenderer(inlineHtml)
