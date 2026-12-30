import DOMPurify, { type Config as DOMPurifyConfig } from 'dompurify'
import { textSanitizerRules } from './shared.js'

function textSanitizerOptions(): DOMPurifyConfig {
    const rules = textSanitizerRules()

    return {
        ALLOWED_TAGS: Object.keys(rules),
        ALLOWED_ATTR: [],
        ADD_ATTR: (name, tag) => rules[tag]?.[name] === true,
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false,
    }
}

function adjacentContent(element: Element, direction: 'previousSibling' | 'nextSibling'): ChildNode | null {
    let sibling = element[direction]
    while (sibling?.nodeType === element.TEXT_NODE && /^[\t\n\f\r ]*$/.test(sibling.textContent ?? '')) {
        sibling.remove()
        sibling = element[direction]
    }
    return sibling
}

function flattenBlocks(fragment: DocumentFragment, selector: string): void {
    const document = fragment.ownerDocument
    // Process children before their containers so adjacent blocks share a single break.
    for (const block of Array.from(fragment.querySelectorAll(selector)).reverse()) {
        const previous = adjacentContent(block, 'previousSibling')
        const next = adjacentContent(block, 'nextSibling')
        if (block.matches('th, td')) {
            if (previous) {
                block.before(' · ')
            }
            block.replaceWith(...block.childNodes)
            continue
        }

        if (previous && previous.nodeName !== 'BR') {
            block.before(document.createElement('br'))
        }
        if (next && next.nodeName !== 'BR') {
            block.after(document.createElement('br'))
        }
        if ((previous || next) && block.innerHTML.trim() === '<br>') {
            block.remove()
            continue
        }
        // The boundary above already supplies a break after this line.
        if (next && block.lastChild?.nodeName === 'BR') {
            block.lastChild.remove()
        }
        block.replaceWith(...block.childNodes)
    }
}

const importedBlockTags = ['p', 'ul', 'ol', 'li', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']
const importedBlockSelector = importedBlockTags.join(',')

export function sanitizeBlockHtml(html: string, source: 'inline' | 'stored'): DocumentFragment | null {
    const fragment = DOMPurify.sanitize(html, {
        ...textSanitizerOptions(),
        ADD_TAGS: importedBlockTags,
        RETURN_DOM_FRAGMENT: true,
    })
    // Keep Editor.js div-based lines intact unless there are imported blocks to flatten.
    if (fragment && (source === 'inline' || fragment.querySelector(importedBlockSelector))) {
        flattenBlocks(fragment, `div,${importedBlockSelector}`)
    }
    return fragment
}

export function sanitizeText(text: string): string {
    return DOMPurify.sanitize(text, textSanitizerOptions())
}
