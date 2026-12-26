import type { API, BlockTool, BlockToolConstructorOptions, SanitizerConfig } from '@editorjs/editorjs'
import DOMPurify from 'dompurify'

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
}

type Section = (typeof BLOCKS_SECTION)[number]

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

function sanitizeText(text: string): string {
    const rules = textSanitizerRules()

    return DOMPurify.sanitize(text, {
        ALLOWED_TAGS: Object.keys(rules),
        ALLOWED_ATTR: [],
        ADD_ATTR: (name, tag) => rules[tag]?.[name] === true,
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false,
    })
}

export class CalloutBlock implements BlockTool {
    private readonly readOnly: boolean
    private readonly i18n: API['i18n']
    private readonly initialTitle: string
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
        this.initialTitle = typeof data?.title === 'string' ? data.title.replace(/[\r\n]+/g, ' ').trim() : ''

        const section = this.getSelectedData(data?.code) ?? BLOCKS_SECTION[0]
        const legacyId = typeof data?.id === 'string' ? data.id.trim() : ''
        const id = legacyId && legacyId !== 'null' ? legacyId : block.id
        const text = typeof data?.text === 'string' ? data.text : ''
        const placeholder = readOnly ? undefined : this.i18n.t(config?.placeholder ?? '')

        this.element = this.createBlock(section, id, text, placeholder)
    }

    render(): HTMLDivElement {
        return this.element
    }

    renderSettings() {
        if (this.readOnly) {
            return []
        }

        return BLOCKS_SECTION.map((section) => ({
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
        const titleInput = blockContent.querySelector<HTMLInputElement>(`.${styles.ceColoredBlockTitleInput}`)
        const title = titleInput?.value.trim() ?? this.initialTitle

        return {
            id: blockContent.getAttribute('id'),
            code: blockContent.getAttribute('id-code'),
            ...(title ? { title } : {}),
            text: sanitizeText(content?.innerHTML ?? ''),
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
        const titleInput = header?.querySelector<HTMLInputElement>(`.${styles.ceColoredBlockTitleInput}`)
        if (!icon || !titleInput) {
            return
        }

        this.removeClasses()
        this.element.setAttribute('id-code', section.code)
        this.element.classList.add(section.class)
        icon.innerHTML = section.icon
        titleInput.placeholder = this.i18n.t(section.headerText)
    }

    getSelectedData(code?: string | null) {
        return BLOCKS_SECTION.find((section) => section.code === code)
    }

    removeClasses() {
        BLOCKS_SECTION.forEach((section) => {
            this.element.classList.remove(section.class)
        })
    }

    private createBlock(
        section: Section,
        id: string,
        text: string,
        placeholder?: string,
    ): HTMLDivElement {
        const wrapper = document.createElement('div')
        wrapper.classList.add(styles.ceColoredBlock, section.class)
        wrapper.setAttribute('id-code', section.code)
        wrapper.id = id

        const header = document.createElement('div')
        header.classList.add(styles.ceColoredBlockHeader)

        const icon = document.createElement('span')
        icon.classList.add(styles.ceColoredBlockIcon)
        icon.innerHTML = section.icon
        header.append(icon, this.createTitle(this.i18n.t(section.headerText)))

        const content = document.createElement('div')
        content.classList.add(styles.ceColoredBlockText)
        content.contentEditable = this.readOnly ? 'false' : 'true'
        if (placeholder !== undefined) {
            content.dataset.placeholder = placeholder
        }

        content.innerHTML = sanitizeText(text)

        const body = document.createElement('div')
        body.classList.add(styles.ceColoredBlockBody)
        body.appendChild(content)

        wrapper.append(header, body)

        return wrapper
    }

    private createTitle(defaultTitle: string): HTMLHeadingElement {
        const heading = document.createElement('h3')
        heading.classList.add(styles.ceColoredBlockTitle)

        if (this.readOnly) {
            heading.textContent = this.initialTitle || defaultTitle
            return heading
        }

        const input = document.createElement('input')
        input.classList.add(styles.ceColoredBlockTitleInput)
        input.type = 'text'
        input.setAttribute('aria-label', 'Callout title')
        input.placeholder = defaultTitle
        input.value = this.initialTitle
        input.addEventListener('blur', () => {
            input.value = input.value.trim()
        })
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') {
                return
            }

            event.stopPropagation()
            if (!event.isComposing) {
                event.preventDefault()
                input.blur()
            }
        })

        heading.appendChild(input)
        return heading
    }
}
