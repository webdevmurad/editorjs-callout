import type { API, BlockTool, BlockToolConstructorOptions, SanitizerConfig } from '@editorjs/editorjs'
import DOMPurify, { type Config as DOMPurifyConfig } from 'dompurify'

import { calloutBlockIcon } from './assets/blockIcon'
import { BLOCKS_SECTION } from './sections'
import styles from './callout-block.module.css'

export const CALLOUT_BLOCK_TYPE = 'calloutBlock'

export type CalloutBlockData = {
    id?: string | null
    code?: string | null
    title?: string | null
    text?: string
}

export type CalloutBlockConfig = {
    placeholder?: string
    defaultVariant?: Section['code']
    variants?: readonly Section['code'][]
}

type Section = (typeof BLOCKS_SECTION)[number]

let nextDomId = 1

function createDomId(): string {
    let id: string
    do {
        id = `editorjs-callout-${nextDomId++}`
    } while (document.getElementById(id))
    return id
}

function singleLineTitle(title: string): string {
    return title.replace(/[\r\n]+/g, ' ')
}

function syncTitleLayout(heading: HTMLElement, input: HTMLTextAreaElement): void {
    heading.dataset.title = input.value || input.placeholder
}

function textSanitizerRules(): Record<string, Record<string, true>> {
    return {
        a: { href: true },
        b: {},
        br: {},
        div: {},
        em: {},
        i: {},
        span: {},
        strong: {},
    }
}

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

function sanitizeBlockHtml(html: string, source: 'paste' | 'stored'): DocumentFragment | null {
    const blockTags = source === 'paste'
        ? ['div', 'p', 'ul', 'ol', 'li', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']
        : ['div', 'p']
    const fragment = DOMPurify.sanitize(html, {
        ...textSanitizerOptions(),
        ADD_TAGS: blockTags,
        RETURN_DOM_FRAGMENT: true,
    })
    // Leave existing Editor.js line markup intact when no stored paragraphs need converting.
    if (fragment && (source === 'paste' || fragment.querySelector('p'))) {
        flattenBlocks(fragment, blockTags.join(','))
    }
    return fragment
}

function sanitizePastedHtml(html: string, document: Document): string {
    const fragment = sanitizeBlockHtml(html, 'paste')
    if (!fragment) {
        return ''
    }

    const content = document.createElement('span')
    content.appendChild(fragment)
    return content.textContent?.trim() || content.querySelector('br') ? content.innerHTML : ''
}

function sanitizeText(text: string): string {
    return DOMPurify.sanitize(text, textSanitizerOptions())
}

export class CalloutBlock implements BlockTool {
    private readonly readOnly: boolean
    private readonly i18n: API['i18n']
    private readonly dataId: string
    private readonly initialTitle: string
    private readonly menuSections: readonly Section[]
    private readonly element: HTMLDivElement

    static get toolbox() {
        return {
            icon: calloutBlockIcon,
            title: 'Callout Block',
        }
    }

    static get isReadOnlySupported(): boolean {
        return true
    }

    static get enableLineBreaks(): boolean {
        return true
    }

    static get sanitize(): Record<string, SanitizerConfig> {
        return {
            // Editor.js accepts true for a plain-text field at runtime, but its type omits it.
            title: true as unknown as SanitizerConfig,
            text: textSanitizerRules(),
        }
    }

    constructor({
        data,
        config,
        api,
        readOnly,
        block,
    }: BlockToolConstructorOptions<CalloutBlockData, CalloutBlockConfig>) {
        this.readOnly = readOnly
        this.i18n = api.i18n
        this.initialTitle = typeof data?.title === 'string' ? singleLineTitle(data.title).trim() : ''

        const variants = Array.isArray(config?.variants)
            ? [...new Set(config.variants)]
                .map((code) => this.getSelectedData(code))
                .filter((section) => section !== undefined)
            : []
        this.menuSections = variants.length ? variants : BLOCKS_SECTION

        // Only new blocks (empty data in Editor.js) are limited to the menu choices.
        const isNew = Object.keys(data ?? {}).length === 0
        const section = isNew
            ? this.menuSections.find((item) => item.code === config?.defaultVariant) ?? this.menuSections[0]
            : this.getSelectedData(data?.code) ?? BLOCKS_SECTION[0]
        const legacyId = typeof data?.id === 'string' ? data.id.trim() : ''
        this.dataId = legacyId && legacyId !== 'null' ? legacyId : block.id
        const text = typeof data?.text === 'string' ? data.text : ''
        const placeholder = readOnly ? undefined : this.i18n.t(config?.placeholder ?? '')

        this.element = this.createBlock(section, text, placeholder)
    }

    render(): HTMLDivElement {
        return this.element
    }

    renderSettings() {
        if (this.readOnly) {
            return []
        }

        return this.menuSections.map((section) => ({
            name: `colored-info-${section.code}`,
            title: this.i18n.t(section.headerText),
            icon: section.icon,
            isActive: () => this.element.getAttribute('id-code') === section.code,
            closeOnActivate: true,
            onActivate: () => this.selectedBlock(section.code),
        }))
    }

    save(blockContent: HTMLElement) {
        const content = blockContent.querySelector(`.${styles.ceColoredBlockText}`)
        const titleInput = blockContent.querySelector<HTMLTextAreaElement>(`.${styles.ceColoredBlockTitleInput}`)
        const title = singleLineTitle(titleInput?.value ?? this.initialTitle).trim()

        return {
            id: this.dataId,
            code: blockContent.getAttribute('id-code'),
            ...(title ? { title } : {}),
            // Browsers can leave a placeholder <br> after the last character is deleted.
            text: content?.textContent ? sanitizeText(content.innerHTML) : '',
        }
    }

    selectedBlock(code: string) {
        const section = this.getSelectedData(code)
        if (
            this.readOnly ||
            section === undefined ||
            this.element.getAttribute('id-code') === section.code
        ) {
            return
        }

        const header = this.element.querySelector(`.${styles.ceColoredBlockHeader}`)
        const icon = header?.querySelector(`.${styles.ceColoredBlockIcon}`)
        const heading = header?.querySelector<HTMLElement>(`.${styles.ceColoredBlockTitle}`)
        const titleInput = heading?.querySelector<HTMLTextAreaElement>(`.${styles.ceColoredBlockTitleInput}`)
        if (!icon || !heading || !titleInput) {
            return
        }

        this.removeClasses()
        this.element.setAttribute('id-code', section.code)
        this.element.classList.add(section.class)
        icon.innerHTML = section.icon
        titleInput.placeholder = this.i18n.t(section.headerText)
        syncTitleLayout(heading, titleInput)
    }

    getSelectedData(code?: string | null): Section | undefined {
        return BLOCKS_SECTION.find((section) => section.code === code)
    }

    removeClasses() {
        BLOCKS_SECTION.forEach((section) => {
            this.element.classList.remove(section.class)
        })
    }

    private createBlock(
        section: Section,
        text: string,
        placeholder?: string,
    ): HTMLDivElement {
        const wrapper = document.createElement('div')
        wrapper.classList.add(styles.ceColoredBlock, section.class)
        wrapper.setAttribute('id-code', section.code)
        wrapper.id = createDomId()

        const content = document.createElement('div')
        const header = document.createElement('div')
        header.classList.add(styles.ceColoredBlockHeader)

        const icon = document.createElement('span')
        icon.classList.add(styles.ceColoredBlockIcon)
        icon.innerHTML = section.icon
        header.append(icon, this.createTitle(this.i18n.t(section.headerText), content))

        content.classList.add(styles.ceColoredBlockText)
        content.contentEditable = this.readOnly ? 'false' : 'true'
        if (!this.readOnly) {
            content.setAttribute('role', 'textbox')
            content.setAttribute('aria-multiline', 'true')
            content.setAttribute('aria-label', this.i18n.t('Callout text'))
            content.addEventListener('paste', (event) => {
                const clipboard = event.clipboardData
                if (
                    !clipboard ||
                    clipboard.types.includes('Files') ||
                    clipboard.types.includes('application/x-editor-js')
                ) {
                    return
                }

                const richText = clipboard.getData('text/html')
                const text = clipboard.getData('text/plain')
                if (!richText && !/[\r\n]/.test(text)) {
                    return
                }

                const document = content.ownerDocument
                const selection = document.getSelection()
                if (!content.contains(selection?.anchorNode ?? null) || !content.contains(selection?.focusNode ?? null)) {
                    return
                }

                let html = richText ? sanitizePastedHtml(richText, document) : ''
                if (!html && text) {
                    const plainText = document.createElement('span')
                    plainText.textContent = text
                    html = plainText.innerHTML.replace(/\r\n?|\n/g, '<br>')
                }
                // Use the browser's editing command so the insertion is undoable.
                if (html && document.execCommand('insertHTML', false, html)) {
                    event.preventDefault()
                    event.stopPropagation()
                }
            })
        }
        if (placeholder !== undefined) {
            content.dataset.placeholder = placeholder
        }

        const fragment = sanitizeBlockHtml(text, 'stored')
        if (fragment) {
            content.appendChild(fragment)
        }

        const body = document.createElement('div')
        body.classList.add(styles.ceColoredBlockBody)
        body.appendChild(content)

        wrapper.append(header, body)

        return wrapper
    }

    private createTitle(defaultTitle: string, content: HTMLDivElement): HTMLHeadingElement {
        const heading = document.createElement('h3')
        heading.classList.add(styles.ceColoredBlockTitle)

        if (this.readOnly) {
            heading.textContent = this.initialTitle || defaultTitle
            return heading
        }

        const input = document.createElement('textarea')
        input.classList.add(styles.ceColoredBlockTitleInput)
        input.rows = 1
        input.setAttribute('aria-label', this.i18n.t('Callout title'))
        input.placeholder = defaultTitle
        input.value = this.initialTitle
        input.addEventListener('input', () => {
            const title = singleLineTitle(input.value)
            if (title !== input.value) {
                const caret = singleLineTitle(input.value.slice(0, input.selectionStart)).length
                input.value = title
                input.setSelectionRange(caret, caret)
            }
            syncTitleLayout(heading, input)
        })
        input.addEventListener('blur', () => {
            input.value = singleLineTitle(input.value).trim()
            syncTitleLayout(heading, input)
        })
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') {
                return
            }

            event.stopPropagation()
            if (!event.isComposing) {
                event.preventDefault()
                content.focus()
                // Firefox inserts a new line when the caret sits outside the final line's div.
                let line = content
                while (line.lastChild instanceof HTMLDivElement) {
                    line = line.lastChild
                }
                line.ownerDocument.getSelection()?.collapse(line, line.childNodes.length)
            }
        })

        heading.appendChild(input)
        syncTitleLayout(heading, input)
        return heading
    }
}
