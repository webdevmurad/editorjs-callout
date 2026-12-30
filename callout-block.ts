import type { API, BlockTool, BlockToolConstructorOptions, SanitizerConfig } from '@editorjs/editorjs'
import DOMPurify, { type Config as DOMPurifyConfig } from 'dompurify'

import { calloutBlockIcon } from './assets/blockIcon'
import { BLOCKS_SECTION } from './sections.js'
import styles from './callout-block.module.css'

export const CALLOUT_BLOCK_TYPE = 'calloutBlock'

export type CalloutBlockData = {
    id?: string | null
    code?: string | null
    title?: string | null
    text?: string
}

type BuiltInCode = (typeof BLOCKS_SECTION)[number]['code']

export type CalloutVariant<Code extends string = string> = {
    code: Code
    title: string
    icon: string
    accent?: string
    surface?: string
}

type VariantChoices<Code extends string> = {
    defaultVariant?: BuiltInCode | Code
    variants?: readonly (BuiltInCode | Code)[]
}

export type CalloutBlockConfig<Code extends string = string> = {
    placeholder?: string
    appearance?: 'minimal' | 'card'
    icons?: Partial<Record<BuiltInCode, string>>
} & (
    | (VariantChoices<never> & { customVariants?: undefined })
    | (VariantChoices<Code> & { customVariants: readonly CalloutVariant<Code>[] })
)

type Section = {
    code: string
    headerText: string
    icon: string
    class?: string
    accent?: string
    surface?: string
}

// Editor.js inserts both menu titles and icons as HTML. Only bundled icons contain markup.
function escapeText(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function hasText(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== ''
}

function availableSections(config?: CalloutBlockConfig): readonly Section[] {
    if (!config?.icons && !config?.customVariants) {
        return BLOCKS_SECTION
    }

    const sections: Section[] = BLOCKS_SECTION.map((section) => {
        const icon = config.icons?.[section.code]
        return hasText(icon) ? { ...section, icon: escapeText(icon.trim()) } : section
    })
    if (Array.isArray(config.customVariants)) {
        for (const variant of config.customVariants) {
            if (!hasText(variant?.code) || !/^[a-z][a-z0-9_-]*$/.test(variant.code) ||
                !hasText(variant.title) || !hasText(variant.icon) ||
                sections.some((section) => section.code === variant.code)) {
                continue
            }
            sections.push({
                code: variant.code,
                headerText: variant.title.trim(),
                icon: escapeText(variant.icon.trim()),
                accent: variant.accent,
                surface: variant.surface,
            })
        }
    }
    return sections
}

function menuSections(config?: CalloutBlockConfig, sections = availableSections(config)): readonly Section[] {
    const variants = Array.isArray(config?.variants)
        ? [...new Set(config.variants)]
            .map((code) => sections.find((section) => section.code === code))
            .filter((section) => section !== undefined)
        : []
    return variants.length ? variants : sections
}

function defaultSection(sections: readonly Section[], config?: CalloutBlockConfig): Section {
    return sections.find((section) => section.code === config?.defaultVariant) ?? sections[0]
}

function applySection(element: HTMLElement, section: Section): void {
    element.setAttribute('id-code', section.code)
    if (section.class) {
        element.classList.add(section.class)
        return
    }

    // Use the browser's color parser before putting a value in a CSS variable.
    const style = document.createElement('span').style
    for (const key of ['accent', 'surface'] as const) {
        const color = section[key]
        style.color = ''
        if (hasText(color)) {
            style.color = color
        }
        const fallback = style.color || `var(--default-${key})`
        element.style.setProperty(`--${key}`, `var(--editorjs-callout-${section.code}-${key}, ${fallback})`)
    }
}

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

const importedBlockTags = ['p', 'ul', 'ol', 'li', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']
const importedBlockSelector = importedBlockTags.join(',')

function sanitizeBlockHtml(html: string, source: 'inline' | 'stored'): DocumentFragment | null {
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

function sanitizeInlineHtml(html: string, document: Document): string {
    const fragment = sanitizeBlockHtml(html, 'inline')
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

// Editor.js 2.31.7 cleans conversion strings with the target's top-level rules.
// The built-in paragraph declares its supported tags under the text field only.
function enableParagraphFormatting(api: API): void {
    const paragraph = api.tools?.getBlockTools().find((tool) => tool.name === 'paragraph' && tool.isInternal)
    const rules = paragraph?.conversionConfig?.import === 'text' ? paragraph.sanitizeConfig : undefined
    if (!rules || !Object.isExtensible(rules) || !rules.text || typeof rules.text !== 'object') {
        return
    }

    for (const tag of ['b', 'i', 'br']) {
        if (rules.text[tag] && !(tag in rules)) {
            rules[tag] = {}
        }
    }
    const link: unknown = rules.text.a
    if (!('a' in rules) && link && typeof link === 'object' && 'href' in link && link.href === true) {
        rules.a = (element) => {
            const href = element.getAttribute('href')
            return href && DOMPurify.isValidAttribute('a', 'href', href) ? { href: true } : false
        }
    }
}

function exportParagraph(data: CalloutBlockData): string {
    const content = document.createElement('span')
    const title = singleLineTitle(data.title ?? '').trim()
    const body = sanitizeBlockHtml(data.text ?? '', 'inline')
    if (title) {
        content.textContent = title
        if (body?.textContent) {
            content.appendChild(document.createElement('br'))
        }
    }
    if (body) {
        // The paragraph's built-in bold and italic tools use b and i.
        for (const element of body.querySelectorAll('strong, em')) {
            const inline = document.createElement(element.tagName === 'STRONG' ? 'b' : 'i')
            inline.append(...element.childNodes)
            element.replaceWith(inline)
        }
        content.appendChild(body)
    }
    return content.innerHTML
}

export class CalloutBlock implements BlockTool {
    private readonly readOnly: boolean
    private readonly i18n: API['i18n']
    private readonly dataId: string
    private readonly initialTitle: string
    private readonly sections: readonly Section[]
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

    static get conversionConfig() {
        return {
            import: (text: string, config?: CalloutBlockConfig) => ({
                code: defaultSection(menuSections(config), config).code,
                text: sanitizeInlineHtml(text, document),
            }),
            export: exportParagraph,
        }
    }

    static get sanitize(): Record<string, SanitizerConfig> {
        return {
            // Conversion uses flat tag rules, while saving uses the field rules below.
            ...textSanitizerRules(),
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

        if (!readOnly) {
            enableParagraphFormatting(api)
        }
        this.sections = availableSections(config)
        this.menuSections = menuSections(config, this.sections)

        // Only new blocks (empty data in Editor.js) are limited to the menu choices.
        const isNew = Object.keys(data ?? {}).length === 0
        const section = isNew
            ? defaultSection(this.menuSections, config)
            : this.getSelectedData(data?.code) ?? this.sections[0]
        const legacyId = typeof data?.id === 'string' ? data.id.trim() : ''
        this.dataId = legacyId && legacyId !== 'null' ? legacyId : block.id
        const text = typeof data?.text === 'string' ? data.text : ''
        const placeholder = readOnly ? undefined : this.i18n.t(config?.placeholder ?? '')

        this.element = this.createBlock(section, text, placeholder)
        if (config?.appearance === 'card') {
            this.element.classList.add(styles.card)
        }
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
            title: escapeText(this.i18n.t(section.headerText)),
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
        applySection(this.element, section)
        icon.innerHTML = section.icon
        titleInput.placeholder = this.i18n.t(section.headerText)
        syncTitleLayout(heading, titleInput)
    }

    getSelectedData(code?: string | null): Section | undefined {
        return this.sections.find((section) => section.code === code)
    }

    removeClasses() {
        const current = this.getSelectedData(this.element.getAttribute('id-code'))
        if (current?.class) {
            this.element.classList.remove(current.class)
        } else {
            this.element.style.removeProperty('--accent')
            this.element.style.removeProperty('--surface')
        }
    }

    private createBlock(
        section: Section,
        text: string,
        placeholder?: string,
    ): HTMLDivElement {
        const wrapper = document.createElement('div')
        wrapper.classList.add(styles.ceColoredBlock)
        applySection(wrapper, section)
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

                let html = richText ? sanitizeInlineHtml(richText, document) : ''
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
