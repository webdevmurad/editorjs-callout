import type { API, BlockTool, BlockToolConstructorOptions, SanitizerConfig } from '@editorjs/editorjs'
import DOMPurify from 'dompurify'

import { calloutBlockIcon } from './assets/blockIcon'
import {
    availableSections, escapeText, hasText, singleLineTitle, textSanitizerRules,
    type CalloutBlockConfig, type CalloutBlockData, type Section,
} from './shared.js'
import { sanitizeBlockHtml, sanitizeText } from './sanitize.js'
import styles from './callout-block.module.css'

export const CALLOUT_BLOCK_TYPE = 'calloutBlock'

export type { CalloutBlockConfig, CalloutBlockData, CalloutVariant } from './shared.js'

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

function syncTitleLayout(heading: HTMLElement, input: HTMLTextAreaElement): void {
    heading.dataset.title = input.value || input.placeholder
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
    private readonly toolbar?: API['toolbar']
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
            this.toolbar = api.toolbar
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

        this.element = this.createBlock(section, text, config)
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
        config?: CalloutBlockConfig,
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
        const body = document.createElement('div')
        body.classList.add(styles.ceColoredBlockBody)
        body.appendChild(content)

        const toggle = config?.collapsible === true
            ? this.createToggle(body, config.defaultCollapsed === true)
            : undefined
        header.append(icon, this.createTitle(this.i18n.t(section.headerText), content, toggle))
        if (toggle) {
            header.append(toggle)
            // Editor.js skips buttons and can move the caret into the hidden body.
            wrapper.addEventListener('keydown', (event) => {
                if (event.key === 'Tab' || (event.target === toggle && !event.ctrlKey && !event.metaKey)) {
                    event.stopPropagation()
                }
            })
        }

        content.classList.add(styles.ceColoredBlockText)
        content.contentEditable = this.readOnly ? 'false' : 'true'
        if (!this.readOnly) {
            content.dataset.placeholder = this.i18n.t(config?.placeholder ?? '')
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

        const fragment = sanitizeBlockHtml(text, 'stored')
        if (fragment) {
            content.appendChild(fragment)
        }

        wrapper.append(header, body)

        return wrapper
    }

    private createToggle(body: HTMLDivElement, collapsed: boolean): HTMLButtonElement {
        const button = document.createElement('button')
        button.type = 'button'
        button.classList.add(styles.toggle)
        body.id = createDomId()
        button.setAttribute('aria-controls', body.id)

        const update = (hidden: boolean) => {
            if (hidden && body.contains(body.ownerDocument.activeElement)) {
                button.focus()
            }
            body.hidden = hidden
            button.setAttribute('aria-expanded', String(!hidden))
            button.setAttribute('aria-label', this.i18n.t(hidden ? 'Expand callout' : 'Collapse callout'))
        }

        update(collapsed)
        button.addEventListener('click', () => {
            // The floating Editor.js toolbar can cover the text after a resize on touch screens.
            this.toolbar?.close()
            update(!body.hidden)
        })
        return button
    }

    private createTitle(
        defaultTitle: string,
        content: HTMLDivElement,
        toggle?: HTMLButtonElement,
    ): HTMLHeadingElement {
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
                if (toggle?.getAttribute('aria-expanded') === 'false') {
                    toggle.focus()
                    return
                }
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
